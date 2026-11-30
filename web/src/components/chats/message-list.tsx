"use client"

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react"
import Image from "next/image"
import { Ban, Check, CheckCheck, CircleAlert, Clock3, FileText, X } from "lucide-react"
import { useLocale, useTranslations } from "next-intl"
import {
  MessageActionsDrawer,
  MessageContextMenu,
  MessageMenuButton,
  actionsFor,
  useLongPress,
  type ActionHandler,
  type ActionTarget,
  type MessageAction,
} from "@/components/chats/message-actions"
import { avatarTextColor } from "@/components/user-avatar"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { useDesktop } from "@/hooks/use-desktop"
import { useUploadProgress } from "@/hooks/use-uploads"
import { getDirection } from "@/i18n/config"
import { extensionLabel } from "@/lib/attachments"
import { formatDayLabel, formatFileSize, formatTime } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { AttachmentResponse, MemberReadState, MessageResponse, MessageType, ReplyPreview } from "@/types/api"

type Status = "sending" | "failed" | "sent" | "delivered" | "read"

export interface LocalDelivery {
  state: "sending" | "failed"
  error: string | null
  onRetry: () => void
  onCancel?: () => void
}

const RING_RADIUS = 16
const RING_LENGTH = 2 * Math.PI * RING_RADIUS

export type DisplayMessage = MessageResponse & { local?: LocalDelivery }

interface Run {
  system: boolean
  out: boolean
  messages: DisplayMessage[]
}

interface Day {
  key: string
  date: Date
  runs: Run[]
}

const mediaLabels: Partial<Record<MessageType, "photo" | "file" | "voice">> = {
  Image: "photo",
  File: "file",
  Voice: "voice",
}

function statusOf(message: DisplayMessage, readState: MemberReadState[], myId: string): Status {
  if (message.local) return message.local.state
  const sentAt = Date.parse(message.createdAtUtc)
  const reached = (value: string | null) => value !== null && Date.parse(value) >= sentAt
  const others = readState.filter((state) => state.userId !== myId)
  if (others.length === 0) return "sent"
  if (others.every((state) => reached(state.lastReadMessageAtUtc))) return "read"
  if (others.every((state) => reached(state.lastDeliveredMessageAtUtc) || reached(state.lastReadMessageAtUtc)))
    return "delivered"
  return "sent"
}

function groupByDay(messages: DisplayMessage[], myId: string): Day[] {
  const days: Day[] = []
  for (const message of messages) {
    const date = new Date(message.createdAtUtc)
    const key = date.toDateString()
    let day = days.at(-1)
    if (!day || day.key !== key) {
      day = { key, date, runs: [] }
      days.push(day)
    }
    const system = message.type === "System"
    let run = day.runs.at(-1)
    if (system || !run || run.system || run.messages[0].sender.id !== message.sender.id) {
      run = { system, out: !system && message.sender.id === myId, messages: [] }
      day.runs.push(run)
    }
    run.messages.push(message)
  }
  return days
}

const reduceMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches

function jumpTo(messageId: string) {
  const target = document.getElementById(`message-${messageId}`)
  if (!target) return
  target.scrollIntoView({ block: "center", behavior: reduceMotion() ? "auto" : "smooth" })
  target.classList.remove("animate-flash")
  requestAnimationFrame(() => {
    target.classList.add("animate-flash")
    target.addEventListener("animationend", () => target.classList.remove("animate-flash"), { once: true })
  })
}

