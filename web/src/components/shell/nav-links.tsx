"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { MessageCircle, Settings, UserRound } from "lucide-react"
import { useTranslations } from "next-intl"
import { Badge } from "@/components/ui/badge"
import { useConversations } from "@/hooks/use-conversations"
import { totalUnread } from "@/lib/conversations"

const items = [
  { href: "/chats", key: "chats", icon: MessageCircle },
  { href: "/profile", key: "profile", icon: UserRound },
  { href: "/settings", key: "settings", icon: Settings },
] as const

export function NavLinks() {
  const t = useTranslations()
  const pathname = usePathname()
  const { items: conversations } = useConversations()
  const unread = totalUnread(conversations)

  return items.map(({ href, key, icon: Icon }) => {
    const active = pathname === href || pathname.startsWith(`${href}/`)
    const count = key === "chats" ? unread : 0

    return (
      <Link
        key={href}
        href={href}
        aria-current={active ? "page" : undefined}
        className="group flex w-[68px] flex-col items-center gap-1 py-1.5 text-muted-foreground transition-colors duration-150 hover:text-foreground aria-[current=page]:text-brand-text max-md:flex-1"
      >
        <span className="relative flex h-[34px] w-[52px] items-center justify-center rounded-full transition-colors duration-150 group-hover:bg-accent group-aria-[current=page]:bg-brand-soft">
          <Icon className="size-5" />
          {count > 0 && (
            <Badge
              aria-hidden
              dir="ltr"
              className="absolute -end-1.5 -top-1 h-[18px] min-w-[18px] px-1 text-[11px] ring-2 ring-header md:ring-sidebar"
            >
              {count > 99 ? "99+" : count}
            </Badge>
          )}
        </span>
        <span className="text-[11px] font-medium">{t(`nav.${key}`)}</span>
        {count > 0 && <span className="sr-only">{t("chats.unread", { count })}</span>}
      </Link>
    )
  })
}
