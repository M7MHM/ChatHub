"use client"

import { useState } from "react"
import { MessageSquarePlus, Search, SearchX } from "lucide-react"
import { useLocale, useTranslations } from "next-intl"
import { BrandMark } from "@/components/brand-mark"
import { ConversationItem } from "@/components/chats/conversation-item"
import { LanguageToggle } from "@/components/language-toggle"
import { ThemeToggle } from "@/components/theme-toggle"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Skeleton } from "@/components/ui/skeleton"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { useConversations } from "@/hooks/use-conversations"
import { currentUserId } from "@/mocks/conversations"

const filters = ["all", "unread", "groups"] as const
type Filter = (typeof filters)[number]

function ListSkeleton() {
  return (
    <div aria-hidden className="flex flex-col gap-0.5 px-2 pt-1">
      {Array.from({ length: 6 }, (_, i) => (
        <div key={i} className="flex items-center gap-3.5 p-3">
          <Skeleton className="size-[50px] shrink-0 rounded-full" />
          <div className="flex flex-1 flex-col gap-2">
            <Skeleton className="h-3.5 w-2/5" />
            <Skeleton className="h-3 w-4/5" />
          </div>
        </div>
      ))}
    </div>
  )
}

export function ConversationList({ activeId }: { activeId: string | null }) {
  const t = useTranslations()
  const locale = useLocale()
  const [query, setQuery] = useState("")
  const [filter, setFilter] = useState<Filter>("all")
  const data = useConversations()

  const needle = query.trim().toLocaleLowerCase(locale)
  const typingIds = new Set(data?.typing.map((event) => event.conversationId))
  const visible = (data?.page.items ?? []).filter(
    (item) =>
      (filter === "all" || (filter === "unread" ? item.unreadCount > 0 : item.type === "Group")) &&
      (needle === "" || (item.title ?? "").toLocaleLowerCase(locale).includes(needle)),
  )

  return (
    <section aria-label={t("nav.chats")} className="relative flex h-full min-h-0 flex-col bg-sidebar md:border-e">
      <header className="flex items-center gap-2.5 px-4 pt-4 pb-3">
        <BrandMark />
        <span className="min-w-0 flex-1 truncate text-xl font-bold tracking-[-0.02em] rtl:tracking-normal">
          {t("common.appName")}
        </span>
        <div className="flex shrink-0 items-center">
          <LanguageToggle
            className="h-10 px-2.5 text-muted-foreground hover:text-foreground md:max-lg:w-10 md:max-lg:px-0"
            labelClassName="md:max-lg:sr-only"
          />
          <ThemeToggle />
          <Button variant="ghost" size="icon" aria-label={t("chats.newChat")} className="max-md:hidden">
            <MessageSquarePlus />
          </Button>
        </div>
      </header>

      <div className="relative mx-4 mb-3">
        <Search
          aria-hidden
          className="pointer-events-none absolute start-3.5 top-1/2 size-[18px] -translate-y-1/2 text-muted-foreground"
        />
        {/* Chrome on iOS autofill adds a __gcruniqueid attribute to this input before React hydrates. */}
        <Input
          suppressHydrationWarning
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t("chats.search")}
          aria-label={t("chats.search")}
          className="h-11 rounded-xl border-transparent bg-field ps-10 pe-3.5 text-base focus-visible:border-primary focus-visible:ring-0 md:text-[15px] dark:bg-field"
        />
      </div>

      <ToggleGroup
        type="single"
        variant="chip"
        value={filter}
        onValueChange={(value) => value && setFilter(value as Filter)}
        aria-label={t("chats.filters.label")}
        className="px-4 pb-2"
      >
        {filters.map((value) => (
          <ToggleGroupItem key={value} value={value}>
            {t(`chats.filters.${value}`)}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>

      <ScrollArea className="min-h-0 flex-1">
        {!data ? (
          <ListSkeleton />
        ) : visible.length > 0 ? (
          <ul className="flex flex-col gap-0.5 px-2 pt-1 pb-24 md:pb-2">
            {visible.map((item) => (
              <li key={item.id}>
                <ConversationItem
                  item={item}
                  active={item.id === activeId}
                  now={data.fetchedAt}
                  myId={currentUserId}
                  typing={typingIds.has(item.id)}
                />
              </li>
            ))}
          </ul>
        ) : (
          <div className="flex flex-col items-center gap-3 px-6 py-12 text-center">
            <span className="flex size-12 items-center justify-center rounded-lg bg-brand-soft text-brand-text">
              <SearchX className="size-6" />
            </span>
            <p className="text-sm text-muted-foreground">
              {needle
                ? t.rich("chats.noResults", { query: query.trim(), term: (chunks) => <bdi>{chunks}</bdi> })
                : t("chats.emptyFilter")}
            </p>
          </div>
        )}
      </ScrollArea>

      <Button
        size="round"
        aria-label={t("chats.newChat")}
        className="absolute end-4 bottom-4 size-14 shadow-pop md:hidden"
      >
        <MessageSquarePlus />
      </Button>
    </section>
  )
}
