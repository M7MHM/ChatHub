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
import { useConversation, type ConversationView } from "@/hooks/use-conversations"
import { daysBetween, formatDate, formatTime } from "@/lib/format"
import { createLocalId } from "@/lib/local-id"
import { currentUser } from "@/mocks/messages"
import type { MessageResponse } from "@/types/api"

function StatusLine({ view }: { view: ConversationView }) {
  const t = useTranslations()
  const locale = useLocale()
  const { item, thread, typing, now } = view
  if (!item) return null

  if (typing) return <p className="truncate text-[13px] text-brand-text">{t("chats.typing")}</p>

  if (item.type === "Group") {
    const count = thread?.details.members.length
    return count ? <p className="truncate text-[13px] text-muted-foreground">{t("chat.members", { count })}</p> : null
  }

  const other = item.otherUser
  if (other?.isOnline) {
    return (
      <p className="flex items-center gap-1.5 text-[13px] text-muted-foreground">
        <span aria-hidden className="size-2 shrink-0 rounded-full bg-online" />
        {t("chat.online")}
      </p>
    )
  }
  if (other?.lastSeenUtc) {
    const seen = new Date(other.lastSeenUtc)
    const days = daysBetween(seen, now)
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
  const view = useConversation(id)
  const backToList = useBackToList()
  const [sent, setSent] = useState<MessageResponse[]>([])
  const item = view?.item
  const title = item?.title ?? ""
  const messages = view?.thread ? [...view.thread.page.items].reverse().concat(sent) : sent

  function send(content: string) {
    setSent((current) => [
      ...current,
      {
        id: createLocalId(),
        conversationId: id,
        sender: currentUser,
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
        {!view ? (
          <>
            <Skeleton className="size-[42px] shrink-0 rounded-full" />
            <Skeleton className="h-4 w-32" />
          </>
        ) : (
          item && (
            <>
              <UserAvatar size="sm" id={item.otherUser?.id ?? item.id} name={title} src={item.imageUrl} />
              <div className="min-w-0 flex-1">
                <h1 dir="auto" className="w-fit max-w-full truncate text-base font-semibold">
                  {title}
                </h1>
                <StatusLine view={view} />
              </div>
            </>
          )
        )}
        <Button variant="ghost" size="icon" aria-label={t("chat.menu")} className="ms-auto">
          <EllipsisVertical />
        </Button>
      </header>

      <div className="flex min-h-0 flex-1 flex-col bg-panel bg-chat">
        {view && !item && (
          <p className="m-auto p-6 text-sm text-muted-foreground">{t("chats.notFound")}</p>
        )}
        {view && item && (
          <>
            <MessageList
              messages={messages}
              readState={view.thread?.readState ?? []}
              myId={currentUser.id}
              isGroup={item.type === "Group"}
              typing={view.typing}
              now={view.now}
            />
            <Composer onSend={send} />
          </>
        )}
      </div>
    </div>
  )
}
