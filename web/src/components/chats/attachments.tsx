"use client"

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
} from "react"
import Image from "next/image"
import { useQueryClient, type QueryClient } from "@tanstack/react-query"
import {
  Download,
  File as FileIcon,
  FileArchive,
  FileSpreadsheet,
  FileText,
  FileType,
  ImageOff,
  LoaderCircle,
  Pause,
  Play,
  Presentation,
  RotateCw,
  VolumeX,
  X,
  type LucideIcon,
} from "lucide-react"
import { useLocale, useTranslations } from "next-intl"
import { toast } from "sonner"
import { Dialog, DialogClose, DialogContent, DialogOverlay, DialogPortal, DialogTitle } from "@/components/ui/dialog"
import { refreshMessage } from "@/hooks/use-messages"
import { useUploadProgress } from "@/hooks/use-uploads"
import { fileUrl } from "@/lib/api"
import { extensionLabel } from "@/lib/attachments"
import {
  FileFetchError,
  knownImageSize,
  linkExpiresAt,
  rememberImageSize,
  saveFile,
  type ImageSize,
} from "@/lib/file-links"
import { formatFileSize } from "@/lib/format"
import { cn } from "@/lib/utils"
import {
  cannotPlay,
  claimPlayback,
  formatDuration,
  releasePlayback,
  rememberVoiceDuration,
  useVoiceDuration,
  waveform,
} from "@/lib/voice"
import type { AttachmentResponse, MessageResponse } from "@/types/api"

const MAX_IMAGE_HEIGHT = 320
const MIN_IMAGE_WIDTH = 160
const RING_RADIUS = 16
const RING_LENGTH = 2 * Math.PI * RING_RADIUS
const SWIPE_CLOSE_PX = 120
const EXPIRY_MARGIN_MS = 5_000

const frameClass = "relative block max-w-full overflow-hidden rounded-xl [--image-width:16rem] md:[--image-width:18rem]"

const fileKinds: { extensions: string[]; Icon: LucideIcon; tone: string }[] = [
  { extensions: ["pdf"], Icon: FileText, tone: "bg-avatar-8" },
  { extensions: ["doc", "docx"], Icon: FileType, tone: "bg-avatar-2" },
  { extensions: ["xls", "xlsx"], Icon: FileSpreadsheet, tone: "bg-avatar-5" },
  { extensions: ["ppt", "pptx"], Icon: Presentation, tone: "bg-avatar-3" },
  { extensions: ["zip"], Icon: FileArchive, tone: "bg-avatar-6" },
]
const otherFile = { Icon: FileIcon, tone: "bg-muted-foreground" }

function frameStyle(size: ImageSize | null): CSSProperties {
  const width = size?.width ?? 4
  const height = size?.height ?? 3
  const limits = ["var(--image-width)", `${Math.round((MAX_IMAGE_HEIGHT * width) / height)}px`]
  if (size) limits.push(`${Math.max(size.width, MIN_IMAGE_WIDTH)}px`)
  return { aspectRatio: `${width} / ${height}`, width: `min(${limits.join(", ")})` }
}

function splitName(name: string): [string, string] {
  const dot = name.lastIndexOf(".")
  return dot > 0 && name.length - dot <= 8 ? [name.slice(0, dot), name.slice(dot)] : [name, ""]
}

async function downloadAttachment(queryClient: QueryClient, message: MessageResponse) {
  let current = message
  let refreshed = false
  const expiresAt = current.attachment ? linkExpiresAt(current.attachment.url) : null
  if (expiresAt !== null && expiresAt <= Date.now() + EXPIRY_MARGIN_MS) {
    current = await refreshMessage(queryClient, current)
    refreshed = true
  }
  if (!current.attachment) throw new FileFetchError(404)

  try {
    await saveFile(current.attachment.url, current.attachment.fileName)
  } catch (error) {
    const expired = error instanceof FileFetchError && (error.status === 403 || error.status === 404)
    if (refreshed || !expired) throw error
    current = await refreshMessage(queryClient, current)
    if (!current.attachment) throw error
    await saveFile(current.attachment.url, current.attachment.fileName)
  }
}

