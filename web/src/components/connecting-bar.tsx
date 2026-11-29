"use client"

import { useEffect, useState } from "react"
import { LoaderCircle } from "lucide-react"
import { useTranslations } from "next-intl"
import { useRealtimeState } from "@/hooks/use-realtime"
import { cn } from "@/lib/utils"

const SHOW_AFTER_MS = 2_000

function DelayedBar({ className }: { className?: string }) {
  const t = useTranslations("realtime")
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    const timer = setTimeout(() => setVisible(true), SHOW_AFTER_MS)
    return () => clearTimeout(timer)
  }, [])

  if (!visible) return null

  return (
    <div
      role="status"
      className={cn(
        "flex shrink-0 items-center justify-center gap-2 bg-brand-soft px-4 py-1 text-xs font-medium text-brand-text",
        className,
      )}
    >
      <LoaderCircle aria-hidden className="size-3.5 shrink-0 animate-spin" />
      <span className="truncate">{t("connecting")}</span>
    </div>
  )
}

export function ConnectingBar({ className }: { className?: string }) {
  const state = useRealtimeState()
  return state === "connecting" || state === "reconnecting" ? <DelayedBar className={className} /> : null
}