function ReplyQuote({ reply, out }: { reply: ReplyPreview; out: boolean }) {
  const t = useTranslations()
  const media = mediaLabels[reply.type]
  const unavailable = reply.isDeleted || reply.text === null
  const text = reply.isDeleted
    ? t("chats.preview.deleted")
    : reply.text === null
      ? t("chat.replyUnavailable")
      : media
        ? t(`chats.preview.${media}`)
        : reply.text

  return (
    <button
      type="button"
      onClick={() => jumpTo(reply.messageId)}
      className={cn(
        "mb-1.5 flex w-full min-w-0 flex-col rounded-lg border-s-[3px] px-2.5 py-1.5 text-start",
        out ? "border-bubble-out-foreground/70 bg-black/15" : "border-brand-text bg-foreground/5",
      )}
    >
      <span dir="auto" className={cn("truncate text-[13px] font-semibold", !out && "text-brand-text")}>
        {reply.senderName}
      </span>
      <span
        dir="auto"
        className={cn(
          "truncate text-[13px]",
          out ? "text-bubble-out-foreground/80" : "text-muted-foreground",
          unavailable && "italic",
        )}
      >
        {text}
      </span>
    </button>
  )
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

function LocalAttachment({
  message,
  attachment,
  meta,
}: {
  message: DisplayMessage
  attachment: AttachmentResponse
  meta: ReactNode
}) {
  const locale = useLocale()
  const progress = useUploadProgress(message.id)
  const onCancel = message.local?.onCancel
  const ring = (className: string) =>
    progress !== null && onCancel && message.local?.state === "sending" ? (
      <UploadRing progress={progress} onCancel={onCancel} className={className} />
    ) : null

  if (message.type === "Image" && attachment.url) {
    const overlay = ring("size-12")
    return (
      <div className="relative mb-1 overflow-hidden rounded-xl">
        <Image
          src={attachment.url}
          alt={attachment.fileName}
          width={0}
          height={0}
          unoptimized
          className="block h-auto max-h-80 w-64 max-w-full object-cover md:w-72"
        />
        {overlay && <div className="absolute inset-0 flex items-center justify-center bg-black/25">{overlay}</div>}
        {!message.content && (
          <div className="absolute inset-x-0 bottom-0 flex justify-end bg-linear-to-t from-black/55 to-transparent px-2.5 pt-6 pb-1">
            {meta}
          </div>
        )}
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

function Bubble({
  message,
  out,
  first,
  last,
  isGroup,
  status,
  actions,
  desktop,
  highlighted,
  onAction,
  onLongPress,
}: {
  message: DisplayMessage
  out: boolean
  first: boolean
  last: boolean
  isGroup: boolean
  status: Status | null
  actions: MessageAction[]
  desktop: boolean
  highlighted: boolean
  onAction: ActionHandler
  onLongPress: (target: ActionTarget) => void
}) {
  const t = useTranslations()
  const locale = useLocale()
  const muted = out ? "text-bubble-out-foreground/70" : "text-muted-foreground"
  const isMedia = mediaLabels[message.type] !== undefined
  const target: ActionTarget | null = actions.length > 0 ? { message, actions } : null
  const press = useLongPress(() => {
    if (target) onLongPress(target)
  }, !desktop && target !== null)

  const tick =
    status === "sending" ? (
      <Clock3 role="img" aria-label={t("chat.status.sending")} className="size-3.5" />
    ) : status === "failed" ? (
      <CircleAlert role="img" aria-label={t("chat.status.failed")} className="size-4" />
    ) : status === "sent" ? (
      <Check role="img" aria-label={t("chat.status.sent")} className="size-4 text-tick" />
    ) : status ? (
      <CheckCheck
        role="img"
        aria-label={t(`chat.status.${status}`)}
        className={cn("size-4", status === "read" ? "text-tick-read" : "text-tick")}
      />
    ) : null

  const meta = (
    <span className="float-end ms-3 mt-1.5">
      <span dir={getDirection(locale)} className={cn("flex items-center gap-1 text-[11px] leading-4", muted)}>
        {message.isEdited && !message.isDeleted && <span>{t("chat.edited")}</span>}
        <time dateTime={message.createdAtUtc}>{formatTime(new Date(message.createdAtUtc), locale)}</time>
        {!message.isDeleted && tick}
      </span>
    </span>
  )

  const body = (
    <div
      id={`message-${message.id}`}
      data-message-id={message.id}
      {...press}
      className={cn(
        "group/bubble relative max-w-[86%] min-w-0 rounded-2xl px-3 pt-2 pb-1.5 text-[15px]/[1.5] shadow-elev md:max-w-[min(560px,78%)]",
        out ? "self-end bg-bubble-out text-bubble-out-foreground" : "self-start bg-bubble-in text-bubble-in-foreground",
        last && (out ? "rounded-ee-md" : "rounded-es-md"),
        message.local?.state === "failed" && "outline-2 outline-offset-2 outline-destructive",
        target && "max-md:select-none max-md:[-webkit-touch-callout:none]",
        highlighted && "z-60 outline-2 outline-offset-2 outline-brand-text",
      )}
    >
      {desktop && target && <MessageMenuButton target={target} onAction={onAction} out={out} />}
      {isGroup && !out && first && (
        <p dir="auto" className={cn("mb-0.5 truncate text-[13px] font-semibold", avatarTextColor(message.sender.id))}>
          {message.sender.displayName}
        </p>
      )}
      {message.isDeleted ? (
        <p className={cn("italic", muted)}>
          <Ban aria-hidden className="me-1.5 inline size-4 align-[-3px]" />
          {t("chats.preview.deleted")}
          {meta}
        </p>
      ) : (
        <>
          {message.replyTo && <ReplyQuote reply={message.replyTo} out={out} />}
          {isMedia && message.local && message.attachment ? (
            <LocalAttachment message={message} attachment={message.attachment} meta={meta} />
          ) : isMedia && (
            <div className="min-w-0">
              <p className="font-medium">
                <span aria-hidden>📎 </span>
                {t("chat.attachment")}
              </p>
              {message.attachment?.fileName && (
                <p dir="auto" className={cn("truncate text-[13px]", muted)}>
                  {message.attachment.fileName}
                </p>
              )}
              {!message.content && meta}
            </div>
          )}
          {(message.content || !isMedia) && (
            <p dir="auto" className="whitespace-pre-wrap wrap-break-word">
              {message.content}
              {meta}
            </p>
          )}
        </>
      )}
    </div>
  )

  if (!desktop || !target) return body
  return (
    <MessageContextMenu target={target} onAction={onAction}>
      {body}
    </MessageContextMenu>
  )
}

function FailedNote({ local }: { local: LocalDelivery }) {
  const t = useTranslations("common")

  return (
    <p role="alert" className="flex max-w-[86%] items-center gap-1.5 self-end text-[12px] text-destructive">
      <CircleAlert aria-hidden className="size-3.5 shrink-0" />
      <span className="min-w-0">{local.error}</span>
      <button
        type="button"
        onClick={local.onRetry}
        className="shrink-0 font-semibold text-brand-text underline-offset-2 hover:underline"
      >
        {t("retry")}
      </button>
    </p>
  )
}

function TypingBubble() {
  const t = useTranslations("chats")

  return (
    <div
      role="status"
      aria-label={t("typing")}
      className="flex w-fit animate-pop items-center gap-1 self-start rounded-2xl rounded-es-md bg-bubble-in px-3.5 py-3 shadow-elev motion-reduce:animate-none"
    >
      {[0, 150, 300].map((delay) => (
        <span
          key={delay}
          style={{ animationDelay: `${delay}ms` }}
          className="size-[7px] animate-blink rounded-full bg-muted-foreground motion-reduce:animate-none"
        />
      ))}
    </div>
  )
}

export function MessagesSkeleton() {
  const rows = ["w-2/5", "w-1/3 self-end", "w-1/2", "w-1/4 self-end", "w-3/5", "w-2/5 self-end"]
  return (
    <div aria-hidden className="flex min-h-0 flex-1 flex-col justify-end gap-2 px-[clamp(16px,5vw,64px)] pt-6 pb-4">
      {rows.map((row, index) => (
        <Skeleton key={index} className={cn("h-10 rounded-2xl bg-bubble-in shadow-elev", row)} />
      ))}
    </div>
  )
}

export function MessageList({
  messages,
  readState,
  myId,
  isGroup,
  typing,
  now,
  hasOlder,
  loadingOlder,
  olderFailed,
  onLoadOlder,
  onIncomingVisible,
  onPinnedChange,
  onAction,
}: {
  messages: DisplayMessage[]
  readState: MemberReadState[]
  myId: string
  isGroup: boolean
  typing: boolean
  now: Date
  hasOlder: boolean
  loadingOlder: boolean
  olderFailed: boolean
  onLoadOlder: () => void
  onIncomingVisible: (messageId: string) => void
  onPinnedChange?: (pinned: boolean) => void
  onAction: ActionHandler
}) {
  const t = useTranslations()
  const locale = useLocale()
  const desktop = useDesktop()
  const [sheet, setSheet] = useState<ActionTarget | null>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const topSentinel = useRef<HTMLDivElement>(null)
  const pinned = useRef(true)
  const anchor = useRef<{ id: string; offset: number } | null>(null)
  const edges = useRef<{ top: string | null; last: string | null }>({ top: null, last: null })
  const onVisible = useRef(onIncomingVisible)
  const loadOlder = useRef(onLoadOlder)
  const onPinned = useRef(onPinnedChange)

  const last = messages.at(-1)
  const lastId = last?.id ?? null
  const lastMine = last?.sender.id === myId
  const topKey = `${messages[0]?.id ?? ""}|${loadingOlder}|${olderFailed}`
  const newestIncoming = messages.findLast((message) => !message.local && message.sender.id !== myId)?.id ?? null

  useLayoutEffect(() => {
    onVisible.current = onIncomingVisible
    loadOlder.current = onLoadOlder
    onPinned.current = onPinnedChange
  })

  function setPinned(value: boolean) {
    if (pinned.current === value) return
    pinned.current = value
    onPinned.current?.(value)
  }

  function captureAnchor() {
    const element = scroller.current
    if (!element) return
    const top = element.getBoundingClientRect().top
    for (const node of element.querySelectorAll<HTMLElement>("[data-message-id]")) {
      const rect = node.getBoundingClientRect()
      if (rect.bottom > top) {
        anchor.current = { id: node.dataset.messageId ?? "", offset: rect.top - top }
        return
      }
    }
    anchor.current = null
  }

  useLayoutEffect(() => {
    const element = scroller.current
    if (!element) return
    const previous = edges.current
    if (lastId !== previous.last && lastMine) setPinned(true)

    if (pinned.current) {
      element.scrollTop = element.scrollHeight
    } else if (topKey !== previous.top && anchor.current) {
      const node = element.querySelector(`[data-message-id="${CSS.escape(anchor.current.id)}"]`)
      if (node) {
        const offset = node.getBoundingClientRect().top - element.getBoundingClientRect().top
        element.scrollTop += offset - anchor.current.offset
      }
    }

    edges.current = { top: topKey, last: lastId }
    captureAnchor()
  }, [topKey, lastId, lastMine, typing])

  useEffect(() => {
    const element = scroller.current
    if (!element) return
    const observer = new ResizeObserver(() => {
      if (pinned.current) element.scrollTop = element.scrollHeight
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const element = scroller.current
    const node = topSentinel.current
    if (!element || !node || !hasOlder || loadingOlder || olderFailed) return
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) loadOlder.current()
      },
      { root: element, rootMargin: "400px 0px 0px 0px" },
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [hasOlder, loadingOlder, olderFailed])

  useEffect(() => {
    const element = scroller.current
    if (!element || !newestIncoming) return
    const node = element.querySelector(`[data-message-id="${CSS.escape(newestIncoming)}"]`)
    if (!node) return
    let visible = false
    const report = () => {
      if (visible && document.visibilityState === "visible") onVisible.current(newestIncoming)
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        visible = entry.isIntersecting
        report()
      },
      { root: element },
    )
    observer.observe(node)
    document.addEventListener("visibilitychange", report)
    return () => {
      observer.disconnect()
      document.removeEventListener("visibilitychange", report)
    }
  }, [newestIncoming])

  function onScroll() {
    const element = scroller.current
    if (!element) return
    setPinned(element.scrollHeight - element.clientHeight - element.scrollTop < 8)
    captureAnchor()
  }

  return (
    <>
      <div
        ref={scroller}
        onScroll={onScroll}
        role="log"
        aria-label={t("chat.messages")}
        className="scrollbar-thin min-h-0 flex-1 overflow-y-auto overscroll-contain"
      >
        <div className="flex min-h-full flex-col justify-end px-[clamp(16px,5vw,64px)] pt-6 pb-4">
          <div ref={topSentinel} aria-hidden className="h-px shrink-0" />
          {loadingOlder && (
            <div aria-hidden className="flex flex-col gap-2 pb-3">
              <Skeleton className="h-10 w-2/5 rounded-2xl bg-bubble-in" />
              <Skeleton className="h-10 w-1/3 self-end rounded-2xl bg-bubble-in" />
            </div>
          )}
          {olderFailed && (
            <div role="alert" className="flex flex-col items-center gap-2 pb-3 text-center">
              <p className="text-sm text-muted-foreground">{t("chat.olderError")}</p>
              <Button variant="outline" onClick={() => loadOlder.current()}>
                {t("common.retry")}
              </Button>
            </div>
          )}
          {messages.length === 0 && !typing && (
            <p className="self-center text-sm text-muted-foreground">{t("chats.preview.empty")}</p>
          )}
          {groupByDay(messages, myId).map((day) => (
            <div key={day.key} className="flex flex-col">
              <p className="my-3 self-center rounded-full bg-header px-3.5 py-1.5 text-xs text-muted-foreground shadow-elev">
                {formatDayLabel(day.date, now, locale)}
              </p>
              {day.runs.map((run) =>
                run.system ? (
                  <p
                    key={run.messages[0].id}
                    id={`message-${run.messages[0].id}`}
                    data-message-id={run.messages[0].id}
                    dir="auto"
                    className="mb-2.5 max-w-[85%] self-center rounded-full bg-header px-3.5 py-1.5 text-center text-xs text-muted-foreground shadow-elev"
                  >
                    {run.messages[0].content}
                  </p>
                ) : (
                  <div key={run.messages[0].id} className="mb-2.5 flex flex-col gap-1">
                    {run.messages.map((message, index) => (
                      <div key={message.local ? `local-${message.id}` : message.id} className="contents">
                        <Bubble
                          message={message}
                          out={run.out}
                          first={index === 0}
                          last={index === run.messages.length - 1}
                          isGroup={isGroup}
                          status={run.out ? statusOf(message, readState, myId) : null}
                          actions={actionsFor(message, myId)}
                          desktop={desktop}
                          highlighted={sheet?.message.id === message.id}
                          onAction={onAction}
                          onLongPress={setSheet}
                        />
                        {message.local?.state === "failed" && <FailedNote local={message.local} />}
                      </div>
                    ))}
                  </div>
                ),
              )}
            </div>
          ))}
          {typing && <TypingBubble />}
        </div>
      </div>
      {!desktop && <MessageActionsDrawer target={sheet} onClose={() => setSheet(null)} onAction={onAction} />}
    </>
  )
}
