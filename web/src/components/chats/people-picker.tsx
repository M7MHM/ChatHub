"use client"

import { useState, type ReactNode } from "react"
import { Check, CloudOff, LoaderCircle, Search, SearchX, Users, X } from "lucide-react"
import { useTranslations } from "next-intl"
import { UserAvatar } from "@/components/user-avatar"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { SEARCH_MIN_LENGTH, useUserSearch } from "@/hooks/use-groups"
import { useMe } from "@/hooks/use-me"
import { cn } from "@/lib/utils"
import type { UserSummary } from "@/types/api"

function ResultsSkeleton() {
  return (
    <div aria-hidden className="flex flex-col gap-0.5">
      {Array.from({ length: 4 }, (_, i) => (
        <div key={i} className="flex items-center gap-3.5 p-3">
          <Skeleton className="size-[42px] shrink-0 rounded-full" />
          <div className="flex flex-1 flex-col gap-2">
            <Skeleton className="h-3.5 w-2/5" />
            <Skeleton className="h-3 w-1/4" />
          </div>
        </div>
      ))}
    </div>
  )
}

function Notice({ icon, children, action }: { icon: ReactNode; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 px-6 py-10 text-center">
      <span className="flex size-12 items-center justify-center rounded-lg bg-brand-soft text-brand-text">{icon}</span>
      <div className="flex flex-col gap-1 text-sm text-muted-foreground">{children}</div>
      {action}
    </div>
  )
}

export function UserRowText({ user }: { user: UserSummary }) {
  return (
    <span className="flex min-w-0 flex-1 flex-col">
      <span dir="auto" className="w-fit max-w-full truncate text-[15px] font-semibold">
        {user.displayName}
      </span>
      {user.username && (
        <span className="w-fit max-w-full truncate text-[13px] text-muted-foreground">
          <bdi dir="ltr">@{user.username}</bdi>
        </span>
      )}
    </span>
  )
}

export function SelectedChips({ users, onRemove }: { users: UserSummary[]; onRemove: (user: UserSummary) => void }) {
  const t = useTranslations("newGroup")
  if (users.length === 0) return null

  return (
    <ul className="flex max-h-28 flex-wrap gap-1.5 overflow-y-auto px-4 pb-3 scrollbar-thin">
      {users.map((user) => (
        <li key={user.id} className="flex min-w-0 animate-pop items-center gap-1.5 rounded-full bg-brand-soft py-1 ps-1 pe-1 text-[13px] text-brand-text motion-reduce:animate-none">
          <UserAvatar id={user.id} name={user.displayName} src={user.avatarUrl} className="size-6 [&_[data-slot=avatar-fallback]]:text-[10px]" />
          <bdi className="max-w-36 truncate font-medium">{user.displayName}</bdi>
          <button
            type="button"
            onClick={() => onRemove(user)}
            aria-label={t("remove", { name: user.displayName })}
            className="flex size-6 shrink-0 items-center justify-center rounded-full transition-colors duration-150 hover:bg-primary/20"
          >
            <X aria-hidden className="size-3.5" />
          </button>
        </li>
      ))}
    </ul>
  )
}

export function PeoplePicker({
  onPick,
  multi = false,
  selectedIds,
  disabledIds,
  busyId = null,
  disabled = false,
  top,
}: {
  onPick: (user: UserSummary) => void
  multi?: boolean
  selectedIds?: ReadonlySet<string>
  disabledIds?: ReadonlySet<string>
  busyId?: string | null
  disabled?: boolean
  top?: ReactNode
}) {
  const t = useTranslations()
  const [input, setInput] = useState("")
  const search = useUserSearch(input)
  const { data: me } = useMe()
  const typed = input.trim()
  const results = search.enabled && typed.length >= SEARCH_MIN_LENGTH ? search.data : undefined

  let body: ReactNode
  if (typed.length === 0) {
    body = (
      <Notice icon={<Users className="size-6" />}>
        <p>{t("newChat.hint")}</p>
        {me?.isGuest && <p>{t("newChat.guestHint")}</p>}
      </Notice>
    )
  } else if (typed.length < SEARCH_MIN_LENGTH) {
    body = (
      <Notice icon={<Search className="size-6" />}>
        <p>{t("newChat.minLength", { min: SEARCH_MIN_LENGTH })}</p>
      </Notice>
    )
  } else if (results === undefined && search.isError) {
    body = (
      <Notice
        icon={<CloudOff className="size-6" />}
        action={
          <Button variant="outline" onClick={() => void search.refetch()}>
            {t("common.retry")}
          </Button>
        }
      >
        <p role="alert">{t("newChat.searchError")}</p>
      </Notice>
    )
  } else if (results === undefined) {
    body = <ResultsSkeleton />
  } else if (results.length === 0) {
    body = search.settling || search.isFetching ? (
      <ResultsSkeleton />
    ) : (
      <Notice icon={<SearchX className="size-6" />}>
        <p>{t.rich("newChat.noResults", { query: typed, term: (chunks) => <bdi>{chunks}</bdi> })}</p>
        {me?.isGuest && <p>{t("newChat.guestHint")}</p>}
      </Notice>
    )
  } else {
    body = (
      <ul aria-busy={search.isFetching || search.settling} className="flex flex-col gap-0.5">
        {results.map((user) => {
          const inGroup = disabledIds?.has(user.id) ?? false
          const selected = selectedIds?.has(user.id) ?? false
          const busy = busyId === user.id
          return (
            <li key={user.id}>
              <button
                type="button"
                disabled={disabled || inGroup}
                aria-pressed={multi ? selected : undefined}
                onClick={() => onPick(user)}
                className="flex w-full min-w-0 items-center gap-3.5 rounded-2xl p-3 text-start transition-colors duration-150 hover:bg-accent disabled:pointer-events-none disabled:opacity-60"
              >
                <UserAvatar
                  size="sm"
                  id={user.id}
                  name={user.displayName}
                  src={user.avatarUrl}
                  onlineLabel={user.isOnline ? t("chats.online") : undefined}
                  dotClassName="ring-header"
                />
                <UserRowText user={user} />
                {busy ? (
                  <LoaderCircle aria-hidden className="size-5 shrink-0 animate-spin text-muted-foreground motion-reduce:animate-none" />
                ) : inGroup ? (
                  <span className="shrink-0 text-[13px] text-muted-foreground">{t("chatInfo.addDialog.alreadyIn")}</span>
                ) : (
                  multi && (
                    <span
                      aria-hidden
                      className={cn(
                        "flex size-6 shrink-0 items-center justify-center rounded-full border-2 transition-colors duration-150",
                        selected ? "border-primary bg-primary text-primary-foreground" : "border-muted-foreground/40",
                      )}
                    >
                      {selected && <Check className="size-3.5" strokeWidth={3} />}
                    </span>
                  )
                )}
              </button>
            </li>
          )
        })}
      </ul>
    )
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="relative mx-4 mb-3 shrink-0">
        <Search
          aria-hidden
          className="pointer-events-none absolute start-3.5 top-1/2 size-[18px] -translate-y-1/2 text-muted-foreground"
        />
        <Input
          type="search"
          autoFocus
          autoComplete="off"
          value={input}
          onChange={(event) => setInput(event.target.value)}
          placeholder={t("newChat.searchPlaceholder")}
          aria-label={t("newChat.searchLabel")}
          className="h-11 rounded-xl border-transparent bg-field ps-10 pe-3.5 text-base focus-visible:border-primary focus-visible:ring-0 md:text-[15px] dark:bg-field"
        />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-3 scrollbar-thin">
        {top}
        {body}
      </div>
    </div>
  )
}
