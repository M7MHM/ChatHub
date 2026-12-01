"use client"

import { useCallback, useEffect, useRef, useState, type DragEvent } from "react"
import { useQueryClient } from "@tanstack/react-query"
import { ArrowLeft, Ban, Trash2, Upload } from "lucide-react"
import { useParams } from "next/navigation"
import { useLocale, useTranslations } from "next-intl"
import { toast } from "sonner"
import { useBackToList } from "@/components/chats/chats-section"
import { Composer, type ComposerMode } from "@/components/chats/composer"
import { ConnectingBar } from "@/components/connecting-bar"
import type { MessageAction } from "@/components/chats/message-actions"
import { MessageList, MessagesSkeleton, type DisplayMessage } from "@/components/chats/message-list"
import { TypingText } from "@/components/chats/typing-text"
import { UserAvatar } from "@/components/user-avatar"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button, buttonVariants } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { clearUnread, useConversationDetails, useConversations } from "@/hooks/use-conversations"
import { ChatInfoPanel, LeaveGroupDialog, usePresenceLabel } from "@/components/chats/chat-info"
import { ChatConfirmDialog, ChatMenu, type ChatMenuAction, type ConfirmKind } from "@/components/chats/chat-menu"
import { useBlockedByMe, useChatSettings } from "@/hooks/use-chat-settings"
import { useDesktop } from "@/hooks/use-desktop"
import { useOpenChat } from "@/hooks/use-live-updates"
import { useMe } from "@/hooks/use-me"
import {
  markPointer,
  replyPreviewOf,
  useDeleteMessage,
  useEditMessage,
  useMessages,
  useReadState,
  useSendMessage,
} from "@/hooks/use-messages"
import { useNow } from "@/hooks/use-now"
import { useTypingSignal, useTypists, type Typist } from "@/hooks/use-typing"
import { ApiError } from "@/lib/api"
import { MAX_FILE_BYTES, checkAttachment, type PickedAttachment } from "@/lib/attachments"
import { actionErrorReason, sendErrorKey } from "@/lib/chat-errors"
import { formatFileSize } from "@/lib/format"
import type { ConversationType, MessageResponse, UserSummary } from "@/types/api"

interface Header {
  type: ConversationType
  title: string
  imageUrl: string | null
  otherUser: UserSummary | null
}

function StatusLine({
  header,
  memberCount,
  typists,
  now,
}: {
  header: Header
  memberCount: number | null
  typists: readonly Typist[]
  now: number
}) {
  const t = useTranslations()
  const presence = usePresenceLabel(header.type === "Direct" ? header.otherUser : null, now)

  if (typists.length > 0) {
    return (
      <p className="truncate text-[13px] text-brand-text">
        <TypingText typists={typists} isGroup={header.type === "Group"} />
      </p>
    )
  }

  if (header.type === "Group") {
    return memberCount ? (
      <p className="truncate text-[13px] text-muted-foreground">{t("chat.members", { count: memberCount })}</p>
    ) : null
  }

  if (header.otherUser?.isOnline) {
    return (
      <p className="flex items-center gap-1.5 text-[13px] text-muted-foreground">
        <span aria-hidden className="size-2 shrink-0 rounded-full bg-online" />
        {presence}
      </p>
    )
  }
  return presence ? <p className="truncate text-[13px] text-muted-foreground">{presence}</p> : null
}

const hasFiles = (event: DragEvent) => event.dataTransfer.types.includes("Files")

