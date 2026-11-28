"use client"

import { ArrowLeft } from "lucide-react"
import { useParams } from "next/navigation"
import { useTranslations } from "next-intl"
import { useBackToList } from "@/components/chats/chats-section"
import { UserAvatar } from "@/components/user-avatar"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { useConversations } from "@/hooks/use-conversations"

export function ChatPlaceholder() {
  const t = useTranslations("chats")
  const { id } = useParams<{ id: string }>()
  const backToList = useBackToList()
  const data = useConversations()
  const conversation = data?.page.items.find((item) => item.id === id)
  const title = conversation?.title ?? ""

  return (
    <div className="flex h-full flex-col">
      <header className="flex min-h-16 shrink-0 items-center gap-3 border-b bg-header px-3 md:min-h-[72px] md:px-5">
        <Button variant="ghost" size="icon" aria-label={t("back")} onClick={backToList} className="md:hidden">
          <ArrowLeft className="rtl:-scale-x-100" />
        </Button>
        {!data ? (
          <>
            <Skeleton className="size-[42px] shrink-0 rounded-full" />
            <Skeleton className="h-4 w-32" />
          </>
        ) : (
          conversation && (
            <>
              <UserAvatar
                size="sm"
                id={conversation.otherUser?.id ?? conversation.id}
                name={title}
                src={conversation.imageUrl}
              />
              <h1 dir="auto" className="min-w-0 truncate text-base font-semibold">
                {title}
              </h1>
            </>
          )
        )}
      </header>
      <div className="flex min-h-0 flex-1 items-center justify-center bg-panel bg-chat p-6">
        {data && !conversation && <p className="text-sm text-muted-foreground">{t("notFound")}</p>}
      </div>
    </div>
  )
}
