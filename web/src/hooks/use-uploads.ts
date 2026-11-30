import { useCallback, useSyncExternalStore } from "react"
import { apiUpload } from "@/lib/api"
import type { FileResponse } from "@/types/api"

interface Upload {
  file: File
  fileId: string | null
  progress: number | null
  controller: AbortController | null
}

const uploads = new Map<string, Upload>()
const listeners = new Map<string, Set<() => void>>()

function notify(localId: string) {
  for (const listener of [...(listeners.get(localId) ?? [])]) listener()
}

function patch(localId: string, change: Partial<Upload>) {
  const current = uploads.get(localId)
  if (!current) return
  uploads.set(localId, { ...current, ...change })
  notify(localId)
}

export function registerUpload(localId: string, file: File) {
  uploads.set(localId, { file, fileId: null, progress: 0, controller: null })
  notify(localId)
}

export async function ensureUploaded(localId: string): Promise<string> {
  const entry = uploads.get(localId)
  if (!entry) throw new DOMException("The upload was cancelled.", "AbortError")
  if (entry.fileId) return entry.fileId

  const controller = new AbortController()
  patch(localId, { progress: 0, controller })
  const form = new FormData()
  form.append("file", entry.file, entry.file.name)

  try {
    const uploaded = await apiUpload<FileResponse>("/api/files", form, {
      query: { purpose: "MessageAttachment" },
      signal: controller.signal,
      onProgress: (fraction) => {
        const progress = Math.round(fraction * 100) / 100
        if (uploads.get(localId)?.progress !== progress) patch(localId, { progress })
      },
    })
    patch(localId, { fileId: uploaded.id, progress: null, controller: null })
    return uploaded.id
  } catch (error) {
    patch(localId, { progress: null, controller: null })
    throw error
  }
}

export function discardUploadedFile(localId: string) {
  patch(localId, { fileId: null })
}

export function forgetUpload(localId: string) {
  if (uploads.delete(localId)) notify(localId)
}

export function cancelUpload(localId: string) {
  uploads.get(localId)?.controller?.abort()
  forgetUpload(localId)
}

export function useUploadProgress(localId: string) {
  const subscribe = useCallback(
    (listener: () => void) => {
      let set = listeners.get(localId)
      if (!set) {
        set = new Set()
        listeners.set(localId, set)
      }
      const own = set
      own.add(listener)
      return () => {
        own.delete(listener)
        if (own.size === 0 && listeners.get(localId) === own) listeners.delete(localId)
      }
    },
    [localId],
  )

  return useSyncExternalStore(
    subscribe,
    () => uploads.get(localId)?.progress ?? null,
    () => null,
  )
}