export function ChatView() {
  const t = useTranslations()
  const locale = useLocale()
  const desktop = useDesktop()
  const { id } = useParams<{ id: string }>()
  const backToList = useBackToList()
  const queryClient = useQueryClient()
  const { items } = useConversations()
  const details = useConversationDetails(id)
  const { data: me } = useMe()
  const now = useNow()
  const history = useMessages(id)
  const readState = useReadState(id)
  const outbox = useSendMessage(id)
  const typists = useTypists(id)
  const typingSignal = useTypingSignal(id)
  const [mode, setMode] = useState<ComposerMode | null>(null)
  const [deleting, setDeleting] = useState<MessageResponse | null>(null)
  const editMessage = useEditMessage(id, (error) => {
    toast.error(t("chat.editFailed", { reason: actionErrorReason(error) }))
  })
  const deleteMessage = useDeleteMessage(id, (error) => {
    toast.error(t("chat.deleteFailed", { reason: actionErrorReason(error) }))
  })
  const [attachment, setAttachment] = useState<PickedAttachment | null>(null)
  const [dragging, setDragging] = useState(false)
  const handedOff = useRef(new Set<string>())
  const dragDepth = useRef(0)
  const deliveredSent = useRef(false)
  const readSentFor = useRef<string | null>(null)
  const atBottom = useRef(true)

  const seeing = useCallback(() => atBottom.current && document.visibilityState === "visible", [])
  useOpenChat(id, seeing)

  useEffect(() => {
    const url = attachment?.previewUrl
    const sent = handedOff.current
    return () => {
      if (url && !sent.has(url)) URL.revokeObjectURL(url)
    }
  }, [attachment])

  useEffect(() => {
    const guard = (event: globalThis.DragEvent) => {
      if (event.defaultPrevented || !event.dataTransfer?.types.includes("Files")) return
      event.preventDefault()
      event.dataTransfer.dropEffect = "none"
    }
    window.addEventListener("dragover", guard)
    window.addEventListener("drop", guard)
    return () => {
      window.removeEventListener("dragover", guard)
      window.removeEventListener("drop", guard)
    }
  }, [])

  const item = items.find((entry) => entry.id === id)
  const source = item ?? details.data
  const header: Header | null = source
    ? { type: source.type, title: source.title ?? "", imageUrl: source.imageUrl, otherUser: source.otherUser }
    : null
  const missing =
    !item && details.error instanceof ApiError && (details.error.status === 404 || details.error.status === 403)
  const failed = !item && details.isError && !missing
  const myId = me?.id ?? ""
  const otherUserId = header?.type === "Direct" ? (header.otherUser?.id ?? null) : null
  const blocked = useBlockedByMe(otherUserId)
  const muted = item?.isMuted ?? details.data?.isMuted ?? false
  const [confirm, setConfirm] = useState<ConfirmKind | null>(null)
  const runSetting = useChatSettings(id, otherUserId, (action, error) => {
    toast.error(t(`chatMenu.errors.${action}`, { reason: actionErrorReason(error) }))
  })
  const [infoOpen, setInfoOpen] = useState(false)
  const [leaveOpen, setLeaveOpen] = useState(false)
  const isGroup = header?.type === "Group"
  const menuActions: ChatMenuAction[] = [isGroup ? "groupInfo" : "contactInfo", muted ? "unmute" : "mute", "clear"]
  if (otherUserId) menuActions.push(blocked ? "unblock" : "block")
  if (isGroup) menuActions.push("leave")
  const mustTransfer =
    details.data?.myRole === "Owner" && details.data.members.some((member) => member.user.id !== myId)

  function chooseSetting(action: ChatMenuAction) {
    if (action === "groupInfo" || action === "contactInfo") setInfoOpen(true)
    else if (action === "leave") setLeaveOpen(true)
    else if (action === "mute" || action === "unmute") runSetting(action)
    else setConfirm(action)
  }

  const newestIncoming = history.messages.findLast((message) => message.sender.id !== myId)?.id ?? null

  useEffect(() => {
    if (!me || !newestIncoming || deliveredSent.current) return
    deliveredSent.current = true
    markPointer(id, "delivered", newestIncoming).catch(() => undefined)
  }, [id, me, newestIncoming])

  const onIncomingVisible = useCallback(
    (messageId: string) => {
      if (readSentFor.current === messageId) return
      readSentFor.current = messageId
      clearUnread(queryClient, id)
      markPointer(id, "read", messageId).catch(() => {
        if (readSentFor.current === messageId) readSentFor.current = null
      })
    },
    [id, queryClient],
  )

  const listUnread = item?.unreadCount ?? 0
  const listLastAt = item?.lastMessage?.sentAtUtc ?? null
  const loadedLastAt = history.messages.at(-1)?.createdAtUtc ?? null

  useEffect(() => {
    if (listUnread === 0 || !newestIncoming || readSentFor.current !== newestIncoming) return
    if (listLastAt && loadedLastAt && Date.parse(listLastAt) > Date.parse(loadedLastAt)) return
    clearUnread(queryClient, id)
  }, [id, queryClient, listUnread, listLastAt, loadedLastAt, newestIncoming])

  const sentLocalIds = new Set(history.messages.map((message) => message.localId))
  const sender: UserSummary | null = me
    ? {
        id: me.id,
        username: me.username,
        displayName: me.displayName,
        avatarUrl: me.avatarUrl,
        isOnline: true,
        lastSeenUtc: null,
      }
    : null
  const pending: DisplayMessage[] = sender
    ? outbox.pending
        .filter((entry) => !sentLocalIds.has(entry.localId))
        .sort((a, b) => a.createdAtUtc.localeCompare(b.createdAtUtc))
        .map((entry) => ({
          id: entry.localId,
          conversationId: id,
          sender,
          type: entry.attachment?.kind ?? "Text",
          content: entry.content || null,
          attachment: entry.attachment && {
            fileId: "",
            fileName: entry.attachment.fileName,
            contentType: entry.attachment.contentType,
            sizeBytes: entry.attachment.sizeBytes,
            url: entry.attachment.previewUrl ?? "",
          },
          replyTo: entry.replyTo,
          isEdited: false,
          isDeleted: false,
          createdAtUtc: entry.createdAtUtc,
          editedAtUtc: null,
          local: {
            state: entry.status === "error" ? "failed" : "sending",
            error: entry.status === "error" ? t(`chat.sendErrors.${sendErrorKey(entry.error)}`) : null,
            onRetry: () => outbox.retry(entry),
            onRemove: () => outbox.discard(entry),
            onCancel: entry.attachment ? () => outbox.discard(entry) : undefined,
          },
        }))
    : []

  const modeTarget = mode ? (history.messages.find((message) => message.id === mode.message.id) ?? mode.message) : null
  const activeMode: ComposerMode | null =
    mode && modeTarget && !(mode.kind === "edit" && modeTarget.isDeleted)
      ? { kind: mode.kind, message: modeTarget }
      : null

  function send(content: string) {
    if (activeMode?.kind === "edit") {
      const target = activeMode.message
      setMode(null)
      if (content !== target.content) editMessage.mutate({ message: target, content })
      return
    }
    if (!me) return
    typingSignal.sent()
    const replyTo = activeMode?.kind === "reply" ? replyPreviewOf(activeMode.message) : null
    const picked = attachment
    setMode(null)
    if (picked) {
      if (picked.previewUrl) handedOff.current.add(picked.previewUrl)
      setAttachment(null)
    }
    outbox.send(content, replyTo, picked)
  }

  function sendVoice(file: File, durationMs: number) {
    if (!me) return
    const replyTo = activeMode?.kind === "reply" ? replyPreviewOf(activeMode.message) : null
    if (activeMode?.kind === "reply") setMode(null)
    typingSignal.sent()
    outbox.send(
      "",
      replyTo,
      { file, kind: "Voice", contentType: file.type, previewUrl: URL.createObjectURL(file) },
      durationMs,
    )
  }

  function attach(files: File[]) {
    if (files.length > 1) {
      toast.error(t("chat.attachErrors.multiple"))
      return
    }
    const checked = checkAttachment(files[0])
    if (typeof checked === "string") {
      toast.error(t(`chat.attachErrors.${checked}`, { max: formatFileSize(MAX_FILE_BYTES, locale) }))
      return
    }
    setAttachment({ ...checked, previewUrl: checked.kind === "Image" ? URL.createObjectURL(checked.file) : null })
  }

  const canDrop = desktop && header !== null && activeMode?.kind !== "edit" && !blocked

  function onDragEnter(event: DragEvent) {
    if (!canDrop || !hasFiles(event)) return
    event.preventDefault()
    dragDepth.current += 1
    setDragging(true)
  }

  function onDragOver(event: DragEvent) {
    if (!canDrop || !hasFiles(event)) return
    event.preventDefault()
    event.dataTransfer.dropEffect = "copy"
  }

  function onDragLeave(event: DragEvent) {
    if (!canDrop || !hasFiles(event)) return
    dragDepth.current = Math.max(0, dragDepth.current - 1)
    if (dragDepth.current === 0) setDragging(false)
  }

  function onDrop(event: DragEvent) {
    if (!canDrop || !hasFiles(event)) return
    event.preventDefault()
    dragDepth.current = 0
    setDragging(false)
    attach([...event.dataTransfer.files])
  }

  function editLast() {
    if (!myId) return false
    const last = history.messages.findLast(
      (message) => message.sender.id === myId && message.type === "Text" && !message.isDeleted,
    )
    if (!last) return false
    setMode({ kind: "edit", message: last })
    return true
  }

  function copy(text: string) {
    const written = navigator.clipboard?.writeText(text) ?? Promise.reject(new Error("Clipboard unavailable."))
    written.then(
      () => toast.success(t("chat.copied")),
      () => toast.error(t("chat.copyFailed")),
    )
  }

  function onAction(action: MessageAction, message: DisplayMessage) {
    if (action === "reply" || action === "edit") setMode({ kind: action, message })
    else if (action === "delete") setDeleting(message)
    else copy(message.content ?? "")
  }

  return (
    <div className="flex h-full">
      <div className="flex h-full min-w-0 flex-1 flex-col">
        <header className="flex min-h-16 shrink-0 items-center gap-3 border-b bg-header px-3 md:min-h-[72px] md:px-5">
          <Button variant="ghost" size="icon" aria-label={t("chats.back")} onClick={backToList} className="md:hidden">
            <ArrowLeft className="rtl:-scale-x-100" />
          </Button>
          {header ? (
            <button
              type="button"
              onClick={() => setInfoOpen(true)}
              aria-haspopup="dialog"
              aria-expanded={infoOpen}
              className="-ms-2 flex min-w-0 flex-1 items-center gap-3 rounded-xl py-1 ps-2 text-start transition-colors duration-150 hover:bg-accent/60"
            >
              <UserAvatar size="sm" id={header.otherUser?.id ?? id} name={header.title} src={header.imageUrl} />
              <div className="min-w-0 flex-1">
                <h1 dir="auto" className="w-fit max-w-full truncate text-base font-semibold">
                  {header.title}
                </h1>
                <StatusLine
                  header={header}
                  memberCount={details.data?.members.length ?? null}
                  typists={typists}
                  now={now}
                />
              </div>
            </button>
          ) : (
            !missing &&
            !failed && (
              <>
                <Skeleton className="size-[42px] shrink-0 rounded-full" />
                <Skeleton className="h-4 w-32" />
              </>
            )
          )}
          {header && <ChatMenu actions={menuActions} onChoose={chooseSetting} />}
        </header>
        <ConnectingBar className="md:hidden" />

        <div
          onDragEnter={onDragEnter}
          onDragOver={onDragOver}
          onDragLeave={onDragLeave}
          onDrop={onDrop}
          className="relative flex min-h-0 flex-1 flex-col bg-panel bg-chat"
        >
          {dragging && (
            <div
              aria-hidden
              className="pointer-events-none absolute inset-3 z-30 flex animate-pop flex-col items-center justify-center gap-3 rounded-3xl border-2 border-dashed border-primary bg-panel/90 p-6 text-center motion-reduce:animate-none"
            >
              <span className="flex size-14 items-center justify-center rounded-2xl bg-brand-soft text-brand-text">
                <Upload className="size-7" />
              </span>
              <p className="text-[15px] font-semibold">{t("chat.dropTitle")}</p>
              <p className="text-[13px] text-muted-foreground">
                {t("chat.dropHint", { max: formatFileSize(MAX_FILE_BYTES, locale) })}
              </p>
            </div>
          )}
          {missing && <p className="m-auto p-6 text-sm text-muted-foreground">{t("chats.notFound")}</p>}
          {failed && (
            <div role="alert" className="m-auto flex flex-col items-center gap-3 p-6 text-center">
              <p className="text-sm text-muted-foreground">{t("chat.loadError")}</p>
              <Button variant="outline" onClick={() => void details.refetch()}>
                {t("common.retry")}
              </Button>
            </div>
          )}
          {header && (
            <>
              {history.isPending ? (
                <MessagesSkeleton />
              ) : history.isLoadingError ? (
                <div role="alert" className="m-auto flex flex-col items-center gap-3 p-6 text-center">
                  <p className="text-sm text-muted-foreground">{t("chat.messagesError")}</p>
                  <Button variant="outline" onClick={() => void history.refetch()}>
                    {t("common.retry")}
                  </Button>
                </div>
              ) : (
                <MessageList
                  messages={[...history.messages, ...pending]}
                  readState={readState.data ?? []}
                  myId={myId}
                  isGroup={header.type === "Group"}
                  typing={typists.length > 0}
                  now={new Date(now)}
                  hasOlder={history.hasNextPage}
                  loadingOlder={history.isFetchingNextPage}
                  olderFailed={history.isFetchNextPageError}
                  onLoadOlder={() => void history.fetchNextPage()}
                  onIncomingVisible={onIncomingVisible}
                  onPinnedChange={(pinned) => {
                    atBottom.current = pinned
                  }}
                  onAction={onAction}
                />
              )}
              {blocked ? (
                <div className="flex shrink-0 flex-wrap items-center justify-center gap-x-4 gap-y-2 border-t bg-header p-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
                  <p className="flex min-w-0 items-center gap-2 text-sm text-muted-foreground">
                    <Ban aria-hidden className="size-4 shrink-0" />
                    {t("chatMenu.blockedBar")}
                  </p>
                  <Button variant="outline" onClick={() => setConfirm("unblock")}>
                    {t("chatMenu.unblock")}
                  </Button>
                </div>
              ) : (
                <Composer
                  mode={activeMode}
                  myId={myId}
                  attachment={attachment}
                  onSend={send}
                  onTyping={typingSignal.typed}
                  onCancelMode={() => setMode(null)}
                  onEditLast={editLast}
                  onAttach={attach}
                  onRemoveAttachment={() => setAttachment(null)}
                  onVoice={sendVoice}
                />
              )}
            </>
          )}
        </div>
      </div>

      {header && (
        <ChatInfoPanel
          open={infoOpen}
          onOpenChange={setInfoOpen}
          isGroup={isGroup}
          details={details.data}
          loadError={details.isError}
          onRetry={() => void details.refetch()}
          otherUser={header.type === "Direct" ? header.otherUser : null}
          myId={myId}
          now={now}
          onLeave={() => setLeaveOpen(true)}
        />
      )}

      <ChatConfirmDialog
        kind={confirm}
        name={header?.title ?? ""}
        onConfirm={(kind) => runSetting(kind)}
        onClose={() => setConfirm(null)}
      />

      <AlertDialog
        open={deleting !== null}
        onOpenChange={(open) => {
          if (!open) setDeleting(null)
        }}
      >
        <AlertDialogContent>
          <span className="flex size-12 items-center justify-center rounded-lg bg-destructive/10 text-destructive">
            <Trash2 className="size-6" />
          </span>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("chat.deleteDialog.title")}</AlertDialogTitle>
            <AlertDialogDescription>{t("chat.deleteDialog.body")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("chat.deleteDialog.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              className={buttonVariants({ variant: "destructive" })}
              onClick={() => {
                if (deleting) deleteMessage.mutate(deleting)
              }}
            >
              {t("chat.deleteDialog.confirm")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {isGroup && (
        <LeaveGroupDialog
          open={leaveOpen}
          onOpenChange={setLeaveOpen}
          conversationId={id}
          title={header?.title ?? ""}
          mustTransfer={mustTransfer}
        />
      )}
    </div>
  )
}
