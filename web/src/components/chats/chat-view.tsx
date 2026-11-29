"use client"

import { useState } from "react"
import { ArrowLeft, EllipsisVertical } from "lucide-react"
import { useParams } from "next/navigation"
import { useLocale, useTranslations } from "next-intl"
import { useBackToList } from "@/components/chats/chats-section"
import { Composer } from "@/components/chats/composer"
import { MessageList } from "@/components/chats/message-list"
import { UserAvatar } from "@/components/user-avatar"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { useConversationDetails, useConversations } from "@/hooks/use-conversations"
import { useMe } from "@/hooks/use-me"
import { useNow } from "@/hooks/use-now"
import { ApiError } from "@/lib/api"
import { daysBetween, formatDate, formatTime } from "@/lib/format"
import { createLocalId } from "@/lib/local-id"
import type { ConversationType, MessageResponse, UserSummary } from "@/types/api"

interface Header {
  type: ConversationType
  title: string
  imageUrl: string | null
  otherUser: UserSummary | null
}

function StatusLine({ header, memberCount, now }: { header: Header; memberCount: number | null; now: number }) {
  const t = useTranslations()
  const locale = useLocale()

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
  const { items } = useConversations()
  const details = useConversationDetails(id)
  const { data: me } = useMe()
  const now = useNow()
  const [sent, setSent] = useState<MessageResponse[]>([])

  const item = items.find((entry) => entry.id === id)
  const source = item ?? details.data
  const header: Header | null = source
    ? { type: source.type, title: source.title ?? "", imageUrl: source.imageUrl, otherUser: source.otherUser }
    : null
  const missing =
    !item && details.error instanceof ApiError && (details.error.status === 404 || details.error.status === 403)
  const failed = !item && details.isError && !missing

  function send(content: string) {
    if (!me) return
    setSent((current) => [
      ...current,
      {
        id: createLocalId(),
        conversationId: id,
        sender: {
          id: me.id,
          username: me.username,
          displayName: me.displayName,
          avatarUrl: me.avatarUrl,
          isOnline: true,
          lastSeenUtc: null,
        },
        type: "Text",
        content,
        attachment: null,
        replyTo: null,
        isEdited: false,
        isDeleted: false,
        createdAtUtc: new Date().toISOString(),
        editedAtUtc: null,
      },
    ])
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
              <StatusLine header={header} memberCount={details.data?.members.length ?? null} now={now} />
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
            <MessageList
              messages={sent}
              readState={[]}
              myId={me?.id ?? ""}
              isGroup={header.type === "Group"}
              typing={false}
              now={new Date(now)}
            />
            <Composer onSend={send} />
          </>
        )}
      </div>
    </div>
  )
}