function useAttachmentDownload(message: MessageResponse | null) {
  const queryClient = useQueryClient()
  const [state, setState] = useState<"idle" | "busy" | "failed">("idle")

  async function start() {
    if (!message?.attachment || state === "busy") return
    setState("busy")
    try {
      await downloadAttachment(queryClient, message)
      setState("idle")
    } catch {
      setState("failed")
      return false
    }
    return true
  }

  return { state, start }
}

function UploadRing({ progress, onCancel, className }: { progress: number; onCancel: () => void; className?: string }) {
  const t = useTranslations("chat")
  const percent = Math.round(progress * 100)

  return (
    <div
      role="progressbar"
      aria-label={t("uploading")}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      className={cn("relative shrink-0 rounded-full bg-black/45 text-bubble-out-foreground", className)}
    >
      <svg aria-hidden viewBox="0 0 40 40" className="absolute inset-0 size-full -rotate-90">
        <circle cx="20" cy="20" r={RING_RADIUS} fill="none" stroke="currentColor" strokeOpacity={0.3} strokeWidth={3} />
        <circle
          cx="20"
          cy="20"
          r={RING_RADIUS}
          fill="none"
          stroke="currentColor"
          strokeWidth={3}
          strokeLinecap="round"
          strokeDasharray={RING_LENGTH}
          strokeDashoffset={RING_LENGTH * (1 - progress)}
          className="transition-[stroke-dashoffset] duration-200 motion-reduce:transition-none"
        />
      </svg>
      <button
        type="button"
        onClick={onCancel}
        aria-label={t("cancelUpload")}
        className="relative flex size-full items-center justify-center rounded-full"
      >
        <X aria-hidden className="size-4" />
      </button>
    </div>
  )
}

function MetaOverlay({ children }: { children: ReactNode }) {
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 flex justify-end bg-linear-to-t from-black/55 to-transparent px-2.5 pt-6 pb-1">
      {children}
    </div>
  )
}

const VOICE_BARS = 32
const SEEK_STEP_SECONDS = 5
const UNKNOWN_DURATION_SEEK = 1e101
const DURATION_FIX_TIMEOUT_MS = 3_000
const OVERRUN_TOLERANCE_SECONDS = 0.25

const finiteDuration = (element: HTMLAudioElement) =>
  Number.isFinite(element.duration) && element.duration > 0 ? element.duration : null

