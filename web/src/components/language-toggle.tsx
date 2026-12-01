"use client"

import { useTransition } from "react"
import { Globe } from "lucide-react"
import { useLocale, useTranslations } from "next-intl"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { localeCookie, type Locale } from "@/i18n/config"

export function useSwitchLanguage() {
  const locale = useLocale()
  const router = useRouter()
  const [isPending, startTransition] = useTransition()

  function switchTo(target: Locale) {
    if (target === locale) return
    document.cookie = `${localeCookie}=${target}; path=/; max-age=31536000; samesite=lax`
    startTransition(() => router.refresh())
  }

  return { locale, isPending, switchTo }
}

export function LanguageToggle({ className, labelClassName }: { className?: string; labelClassName?: string }) {
  const t = useTranslations("language")
  const { locale, isPending, switchTo } = useSwitchLanguage()
  const target = locale === "ar" ? "en" : "ar"

  return (
    <Button variant="ghost" lang={target} disabled={isPending} onClick={() => switchTo(target)} className={className}>
      <Globe />
      <span className={labelClassName}>{t("switch")}</span>
    </Button>
  )
}
