"use client"

import { useEffect } from "react"
import { useLocale, useTranslations } from "next-intl"
import { toast } from "sonner"
import { Toaster } from "@/components/ui/sonner"
import { getDirection, isLocale } from "@/i18n/config"
import { takeNotice } from "@/lib/notice"

export function AuthNotice() {
  const t = useTranslations()
  const locale = useLocale()

  useEffect(() => {
    const timer = setTimeout(() => {
      const notice = takeNotice()
      if (notice) toast(t(`notices.${notice}`))
    }, 0)
    return () => clearTimeout(timer)
  }, [t])

  return (
    <Toaster
      dir={getDirection(isLocale(locale) ? locale : "en")}
      offset={{ bottom: "calc(env(safe-area-inset-bottom) + 24px)" }}
      mobileOffset={{ bottom: "calc(env(safe-area-inset-bottom) + 24px)", left: 0, right: 0 }}
      containerAriaLabel={t("common.notifications")}
    />
  )
}