function VoicePlayer({
  id,
  src,
  contentType,
  out,
  meta,
  leading,
  failed = false,
  onLoadError,
  onRetry,
  onDownload,
  downloading = false,
}: {
  id: string
  src: string
  contentType?: string
  out: boolean
  meta: ReactNode
  leading?: ReactNode
  failed?: boolean
  onLoadError?: () => void
  onRetry?: () => void
  onDownload?: () => void
  downloading?: boolean
}) {
  const t = useTranslations("chat.voice")
  const audio = useRef<HTMLAudioElement>(null)
  const fixing = useRef(false)
  const fixTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const known = useVoiceDuration(id)
  const [measured, setMeasured] = useState<number | null>(null)
  const [current, setCurrent] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [progressing, setProgressing] = useState(false)
  const [unsupported, setUnsupported] = useState(() => cannotPlay(contentType))
  const bars = useMemo(() => waveform(id, VOICE_BARS), [id])
  const total = unsupported ? null : (measured ?? known)
  const fraction = total ? Math.min(1, current / total) : 0
  const disabled = failed || unsupported

  useEffect(() => {
    const element = audio.current
    const timer = fixTimer
    return () => {
      clearTimeout(timer.current)
      if (!element) return
      element.pause()
      releasePlayback(element)
    }
  }, [])

  function stop(element: HTMLAudioElement) {
    element.pause()
    if (Number.isFinite(element.duration)) element.currentTime = 0
    setPlaying(false)
    setProgressing(false)
    setCurrent(0)
    releasePlayback(element)
  }

  function giveUp() {
    clearTimeout(fixTimer.current)
    fixing.current = false
    const element = audio.current
    if (element) stop(element)
    setUnsupported(true)
  }

  function sync(element: HTMLAudioElement) {
    if (fixing.current) return
    const limit = finiteDuration(element)
    const time = element.currentTime
    if (limit === null) {
      if (!element.paused) giveUp()
      return
    }
    if (time > limit + OVERRUN_TOLERANCE_SECONDS) {
      stop(element)
      return
    }
    setCurrent(Math.min(time, limit))
  }

  useEffect(() => {
    if (!progressing) return
    let frame = 0
    const tick = () => {
      const element = audio.current
      if (element) sync(element)
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  })

  function keep(seconds: number) {
    setMeasured(seconds)
    rememberVoiceDuration(id, seconds)
  }

  function readDuration() {
    const element = audio.current
    if (!element) return
    const duration = finiteDuration(element)
    if (duration !== null) {
      if (fixing.current) {
        clearTimeout(fixTimer.current)
        fixing.current = false
        element.currentTime = 0
      }
      keep(duration)
      return
    }
    if (element.duration === Infinity && !fixing.current) {
      fixing.current = true
      clearTimeout(fixTimer.current)
      fixTimer.current = setTimeout(giveUp, DURATION_FIX_TIMEOUT_MS)
      element.currentTime = UNKNOWN_DURATION_SEEK
    }
  }

  function toggle() {
    const element = audio.current
    if (!element || disabled) return
    if (!element.paused) {
      element.pause()
      return
    }
    claimPlayback(element)
    element.play().catch(() => {
      setPlaying(false)
      setProgressing(false)
    })
  }

  function seekTo(next: number) {
    const element = audio.current
    if (!element || !total || disabled) return
    const time = Math.min(total, Math.max(0, next))
    element.currentTime = time
    setCurrent(time)
  }

  function onWaveClick(event: MouseEvent<HTMLDivElement>) {
    if (!total) return
    const rect = event.currentTarget.getBoundingClientRect()
    if (rect.width === 0) return
    const rtl = getComputedStyle(event.currentTarget).direction === "rtl"
    const offset = rtl ? rect.right - event.clientX : event.clientX - rect.left
    seekTo((offset / rect.width) * total)
  }

  function onWaveKey(event: KeyboardEvent<HTMLDivElement>) {
    if (!total) return
    const rtl = getComputedStyle(event.currentTarget).direction === "rtl"
    const forward = rtl ? "ArrowLeft" : "ArrowRight"
    const backward = rtl ? "ArrowRight" : "ArrowLeft"
    if (event.key === forward || event.key === "ArrowUp") seekTo(current + SEEK_STEP_SECONDS)
    else if (event.key === backward || event.key === "ArrowDown") seekTo(current - SEEK_STEP_SECONDS)
    else if (event.key === "Home") seekTo(0)
    else if (event.key === "End") seekTo(total)
    else return
    event.preventDefault()
  }

  const shown = playing || current > 0 ? current : (total ?? 0)
  const muted = out ? "text-bubble-out-foreground/70" : "text-muted-foreground"

  return (
    <div className="flex w-64 max-w-full min-w-0 flex-col">
      <div className="flex min-w-0 items-center gap-3 py-0.5">
        <audio
          ref={audio}
          src={src && !unsupported ? src : undefined}
          preload="metadata"
          onLoadedMetadata={readDuration}
          onDurationChange={readDuration}
          onCanPlay={readDuration}
          onTimeUpdate={(event) => sync(event.currentTarget)}
          onPlay={(event) => {
            claimPlayback(event.currentTarget)
            setPlaying(true)
          }}
          onPlaying={() => setProgressing(true)}
          onWaiting={() => setProgressing(false)}
          onStalled={() => setProgressing(false)}
          onPause={() => {
            setPlaying(false)
            setProgressing(false)
          }}
          onEnded={(event) => stop(event.currentTarget)}
          onError={(event) => {
            const element = event.currentTarget
            const code = element.error?.code
            stop(element)
            if (code === MediaError.MEDIA_ERR_DECODE || cannotPlay(contentType)) giveUp()
            else onLoadError?.()
          }}
          className="hidden"
        />
        {leading ??
          (unsupported ? (
            onDownload ? (
              <button
                type="button"
                onClick={onDownload}
                disabled={downloading}
                aria-label={t("download")}
                className={cn(
                  "flex size-9 shrink-0 items-center justify-center rounded-full transition-[scale] duration-150 active:scale-[.94] disabled:opacity-60",
                  out ? "bg-bubble-out-foreground/20" : "bg-foreground/10",
                )}
              >
                {downloading ? (
                  <LoaderCircle aria-hidden className="size-4 animate-spin motion-reduce:animate-none" />
                ) : (
                  <Download aria-hidden className="size-4" />
                )}
              </button>
            ) : (
              <span
                aria-hidden
                className={cn(
                  "flex size-9 shrink-0 items-center justify-center rounded-full",
                  out ? "bg-bubble-out-foreground/20" : "bg-foreground/10",
                )}
              >
                <VolumeX className="size-4" />
              </span>
            )
          ) : failed ? (
            <button
              type="button"
              onClick={onRetry}
              aria-label={t("retry")}
              className={cn(
                "flex size-9 shrink-0 items-center justify-center rounded-full transition-[scale] duration-150 active:scale-[.94]",
                out ? "bg-bubble-out-foreground/20" : "bg-foreground/10",
              )}
            >
              <RotateCw aria-hidden className="size-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={toggle}
              aria-label={playing ? t("pause") : t("play")}
              aria-pressed={playing}
              className={cn(
                "flex size-9 shrink-0 items-center justify-center rounded-full transition-[scale,background-color] duration-150 active:scale-[.94]",
                out ? "bg-bubble-out-foreground text-bubble-out" : "bg-primary text-primary-foreground hover:bg-brand-strong",
              )}
            >
              {playing ? (
                <Pause aria-hidden className="size-4 fill-current" />
              ) : (
                <Play aria-hidden className="ms-0.5 size-4 fill-current rtl:-scale-x-100" />
              )}
            </button>
          ))}
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div
            role="slider"
            tabIndex={total && !disabled ? 0 : -1}
            aria-label={t("seek")}
            aria-disabled={!total || disabled}
            aria-valuemin={0}
            aria-valuemax={Math.round(total ?? 0)}
            aria-valuenow={Math.round(current)}
            aria-valuetext={t("position", { current: formatDuration(current), total: formatDuration(total ?? 0) })}
            onClick={onWaveClick}
            onKeyDown={onWaveKey}
            className={cn(
              "flex h-7 min-w-0 items-center justify-between gap-[2px] rounded-sm",
              total && !disabled ? "cursor-pointer" : "cursor-default",
              !out && "text-brand-text",
            )}
          >
            {bars.map((height, index) => (
              <span
                key={index}
                aria-hidden
                style={{ height: `${Math.round(height * 100)}%` }}
                className={cn(
                  "w-[3px] shrink-0 rounded-full bg-current transition-opacity duration-150",
                  (index + 0.5) / VOICE_BARS <= fraction ? "opacity-100" : "opacity-55",
                )}
              />
            ))}
          </div>
          <div className={cn("flex min-w-0 items-center justify-between gap-2 text-xs", muted)}>
            {unsupported ? (
              <span className="min-w-0">{t("unsupported")}</span>
            ) : (
              <span dir="ltr" className="tabular-nums">
                {failed ? t("loadFailed") : formatDuration(shown)}
              </span>
            )}
            {meta && <span className="-mt-1.5 shrink-0">{meta}</span>}
          </div>
        </div>
      </div>
    </div>
  )
}

export function AttachmentVoice({
  message,
  attachment,
  out,
  meta,
}: {
  message: MessageResponse
  attachment: AttachmentResponse
  out: boolean
  meta: ReactNode
}) {
  const t = useTranslations("chat")
  const queryClient = useQueryClient()
  const download = useAttachmentDownload(message)
  const src = fileUrl(attachment.url) ?? ""
  const [refreshedFor, setRefreshedFor] = useState<string | null>(null)
  const [failed, setFailed] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)

  function onLoadError() {
    if (refreshedFor === message.id) {
      setFailed(src)
      return
    }
    setRefreshedFor(message.id)
    refreshMessage(queryClient, message).then(
      (fresh) => {
        if (fileUrl(fresh.attachment?.url) === src) setFailed(src)
      },
      () => setFailed(src),
    )
  }

  return (
    <VoicePlayer
      key={`${src}#${attempt}`}
      id={message.id}
      src={src}
      contentType={attachment.contentType}
      out={out}
      meta={message.content ? null : meta}
      failed={failed === src}
      onLoadError={onLoadError}
      onDownload={() => {
        void download.start().then((ok) => {
          if (ok === false) toast.error(t("downloadFailed"))
        })
      }}
      downloading={download.state === "busy"}
      onRetry={() => {
        setFailed(null)
        setRefreshedFor(null)
        setAttempt((value) => value + 1)
      }}
    />
  )
}

