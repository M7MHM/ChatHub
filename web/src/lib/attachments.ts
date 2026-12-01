// Mirrors FileStorageSettings.SupportedContentTypes and MaxFileSizeBytes in ChatHub.Infrastructure/Storage/FileStorageSettings.cs (also FileStorage:MaxFileSizeBytes in ChatHub.WebAPI/appsettings.json).
export const MAX_FILE_BYTES = 20 * 1024 * 1024;

export const SUPPORTED_CONTENT_TYPES: Readonly<Record<string, string>> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/gif": ".gif",
  "image/webp": ".webp",
  "audio/mpeg": ".mp3",
  "audio/mp4": ".m4a",
  "audio/aac": ".aac",
  "audio/ogg": ".oga",
  "audio/wav": ".wav",
  "audio/x-wav": ".wav",
  "audio/webm": ".webm",
  "application/pdf": ".pdf",
  "application/msword": ".doc",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": ".docx",
  "application/vnd.ms-excel": ".xls",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": ".xlsx",
  "application/vnd.ms-powerpoint": ".ppt",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": ".pptx",
  "application/zip": ".zip",
  "application/x-zip-compressed": ".zip",
};

export type AttachmentKind = "Image" | "File" | "Voice";

export type AttachmentProblem = "unsupported" | "tooLarge" | "empty";

export interface PickedFile {
  file: File;
  kind: AttachmentKind;
  contentType: string;
}

export interface PickedAttachment extends PickedFile {
  previewUrl: string | null;
}

const supportedTypes = Object.keys(SUPPORTED_CONTENT_TYPES);
const imageTypes = supportedTypes.filter((type) => type.startsWith("image/"));
const documentTypes = supportedTypes.filter((type) => type.startsWith("application/"));

const typeByExtension = new Map<string, string>([[".jpeg", "image/jpeg"]]);
for (const [type, extension] of Object.entries(SUPPORTED_CONTENT_TYPES)) {
  if (!typeByExtension.has(extension)) typeByExtension.set(extension, type);
}

export const PHOTO_ACCEPT = imageTypes.join(",");
export const FILE_ACCEPT = [...documentTypes, ...new Set(documentTypes.map((type) => SUPPORTED_CONTENT_TYPES[type]))].join(",");

function extensionOf(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(dot).toLowerCase() : "";
}

export function extensionLabel(name: string): string {
  return extensionOf(name).slice(1).toUpperCase();
}

function contentTypeOf(file: File): string | null {
  const declared = file.type.split(";")[0].trim().toLowerCase();
  if (Object.hasOwn(SUPPORTED_CONTENT_TYPES, declared)) return declared;
  if (declared && declared !== "application/octet-stream") return null;
  return typeByExtension.get(extensionOf(file.name)) ?? null;
}

export function checkAttachment(file: File): PickedFile | AttachmentProblem {
  const contentType = contentTypeOf(file);
  if (!contentType || !(imageTypes.includes(contentType) || documentTypes.includes(contentType))) return "unsupported";
  if (file.size === 0) return "empty";
  if (file.size > MAX_FILE_BYTES) return "tooLarge";

  const typed =
    file.type === contentType ? file : new File([file], file.name, { type: contentType, lastModified: file.lastModified });
  return { file: typed, kind: contentType.startsWith("image/") ? "Image" : "File", contentType };
}

export function checkImage(file: File): File | AttachmentProblem {
  const checked = checkAttachment(file);
  if (typeof checked === "string") return checked;
  return checked.kind === "Image" ? checked.file : "unsupported";
}
