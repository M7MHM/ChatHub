"use client"

import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react"
import { Check, Pencil, Reply, SendHorizontal, X } from "lucide-react"
import { useTranslations } from "next-intl"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import type { MessageResponse, MessageType } from "@/types/api"

export interface ComposerMode {
  kind: "reply" | "edit"
  message: MessageResponse
}

const MOBILE_QUERY = "(max-width: 767px)"
const mediaLabels: Partial<Record<MessageType, "photo" | "file" | "voice">> = {
  Image: "photo",
  File: "file",
  Voice: "voice",
}

function ModeBar({ mode, myId, onCancel }: { mode: ComposerMode; myId: string; onCancel: () => void }) {
  const t = useTranslations()
  const { message } = mode
  const media = mediaLabels[message.type]
  const Icon = mode.kind === "edit" ? Pencil : Reply
  const title =
    mode.kind === "edit"
      ? t("chat.editing")
      : message.sender.id === myId
        ? t("chats.you")
        : message.sender.displayName
  const line = message.isDeleted
    ? t("chats.preview.deleted")
    : media
      ? t(`chats.preview.${media}`)
      : message.content

  return (
    <div className="mb-2 flex min-w-0 items-center gap-3 rounded-2xl border bg-header py-1.5 ps-3.5 pe-1.5 shadow-elev">
      <Icon aria-hidden className={cn("size-5 shrink-0 text-brand-text", mode.kind === "reply" && "rtl:-scale-x-100")} />
      <div className="min-w-0 flex-1 border-s-[3px] border-brand-text ps-2.5">
        <p dir="auto" className="w-fit max-w-full truncate text-[13px] font-semibold text-brand-text">
          {title}
        </p>
        <p
          dir="auto"
          className={cn("w-fit max-w-full truncate text-[13px] text-muted-foreground", message.isDeleted && "italic")}
        >
          {line}
        </p>
      </div>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label={t(mode.kind === "edit" ? "chat.cancelEdit" : "chat.cancelReply")}
        onClick={onCancel}
      >
        <X />
      </Button>
    </div>
  )
}

export function Composer({
  mode,
  myId,
  onSend,
  onTyping,
  onCancelMode,
  onEditLast,
}: {
  mode: ComposerMode | null
  myId: string
  onSend: (text: string) => void
  onTyping?: () => void
  onCancelMode: () => void
  onEditLast: () => boolean
}) {
  const t = useTranslations("chat")
  const [text, setText] = useState("")
  const [draft, setDraft] = useState("")
  const modeKey = mode ? `${mode.kind}:${mode.message.id}` : ""
  const [shownKey, setShownKey] = useState(modeKey)
  const field = useRef<HTMLTextAreaElement>(null)
  const editing = mode?.kind === "edit"
  const canSend = text.trim().length > 0

  if (modeKey !== shownKey) {
    const wasEditing = shownKey.startsWith("edit:")
    setShownKey(modeKey)
    if (mode?.kind === "edit") {
      if (!wasEditing) setDraft(text)
      setText(mode.message.content ?? "")
    } else if (wasEditing) {
      setText(draft)
    }
  }

  useLayoutEffect(() => {
    const element = field.current
    if (!element) return
    element.style.height = "auto"
    element.style.height = `${element.scrollHeight}px`
  }, [text])

  useEffect(() => {
    const element = field.current
    if (!modeKey || !element) return
    element.focus()
    element.setSelectionRange(element.value.length, element.value.length)
  }, [modeKey])

  function send() {
    const value = text.trim()
    if (!value) return
    onSend(value)
    setText("")
    field.current?.focus()
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.nativeEvent.isComposing) return
    if (event.key === "Escape" && mode) {
      event.preventDefault()
      onCancelMode()
      return
    }
    const mobile = window.matchMedia(MOBILE_QUERY).matches
    if (event.key === "ArrowUp" && text === "" && !editing && !event.shiftKey && !mobile) {
      if (onEditLast()) event.preventDefault()
      return
    }
    if (event.key !== "Enter" || event.shiftKey || mobile) return
    event.preventDefault()
    send()
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        send()
      }}
      className="flex shrink-0 flex-col p-3 pb-[max(1rem,env(safe-area-inset-bottom))]"
    >
      {mode && <ModeBar mode={mode} myId={myId} onCancel={onCancelMode} />}
      <div className="flex min-w-0 items-end gap-2">
        <div className="flex min-h-[52px] min-w-0 flex-1 items-center rounded-[26px] border bg-header p-1.5 shadow-elev transition-colors duration-150 focus-within:border-primary">
          <textarea
            ref={field}
            rows={1}
            maxLength={4000}
            value={text}
            onChange={(event) => {
              setText(event.target.value)
              if (event.target.value.trim() && !editing) onTyping?.()
            }}
            onKeyDown={onKeyDown}
            placeholder={t("placeholder")}
            aria-label={t("placeholder")}
            className="max-h-[calc(5lh+1rem)] min-h-10 w-full min-w-0 resize-none bg-transparent px-3 py-2 text-base leading-normal outline-none placeholder:text-muted-foreground md:text-[15px]"
          />
        </div>
        <Button
          type="submit"
          size="round"
          disabled={!canSend}
          aria-label={editing ? t("save") : t("send")}
          className="shrink-0"
        >
          {editing ? <Check /> : <SendHorizontal className="rtl:-scale-x-100" />}
        </Button>
      </div>
    </form>
  )
}