export function LocalAttachment({
  message,
  attachment,
  meta,
  overlayMeta,
  onCancel,
  uploading,
}: {
  message: MessageResponse
  attachment: AttachmentResponse
  meta: ReactNode
  overlayMeta: ReactNode
  onCancel?: () => void
  uploading: boolean
}) {
  const locale = useLocale()
  const progress = useUploadProgress(message.id)
  const [size, setSize] = useState(() => knownImageSize(message.id))
  const ring = (className: string) =>
    progress !== null && onCancel && uploading ? (
      <UploadRing progress={progress} onCancel={onCancel} className={className} />
    ) : null

  if (message.type === "Voice") {
    return (
      <VoicePlayer
        id={message.id}
        src={attachment.url}
        contentType={attachment.contentType}
        out
        meta={message.content ? null : meta}
        leading={ring("size-9") ?? undefined}
      />
    )
  }

  if (message.type === "Image" && attachment.url) {
    const overlay = ring("size-12")
    return (
      <div style={frameStyle(size)} className={cn(frameClass, "mb-1")}>
        <Image
          src={attachment.url}
          alt={attachment.fileName}
          fill
          unoptimized
          sizes="(min-width: 768px) 18rem, 16rem"
          onLoad={(event) => {
            const image = event.currentTarget
            setSize(rememberImageSize(message.id, image.naturalWidth, image.naturalHeight))
          }}
          className="object-cover"
        />
        {overlay && <div className="absolute inset-0 flex items-center justify-center bg-black/25">{overlay}</div>}
        {!message.content && <MetaOverlay>{overlayMeta}</MetaOverlay>}
      </div>
    )
  }

  return (
    <div className="flex min-w-0 items-center gap-3 py-0.5">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-black/15">
        {ring("size-10") ?? <FileText aria-hidden className="size-5" />}
      </span>
      <div className="min-w-0 flex-1">
        <p dir="auto" className="truncate text-sm font-medium">
          {attachment.fileName}
        </p>
        <p className="text-xs text-bubble-out-foreground/70">
          <span dir="ltr">{extensionLabel(attachment.fileName)}</span> · {formatFileSize(attachment.sizeBytes, locale)}
        </p>
      </div>
      {!message.content && meta}
    </div>
  )
}

