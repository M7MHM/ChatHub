"use client"

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ChangeEvent,
  type ClipboardEvent,
  type KeyboardEvent,
} from "react"
import Image from "next/image"
import {
  Check,
  FileText,
  Image as ImageIcon,
  Mic,
  Paperclip,
  Pencil,
  Reply,
  SendHorizontal,
  Trash2,
  X,
} from "lucide-react"
import { useLocale, useTranslations } from "next-intl"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Drawer, DrawerClose, DrawerContent, DrawerTitle, DrawerTrigger } from "@/components/ui/drawer"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { useDesktop } from "@/hooks/use-desktop"
import { useVoiceRecorder } from "@/hooks/use-voice-recorder"
import { FILE_ACCEPT, PHOTO_ACCEPT, extensionLabel, type PickedAttachment } from "@/lib/attachments"
import { formatFileSize } from "@/lib/format"
import { formatDuration } from "@/lib/voice"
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

function AttachmentBar({ attachment, onRemove }: { attachment: PickedAttachment; onRemove: () => void }) {
  const t = useTranslations("chat")
  const locale = useLocale()
  const { file, previewUrl } = attachment

  return (
    <div className="mb-2 flex min-w-0 items-center gap-3 rounded-2xl border bg-header py-1.5 ps-2 pe-1.5 shadow-elev">
      {previewUrl ? (
        <Image
          src={previewUrl}
          alt=""
          width={40}
          height={40}
          unoptimized
          className="size-10 shrink-0 rounded-lg object-cover"
        />
      ) : (
        <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand-text">
          <FileText aria-hidden className="size-5" />
        </span>
      )}
      <div className="min-w-0 flex-1">
        <p dir="auto" className="w-fit max-w-full truncate text-sm font-medium">
          {file.name}
        </p>
        <p className="text-[13px] text-muted-foreground">
          <span dir="ltr">{extensionLabel(file.name)}</span> · {formatFileSize(file.size, locale)}
        </p>
      </div>
      <Button type="button" variant="ghost" size="icon" aria-label={t("removeAttachment")} onClick={onRemove}>
        <X />
      </Button>
    </div>
  )
}

