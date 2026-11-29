"use client"

import { useCallback, useEffect, useRef } from "react"
import { useQueryClient } from "@tanstack/react-query"
import { ArrowLeft, EllipsisVertical } from "lucide-react"
import { useParams } from "next/navigation"
import { useLocale, useTranslations } from "next-intl"
import { useBackToList } from "@/components/chats/chats-section"
import { Composer } from "@/components/chats/composer"
import { ConnectingBar } from "@/components/connecting-bar"
import { MessageList, MessagesSkeleton, type DisplayMessage } from "@/components/chats/message-list"
import { TypingText } from "@/components/chats/typing-text"
import { UserAvatar } from "@/components/user-avatar"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { clearUnread, useConversationDetails, useConversations } from "@/hooks/use-conversations"
import { useOpenChat } from "@/hooks/use-live-updates"
import { useMe } from "@/hooks/use-me"
import { markPointer, useMessages, useReadState, useSendMessage } from "@/hooks/use-messages"
import { useNow } from "@/hooks/use-now"
import { useTypingSignal, useTypists, type Typist } from "@/hooks/use-typing"
import { ApiError } from "@/lib/api"
import { sendErrorKey } from "@/lib/chat-errors"
import { daysBetween, formatDate, formatTime } from "@/lib/format"
import type { ConversationType, UserSummary } from "@/types/api"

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
  const locale = useLocale()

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

  const other = header.otherUser
  if (other?.isOnline) {
    return (
      <p className="flex items-center gap-1.5 text-[13px] text-muted-foreground">
        <span aria-hidden className="size-2 shrink-0 rounded-full bg-online" />
        {t("chat.online")}
      </p>
    )
  }
  if (other?.lastSeenUtc && now > 0) {
    const seen = new Date(other.lastSeenUtc)
    const days = daysBetween(seen, new Date(now))
    const label =
      days <= 0
        ? t("chat.lastSeenToday", { time: formatTime(seen, locale) })
        : days === 1
          ? t("chat.lastSeenYesterday", { time: formatTime(seen, locale) })
          : t("chat.lastSeenDate", { date: formatDate(seen, locale) })
    return <p className="truncate text-[13px] text-muted-foreground">{label}</p>
  }
  return null
}

export function ChatView() {
  const t = useTranslations()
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
  const deliveredSent = useRef(false)
  const readSentFor = useRef<string | null>(null)
  const atBottom = useRef(true)

  const seeing = useCallback(() => atBottom.current && document.visibilityState === "visible", [])
  useOpenChat(id, seeing)

  const item = items.find((entry) => entry.id === id)
  const source = item ?? details.data
  const header: Header | null = source
    ? { type: source.type, title: source.title ?? "", imageUrl: source.imageUrl, otherUser: source.otherUser }
    : null
  const missing =
    !item && details.error instanceof ApiError && (details.error.status === 404 || details.error.status === 403)
  const failed = !item && details.isError && !missing
  const myId = me?.id ?? ""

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
          type: "Text",
          content: entry.content,
          attachment: null,
          replyTo: null,
          isEdited: false,
          isDeleted: false,
          createdAtUtc: entry.createdAtUtc,
          editedAtUtc: null,
          local: {
            state: entry.status === "error" ? "failed" : "sending",
            error: entry.status === "error" ? t(`chat.sendErrors.${sendErrorKey(entry.error)}`) : null,
            onRetry: () => outbox.retry(entry),
          },
        }))
    : []

  function send(content: string) {
    typingSignal.sent()
    if (me) outbox.send(content)
  }

  return (
    <div className="flex h-full flex-col">
      <header className="flex min-h-16 shrink-0 items-center gap-3 border-b bg-header px-3 md:min-h-[72px] md:px-5">
        <Button variant="ghost" size="icon" aria-label={t("chats.back")} onClick={backToList} className="md:hidden">
          <ArrowLeft className="rtl:-scale-x-100" />
        </Button>
        {header ? (
          <>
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
          </>
        ) : (
          !missing &&
          !failed && (
            <>
              <Skeleton className="size-[42px] shrink-0 rounded-full" />
              <Skeleton className="h-4 w-32" />
            </>
          )
        )}
        <Button variant="ghost" size="icon" aria-label={t("chat.menu")} className="ms-auto">
          <EllipsisVertical />
        </Button>
      </header>
      <ConnectingBar className="md:hidden" />

      <div className="flex min-h-0 flex-1 flex-col bg-panel bg-chat">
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
              />
            )}
            <Composer onSend={send} onTyping={typingSignal.typed} />
          </>
        )}
      </div>
    </div>
  )
}