export function AttachmentImage({
  message,
  attachment,
  overlayMeta,
  onOpen,
}: {
  message: MessageResponse
  attachment: AttachmentResponse
  overlayMeta: ReactNode
  onOpen: () => void
}) {
  const t = useTranslations()
  const queryClient = useQueryClient()
  const src = fileUrl(attachment.url) ?? ""
  const [size, setSize] = useState(() => knownImageSize(attachment.fileId))
  const [loaded, setLoaded] = useState<string | null>(null)
  const [failed, setFailed] = useState<string | null>(null)
  const [refreshed, setRefreshed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const ready = loaded === src
  const broken = failed === src

  function onError() {
    if (refreshed) {
      setFailed(src)
      return
    }
    setRefreshed(true)
    refreshMessage(queryClient, message).then(
      (fresh) => {
        if (fileUrl(fresh.attachment?.url) === src) setFailed(src)
      },
      () => setFailed(src),
    )
  }

  function retry() {
    setFailed(null)
    setRefreshed(false)
    setAttempt((value) => value + 1)
  }

  return (
    <div style={frameStyle(size)} className={cn(frameClass, "mb-1")}>
      {!ready && !broken && <span aria-hidden className="absolute inset-0 animate-pulse bg-black/15" />}
      {!broken && (
        <button
          type="button"
          onClick={onOpen}
          disabled={!ready}
          aria-label={t("chat.openImage")}
          className="absolute inset-0 cursor-zoom-in disabled:cursor-default"
        >
          <Image
            key={`${src}#${attempt}`}
            src={src}
            alt={message.content || attachment.fileName}
            fill
            unoptimized
            sizes="(min-width: 768px) 18rem, 16rem"
            onLoad={(event) => {
              const image = event.currentTarget
              const next = rememberImageSize(attachment.fileId, image.naturalWidth, image.naturalHeight)
              if (next && (next.width !== size?.width || next.height !== size?.height)) setSize(next)
              setLoaded(src)
            }}
            onError={onError}
            className={cn(
              "object-cover transition-opacity duration-200 motion-reduce:transition-none",
              ready ? "opacity-100" : "opacity-0",
            )}
          />
        </button>
      )}
      {broken && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-black/20 p-3 text-center text-[13px]">
          <ImageOff aria-hidden className="size-6 opacity-80" />
          <span>{t("chat.loadFailed")}</span>
          <button type="button" onClick={retry} className="font-semibold underline-offset-2 hover:underline">
            {t("common.retry")}
          </button>
        </div>
      )}
      {!message.content && <MetaOverlay>{overlayMeta}</MetaOverlay>}
    </div>
  )
}

