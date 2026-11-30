import { fileUrl } from "@/lib/api";
import type { AttachmentResponse } from "@/types/api";

const KEEP_MARGIN_MS = 5 * 60_000;

export interface ImageSize {
  width: number;
  height: number;
}

export class FileFetchError extends Error {
  readonly status: number;

  constructor(status: number) {
    super(`The file request failed with status ${status}.`);
    this.name = "FileFetchError";
    this.status = status;
  }
}

const links = new Map<string, string>();
const imageSizes = new Map<string, ImageSize>();

export function linkExpiresAt(path: string): number | null {
  const query = path.split("?")[1];
  if (!query) return null;
  const seconds = Number(new URLSearchParams(query).get("exp"));
  return Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : null;
}

export function withStableUrl<T extends { attachment: AttachmentResponse | null }>(message: T): T {
  const attachment = message.attachment;
  if (!attachment?.url || !attachment.fileId) return message;
  const kept = links.get(attachment.fileId);
  if (kept && kept !== attachment.url && (linkExpiresAt(kept) ?? 0) - Date.now() > KEEP_MARGIN_MS)
    return { ...message, attachment: { ...attachment, url: kept } };
  links.set(attachment.fileId, attachment.url);
  return message;
}

export function forgetFileUrl(fileId: string): void {
  links.delete(fileId);
}

export function knownImageSize(key: string): ImageSize | null {
  return imageSizes.get(key) ?? null;
}

export function rememberImageSize(key: string, width: number, height: number): ImageSize | null {
  if (width <= 0 || height <= 0) return null;
  const size = { width, height };
  imageSizes.set(key, size);
  return size;
}

export function moveImageSize(from: string, to: string): void {
  const size = imageSizes.get(from);
  if (size) imageSizes.set(to, size);
  imageSizes.delete(from);
}

export async function saveFile(path: string, fileName: string): Promise<void> {
  const url = fileUrl(path);
  if (!url) throw new FileFetchError(0);
  const response = await fetch(url);
  if (!response.ok) throw new FileFetchError(response.status);

  const href = URL.createObjectURL(await response.blob());
  const link = document.createElement("a");
  link.href = href;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(href), 60_000);
}
