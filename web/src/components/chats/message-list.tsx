"use client"

import { useEffect, useLayoutEffect, useRef } from "react"
import { Ban, Check, CheckCheck } from "lucide-react"
import { useLocale, useTranslations } from "next-intl"
import { avatarTextColor } from "@/components/user-avatar"
import { getDirection } from "@/i18n/config"
import { formatDayLabel, formatTime } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { MemberReadState, MessageResponse } from "@/types/api"

type Status = "sent" | "delivered" | "read"

interface Run {
  out: boolean
  messages: MessageResponse[]
}

interface Day {
  key: string
  date: Date
  runs: Run[]
}

function statusOf(message: MessageResponse, readState: MemberReadState[], myId: string): Status {
  const sentAt = Date.parse(message.createdAtUtc)
  const reached = (value: string | null) => value !== null && Date.parse(value) >= sentAt
  const others = readState.filter((state) => state.userId !== myId)
  if (others.length === 0) return "sent"
  if (others.every((state) => reached(state.lastReadMessageAtUtc))) return "read"
  if (others.every((state) => reached(state.lastDeliveredMessageAtUtc) || reached(state.lastReadMessageAtUtc)))
    return "delivered"
  return "sent"
}

function groupByDay(messages: MessageResponse[], myId: string): Day[] {
  const days: Day[] = []
  for (const message of messages) {
    const date = new Date(message.createdAtUtc)
    const key = date.toDateString()
    let day = days.at(-1)
    if (!day || day.key !== key) {
      day = { key, date, runs: [] }
      days.push(day)
    }
    let run = day.runs.at(-1)
    if (!run || run.messages[0].sender.id !== message.sender.id) {
      run = { out: message.sender.id === myId, messages: [] }
      day.runs.push(run)
    }
    run.messages.push(message)
  }
  return days
}

function Bubble({
  message,
  out,
  first,
  last,
  isGroup,
  status,
}: {
  message: MessageResponse
  out: boolean
  first: boolean
  last: boolean
  isGroup: boolean
  status: Status | null
}) {
  const t = useTranslations()
  const locale = useLocale()
  const Tick = status === "sent" ? Check : CheckCheck
  const muted = out ? "text-bubble-out-foreground/70" : "text-muted-foreground"

  const meta = (
    <span className="float-end ms-3 mt-1.5">
      <span dir={getDirection(locale)} className={cn("flex items-center gap-1 text-[11px] leading-4", muted)}>
        {message.isEdited && !message.isDeleted && <span>{t("chat.edited")}</span>}
        <time dateTime={message.createdAtUtc}>{formatTime(new Date(message.createdAtUtc), locale)}</time>
        {status && !message.isDeleted && (
          <Tick
            role="img"
            aria-label={t(`chat.status.${status}`)}
            className={cn("size-4", status === "read" ? "text-tick-read" : "text-tick")}
          />
        )}
      </span>
    </span>
  )

  return (
    <div
      className={cn(
        "max-w-[86%] min-w-0 rounded-2xl px-3 pt-2 pb-1.5 text-[15px]/[1.5] shadow-elev md:max-w-[min(560px,78%)]",
        out ? "self-end bg-bubble-out text-bubble-out-foreground" : "self-start bg-bubble-in text-bubble-in-foreground",
        last && (out ? "rounded-ee-md" : "rounded-es-md"),
      )}
    >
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
        <p dir="auto" className="whitespace-pre-wrap wrap-break-word">
          {message.content}
          {meta}
        </p>
      )}
    </div>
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

export function MessageList({
  messages,
  readState,
  myId,
  isGroup,
  typing,
  now,
}: {
  messages: MessageResponse[]
  readState: MemberReadState[]
  myId: string
  isGroup: boolean
  typing: boolean
  now: Date
}) {
  const t = useTranslations()
  const locale = useLocale()
  const scroller = useRef<HTMLDivElement>(null)
  const pinned = useRef(true)

  useLayoutEffect(() => {
    const element = scroller.current
    if (!element) return
    element.scrollTop = element.scrollHeight
    pinned.current = true
  }, [messages.length, typing])

  useEffect(() => {
    const element = scroller.current
    if (!element) return
    const observer = new ResizeObserver(() => {
      if (pinned.current) element.scrollTop = element.scrollHeight
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  function trackPin() {
    const element = scroller.current
    if (element) pinned.current = element.scrollHeight - element.clientHeight - element.scrollTop < 8
  }

  return (
    <div
      ref={scroller}
      onScroll={trackPin}
      role="log"
      aria-label={t("chat.messages")}
      className="scrollbar-thin min-h-0 flex-1 overflow-y-auto overscroll-contain"
    >
      <div className="flex min-h-full flex-col justify-end px-[clamp(16px,5vw,64px)] pt-6 pb-4">
        {messages.length === 0 && !typing && (
          <p className="self-center text-sm text-muted-foreground">{t("chats.preview.empty")}</p>
        )}
        {groupByDay(messages, myId).map((day) => (
          <div key={day.key} className="flex flex-col">
            <p className="my-3 self-center rounded-full bg-header px-3.5 py-1.5 text-xs text-muted-foreground shadow-elev">
              {formatDayLabel(day.date, now, locale)}
            </p>
            {day.runs.map((run) => (
              <div key={run.messages[0].id} className="mb-2.5 flex flex-col gap-1">
                {run.messages.map((message, index) => (
                  <Bubble
                    key={message.id}
                    message={message}
                    out={run.out}
                    first={index === 0}
                    last={index === run.messages.length - 1}
                    isGroup={isGroup}
                    status={run.out ? statusOf(message, readState, myId) : null}
                  />
                ))}
              </div>
            ))}
          </div>
        ))}
        {typing && <TypingBubble />}
      </div>
    </div>
  )
}