export function AttachmentFile({
  message,
  attachment,
  out,
  meta,
}: {
  message: MessageResponse
  attachment: AttachmentResponse
  out: boolean
  meta: ReactNode
}) {
  const t = useTranslations()
  const locale = useLocale()
  const download = useAttachmentDownload(message)
  const extension = extensionLabel(attachment.fileName)
  const { Icon, tone } = fileKinds.find((kind) => kind.extensions.includes(extension.toLowerCase())) ?? otherFile
  const [base, suffix] = splitName(attachment.fileName)
  const muted = out ? "text-bubble-out-foreground/70" : "text-muted-foreground"
  const busy = download.state === "busy"
  const failed = download.state === "failed"

  return (
    <div className="flex min-w-0 flex-col">
      <button
        type="button"
        onClick={() => void download.start()}
        disabled={busy}
        aria-label={t(failed ? "chat.retryDownload" : "chat.downloadFile", { name: attachment.fileName })}
        className={cn(
          "flex w-64 max-w-full min-w-0 items-center gap-3 rounded-xl py-1 text-start transition-colors duration-150",
          out ? "hover:bg-black/10" : "hover:bg-foreground/5",
        )}
      >
        <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-lg text-white", tone)}>
          <Icon aria-hidden className="size-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span dir="auto" className="flex min-w-0 text-sm font-medium">
            <span className="truncate">{base}</span>
            <span className="shrink-0">{suffix}</span>
          </span>
          <span className={cn("block text-xs", muted)}>
            {failed ? (
              t("chat.loadFailed")
            ) : (
              <>
                <span dir="ltr">{extension || "—"}</span> · {formatFileSize(attachment.sizeBytes, locale)}
              </>
            )}
          </span>
        </span>
        <span
          aria-hidden
          className={cn(
            "flex size-8 shrink-0 items-center justify-center rounded-full border",
            out ? "border-bubble-out-foreground/30" : "border-border",
          )}
        >
          {busy ? (
            <LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" />
          ) : failed ? (
            <RotateCw className="size-4" />
          ) : (
            <Download className="size-4" />
          )}
        </span>
      </button>
      {!message.content && <div className="flex justify-end">{meta}</div>}
    </div>
  )
}

