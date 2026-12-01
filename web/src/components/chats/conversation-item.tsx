"use client"

import Link from "next/link"
import { Ban, BellOff, Image as ImageIcon, Mic, Paperclip, type LucideIcon } from "lucide-react"
import { useLocale, useTranslations } from "next-intl"
import { TypingText } from "@/components/chats/typing-text"
import { UserAvatar } from "@/components/user-avatar"
import { Badge } from "@/components/ui/badge"
import { useTypists, type Typist } from "@/hooks/use-typing"
import { formatListTime } from "@/lib/format"
import { cn } from "@/lib/utils"
import { formatDuration, useVoiceDuration } from "@/lib/voice"
import type { ConversationListItem, MessageType } from "@/types/api"

const mediaGlyphs: Partial<Record<MessageType, LucideIcon>> = { Image: ImageIcon, File: Paperclip, Voice: Mic }

function Preview({ item, myId, typists }: { item: ConversationListItem; myId: string; typists: readonly Typist[] }) {
  const t = useTranslations()
  const last = item.lastMessage
  const voiceSeconds = useVoiceDuration(last?.type === "Voice" && !last.isDeleted ? last.messageId : null)

  if (typists.length > 0)
    return (
      <p className="min-w-0 flex-1 truncate text-sm text-brand-text">
        <TypingText typists={typists} isGroup={item.type === "Group"} />
      </p>
    )
  if (!last) return <p className="min-w-0 flex-1 truncate text-sm text-muted-foreground">{t("chats.preview.empty")}</p>

  const Glyph = last.isDeleted ? Ban : mediaGlyphs[last.type]
  const showPrefix = item.type === "Group" && last.type !== "System"
  const text = last.isDeleted
    ? t("chats.preview.deleted")
    : last.type === "Image"
      ? last.caption || t("chats.preview.photo")
      : last.type === "File"
        ? last.caption || last.fileName || t("chats.preview.file")
        : last.type === "Voice"
          ? voiceSeconds
            ? t("chats.preview.voiceWithDuration", { duration: formatDuration(voiceSeconds) })
            : t("chats.preview.voice")
          : last.text

  return (
    <p className="flex min-w-0 flex-1 items-center gap-1 text-sm text-muted-foreground">
      {showPrefix && (
        <span className="flex max-w-[45%] min-w-0 shrink-0 font-medium text-foreground/80">
          {t.rich("chats.senderPrefix", {
            name: last.senderId === myId ? t("chats.you") : last.senderName,
            sender: (chunks) => <bdi className="min-w-0 truncate">{chunks}</bdi>,
          })}
        </span>
      )}
      {Glyph && <Glyph aria-hidden className="size-4 shrink-0" />}
      <span dir="auto" className={cn("truncate", last.isDeleted && "italic")}>
        {text}
      </span>
    </p>
  )
}

export function ConversationItem({
  item,
  active,
  now,
  myId,
}: {
  item: ConversationListItem
  active: boolean
  now: Date
  myId: string
}) {
  const t = useTranslations()
  const locale = useLocale()
  const typists = useTypists(item.id)
  const title = item.title ?? ""
  const unread = item.unreadCount
  const highlight = unread > 0 && !item.isMuted

  return (
    <Link
      href={`/chats/${item.id}`}
      aria-current={active ? "page" : undefined}
      className="group relative flex items-center gap-3.5 rounded-2xl p-3 transition-colors duration-150 hover:bg-accent aria-[current=page]:bg-surface-active"
    >
      <UserAvatar
        id={item.otherUser?.id ?? item.id}
        name={title}
        src={item.imageUrl}
        onlineLabel={item.otherUser?.isOnline ? t("chats.online") : undefined}
        dotClassName="ring-sidebar group-hover:ring-accent group-aria-[current=page]:ring-surface-active"
      />
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-2">
          <span dir="auto" className="min-w-0 truncate text-[15px] font-semibold">
            {title}
          </span>
          {item.lastMessageAtUtc && (
            <time
              dateTime={item.lastMessageAtUtc}
              className={cn(
                "ms-auto shrink-0 text-xs",
                highlight ? "font-semibold text-brand-text" : "text-muted-foreground",
              )}
            >
              {formatListTime(item.lastMessageAtUtc, now, locale)}
            </time>
          )}
        </div>
        <div className="mt-0.5 flex min-h-[22px] items-center gap-2">
          <Preview item={item} myId={myId} typists={typists} />
          {item.isMuted && (
            <BellOff role="img" aria-label={t("chats.muted")} className="size-4 shrink-0 text-muted-foreground" />
          )}
          {unread > 0 && (
            <>
              <Badge aria-hidden dir="ltr" variant={item.isMuted ? "muted" : "default"}>
                {unread > 99 ? "99+" : unread}
              </Badge>
              <span className="sr-only">{t("chats.unread", { count: unread })}</span>
            </>
          )}
        </div>
      </div>
    </Link>
  )
}