function AttachButton({ onPhoto, onFile }: { onPhoto: () => void; onFile: () => void }) {
  const t = useTranslations("chat")
  const desktop = useDesktop()
  const options = [
    { key: "attachPhoto", Icon: ImageIcon, run: onPhoto },
    { key: "attachFile", Icon: FileText, run: onFile },
  ] as const
  const trigger = (
    <button
      type="button"
      aria-label={t("attach")}
      className="flex size-10 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors duration-150 hover:bg-accent hover:text-foreground data-[state=open]:bg-accent data-[state=open]:text-foreground"
    >
      <Paperclip aria-hidden className="size-5" />
    </button>
  )

  if (desktop) {
    return (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>{trigger}</DropdownMenuTrigger>
        <DropdownMenuContent align="end" side="top">
          {options.map(({ key, Icon, run }) => (
            <DropdownMenuItem key={key} onSelect={run}>
              <Icon aria-hidden />
              {t(key)}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    )
  }

  return (
    <Drawer>
      <DrawerTrigger asChild>{trigger}</DrawerTrigger>
      <DrawerContent aria-describedby={undefined}>
        <DrawerTitle className="sr-only">{t("attach")}</DrawerTitle>
        <div className="flex flex-col px-2 pb-1">
          {options.map(({ key, Icon, run }) => (
            <DrawerClose key={key} asChild>
              <button
                type="button"
                onClick={run}
                className="flex min-h-14 items-center gap-4 rounded-xl px-3 text-start text-[15px] font-medium transition-colors duration-150 hover:bg-accent active:bg-accent"
              >
                <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand-text">
                  <Icon aria-hidden className="size-5" />
                </span>
                {t(key)}
              </button>
            </DrawerClose>
          ))}
        </div>
      </DrawerContent>
    </Drawer>
  )
}

export function Composer({
  mode,
  myId,
  attachment,
  onSend,
  onTyping,
  onCancelMode,
  onEditLast,
  onAttach,
  onRemoveAttachment,
  onVoice,
}: {
  mode: ComposerMode | null
  myId: string
  attachment: PickedAttachment | null
  onSend: (text: string) => void
  onTyping?: () => void
  onCancelMode: () => void
  onEditLast: () => boolean
  onAttach: (files: File[]) => void
  onRemoveAttachment: () => void
  onVoice?: (file: File, durationMs: number) => void
}) {
  const t = useTranslations("chat")
  const recorder = useVoiceRecorder({
    onRecorded: (file, durationMs) => onVoice?.(file, durationMs),
    onProblem: (problem) => {
      if (problem === "tooShort") toast(t(`voice.errors.${problem}`))
      else toast.error(t(`voice.errors.${problem}`))
    },
  })
  const recording = recorder.state !== "idle"
  const { cancel: cancelRecording } = recorder

  useEffect(() => {
    if (!recording) return
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return
      event.preventDefault()
      cancelRecording()
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [recording, cancelRecording])
  const [text, setText] = useState("")
  const [draft, setDraft] = useState("")
  const modeKey = mode ? `${mode.kind}:${mode.message.id}` : ""
  const [shownKey, setShownKey] = useState(modeKey)
  const field = useRef<HTMLTextAreaElement>(null)
  const photoInput = useRef<HTMLInputElement>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const editing = mode?.kind === "edit"
  const withAttachment = attachment !== null && !editing
  const canSend = text.trim().length > 0 || withAttachment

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

  useEffect(() => {
    if (attachment && !window.matchMedia(MOBILE_QUERY).matches) field.current?.focus()
  }, [attachment])

  function send() {
    const value = text.trim()
    if (!value && !withAttachment) return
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
    if (event.key === "ArrowUp" && text === "" && !editing && !attachment && !event.shiftKey && !mobile) {
      if (onEditLast()) event.preventDefault()
      return
    }
    if (event.key !== "Enter" || event.shiftKey || mobile) return
    event.preventDefault()
    send()
  }

  function onPaste(event: ClipboardEvent<HTMLTextAreaElement>) {
    if (editing) return
    const { clipboardData } = event
    const files = [...clipboardData.files]
    if (files.length === 0 || clipboardData.types.includes("text/plain")) return
    event.preventDefault()
    onAttach(files)
  }

  function onPicked(event: ChangeEvent<HTMLInputElement>) {
    const files = [...(event.target.files ?? [])]
    event.target.value = ""
    if (files.length > 0) onAttach(files)
  }

  return (
    <form
      // Chrome on iOS autofill adds a __gcruniqueid attribute before React hydrates.
      suppressHydrationWarning
      onSubmit={(event) => {
        event.preventDefault()
        send()
      }}
      className="flex shrink-0 flex-col p-3 pb-[max(1rem,env(safe-area-inset-bottom))]"
    >
      {mode && <ModeBar mode={mode} myId={myId} onCancel={onCancelMode} />}
      {attachment && !editing && <AttachmentBar attachment={attachment} onRemove={onRemoveAttachment} />}
      <input ref={photoInput} type="file" accept={PHOTO_ACCEPT} hidden onChange={onPicked} />
      <input ref={fileInput} type="file" accept={FILE_ACCEPT} hidden onChange={onPicked} />
      {recording ? (
        <div className="flex min-w-0 items-end gap-2">
          <div className="flex min-h-[52px] min-w-0 flex-1 items-center gap-2 rounded-[26px] border border-destructive/40 bg-header p-1.5 shadow-elev">
            <button
              type="button"
              onClick={recorder.cancel}
              aria-label={t("voice.cancel")}
              className="flex size-10 shrink-0 items-center justify-center rounded-full text-destructive transition-colors duration-150 hover:bg-destructive/10"
            >
              <Trash2 aria-hidden className="size-5" />
            </button>
            <span aria-hidden className="size-2.5 shrink-0 animate-pulse rounded-full bg-destructive motion-reduce:animate-none" />
            <span dir="ltr" className="min-w-0 shrink-0 text-[15px] font-medium tabular-nums">
              {formatDuration(recorder.elapsed / 1000)}
            </span>
            <span className="min-w-0 flex-1 truncate text-sm text-muted-foreground">
              {recorder.state === "starting" ? t("voice.starting") : t("voice.recording")}
            </span>
            <Mic aria-hidden className="me-2 size-5 shrink-0 animate-pulse text-destructive motion-reduce:animate-none" />
          </div>
          <Button
            type="button"
            size="round"
            onClick={recorder.send}
            disabled={recorder.state !== "recording"}
            aria-label={t("voice.send")}
            className="shrink-0"
          >
            <SendHorizontal className="rtl:-scale-x-100" />
          </Button>
        </div>
      ) : (
        <div className="flex min-w-0 items-end gap-2">
          <div className="flex min-h-[52px] min-w-0 flex-1 items-end gap-1 rounded-[26px] border bg-header p-1.5 shadow-elev transition-colors duration-150 focus-within:border-primary">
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
              onPaste={onPaste}
              placeholder={withAttachment ? t("captionPlaceholder") : t("placeholder")}
              aria-label={withAttachment ? t("captionPlaceholder") : t("placeholder")}
              className="max-h-[calc(5lh+1rem)] min-h-10 w-full min-w-0 resize-none bg-transparent px-3 py-2 text-base leading-normal outline-none placeholder:text-muted-foreground md:text-[15px]"
            />
            {!editing && (
              <AttachButton onPhoto={() => photoInput.current?.click()} onFile={() => fileInput.current?.click()} />
            )}
          </div>
          {!editing && !canSend && onVoice ? (
            <Button type="button" size="round" onClick={recorder.start} aria-label={t("voice.record")} className="shrink-0">
              <Mic />
            </Button>
          ) : (
            <Button
              type="submit"
              size="round"
              disabled={!canSend}
              aria-label={editing ? t("save") : t("send")}
              className="shrink-0"
            >
              {editing ? <Check /> : <SendHorizontal className="rtl:-scale-x-100" />}
            </Button>
          )}
        </div>
      )}
    </form>
  )
}
