import { useSyncExternalStore } from "react";
import { SUPPORTED_CONTENT_TYPES } from "@/lib/attachments";

export const VOICE_MAX_MS = 5 * 60_000;
export const VOICE_MIN_MS = 1_000;

const RECORDER_TYPES = [
  "audio/mp4;codecs=mp4a.40.2",
  "audio/mp4",
  "audio/webm;codecs=opus",
  "audio/ogg;codecs=opus",
] as const;

export function pickRecorderType(): string | null {
  if (typeof MediaRecorder === "undefined") return null;
  return RECORDER_TYPES.find((type) => MediaRecorder.isTypeSupported(type)) ?? null;
}

export function baseContentType(type: string): string {
  return type.split(";")[0].trim().toLowerCase();
}

export function cannotPlay(contentType: string | undefined): boolean {
  if (!contentType || typeof document === "undefined") return false;
  return document.createElement("audio").canPlayType(baseContentType(contentType)) === "";
}

export function voiceFile(chunks: Blob[], recorderType: string): File {
  const contentType = baseContentType(recorderType);
  const extension = SUPPORTED_CONTENT_TYPES[contentType] ?? ".webm";
  const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\..+$/, "");
  return new File(chunks, `voice-${stamp}${extension}`, { type: contentType });
}

export function formatDuration(totalSeconds: number): string {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${String(seconds % 60).padStart(2, "0")}`;
}

const durations = new Map<string, number>();
const durationListeners = new Set<() => void>();

function notifyDurations() {
  for (const listener of [...durationListeners]) listener();
}

export function rememberVoiceDuration(key: string, seconds: number): void {
  if (!Number.isFinite(seconds) || seconds <= 0 || durations.get(key) === seconds) return;
  durations.set(key, seconds);
  notifyDurations();
}

export function moveVoiceDuration(from: string, to: string): void {
  const seconds = durations.get(from);
  if (seconds === undefined) return;
  durations.delete(from);
  durations.set(to, seconds);
  notifyDurations();
}

function subscribeDurations(listener: () => void) {
  durationListeners.add(listener);
  return () => {
    durationListeners.delete(listener);
  };
}

export function useVoiceDuration(key: string | null): number | null {
  return useSyncExternalStore(
    subscribeDurations,
    () => (key ? (durations.get(key) ?? null) : null),
    () => null,
  );
}

let playing: HTMLAudioElement | null = null;

export function claimPlayback(audio: HTMLAudioElement): void {
  if (playing && playing !== audio) playing.pause();
  playing = audio;
}

export function releasePlayback(audio: HTMLAudioElement): void {
  if (playing === audio) playing = null;
}

export function waveform(seed: string, count: number): number[] {
  let state = 2166136261;
  for (let i = 0; i < seed.length; i++) state = Math.imul(state ^ seed.charCodeAt(i), 16777619);
  const next = () => {
    state = (state + 0x6d2b79f5) | 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
  let previous = 0.5;
  return Array.from({ length: count }, () => {
    previous = Math.min(1, Math.max(0.18, previous * 0.45 + next() * 0.75));
    return previous;
  });
}