export function MediaPlaceholder({ voice, meta, hasCaption }: { voice: boolean; meta: ReactNode; hasCaption: boolean }) {
  const t = useTranslations()

  return (
    <p className="font-medium">
      <span aria-hidden>{voice ? "🎤 " : "📎 "}</span>
      {voice ? t("chats.preview.voice") : t("chat.attachment")}
      {!hasCaption && meta}
    </p>
  )
}

export function ImageViewer({ message, onClose }: { message: MessageResponse | null; onClose: () => void }) {
  const t = useTranslations()
  const [shown, setShown] = useState(message)
  const [offset, setOffset] = useState(0)
  const swipeStart = useRef<number | null>(null)
  if (message && message !== shown) {
    setShown(message)
    setOffset(0)
  }
  const current = message ?? shown
  const attachment = current?.attachment ?? null
  const download = useAttachmentDownload(current)
  const src = attachment ? fileUrl(attachment.url) : null
  const size = attachment ? knownImageSize(attachment.fileId) : null
  const busy = download.state === "busy"

  async function save() {
    if ((await download.start()) === false) toast.error(t("chat.downloadFailed"))
  }

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType !== "mouse") swipeStart.current = event.clientY
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    if (swipeStart.current !== null) setOffset(Math.max(0, event.clientY - swipeStart.current))
  }

  function onPointerEnd() {
    if (swipeStart.current === null) return
    swipeStart.current = null
    if (offset > SWIPE_CLOSE_PX) onClose()
    else setOffset(0)
  }

  return (
    <Dialog
      open={message !== null}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DialogPortal>
        <DialogOverlay
          className="bg-black/95"
          style={{ opacity: 1 - Math.min(offset / 400, 0.6) }}
        />
        <DialogContent
          aria-describedby={undefined}
          className="inset-0 flex flex-col text-white data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0 motion-reduce:animate-none"
        >
          <div className="flex shrink-0 items-center gap-1 px-2 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2">
            <DialogTitle className="min-w-0 flex-1 truncate px-2 text-start text-[15px] font-semibold">
              <bdi>{attachment?.fileName ?? t("chats.preview.photo")}</bdi>
            </DialogTitle>
            <button
              type="button"
              onClick={() => void save()}
              disabled={busy || !attachment}
              aria-label={t("chat.download")}
              className="flex size-10 items-center justify-center rounded-lg transition-colors duration-150 hover:bg-white/10 disabled:opacity-60"
            >
              {busy ? <LoaderCircle className="size-5 animate-spin motion-reduce:animate-none" /> : <Download className="size-5" />}
            </button>
            <DialogClose asChild>
              <button
                type="button"
                aria-label={t("chat.closeViewer")}
                className="flex size-10 items-center justify-center rounded-lg transition-colors duration-150 hover:bg-white/10"
              >
                <X className="size-5" />
              </button>
            </DialogClose>
          </div>
          <div
            onClick={(event) => {
              if (event.target === event.currentTarget) onClose()
            }}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerEnd}
            onPointerCancel={onPointerEnd}
            style={{ transform: offset ? `translateY(${offset}px)` : undefined }}
            className="grid min-h-0 flex-1 touch-none place-items-center p-3"
          >
            {src && attachment && (
              <Image
                src={src}
                alt={current?.content || attachment.fileName}
                width={size?.width ?? 0}
                height={size?.height ?? 0}
                unoptimized
                draggable={false}
                className="h-auto max-h-full w-auto max-w-full rounded-lg object-contain select-none"
              />
            )}
          </div>
          {current?.content && (
            <p
              dir="auto"
              className="mx-auto max-h-32 w-full max-w-2xl shrink-0 overflow-y-auto px-4 pt-1 pb-[max(1rem,env(safe-area-inset-bottom))] text-center text-[15px] whitespace-pre-wrap"
            >
              {current.content}
            </p>
          )}
        </DialogContent>
      </DialogPortal>
    </Dialog>
  )
}
