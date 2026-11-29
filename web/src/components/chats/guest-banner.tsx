"use client"

import { Clock } from "lucide-react"
import { useTranslations } from "next-intl"
import { useMe } from "@/hooks/use-me"
import { useNow } from "@/hooks/use-now"

export function GuestBanner() {
  const t = useTranslations("chats.guestBanner")
  const { data: me } = useMe()
  const now = useNow()

  if (!me?.isGuest || !me.guestExpiresAtUtc || now === 0) return null

  const minutesLeft = Math.ceil((Date.parse(me.guestExpiresAtUtc) - now) / 60_000)
  const text =
    minutesLeft <= 0
      ? t("ended")
      : minutesLeft >= 60
        ? t("hours", { hours: Math.floor(minutesLeft / 60) })
        : t("minutes", { minutes: minutesLeft })

  return (
    <div className="flex shrink-0 items-center gap-2 bg-brand-soft px-4 py-2 text-[13px] font-medium text-brand-text">
      <Clock aria-hidden className="size-4 shrink-0" />
      <span className="min-w-0 truncate">{text}</span>
    </div>
  )
}
