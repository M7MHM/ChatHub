"use client"

import type { ReactNode } from "react"
import { usePathname } from "next/navigation"
import { useLocale, useTranslations } from "next-intl"
import { QueryProvider } from "@/components/query-provider"
import { RealtimeProvider } from "@/components/realtime-provider"
import { EmailBanner } from "@/components/shell/email-banner"
import { NavLinks } from "@/components/shell/nav-links"
import { Toaster } from "@/components/ui/sonner"
import { useSessionGuard } from "@/hooks/use-session-guard"
import { getDirection } from "@/i18n/config"
import { cn } from "@/lib/utils"

export function AppShell({ children }: { children: ReactNode }) {
  const t = useTranslations("nav")
  const tCommon = useTranslations("common")
  const locale = useLocale()
  const inChat = usePathname().startsWith("/chats/")
  useSessionGuard()

  return (
    <QueryProvider>
      <RealtimeProvider>
        <div className="flex h-dvh flex-col bg-background md:flex-row">
          <nav
            aria-label={t("label")}
            className={cn(
              "order-last flex shrink-0 justify-around border-t bg-header pt-1 pb-[env(safe-area-inset-bottom)]",
              "md:order-first md:w-[72px] md:flex-col md:items-center md:justify-start md:gap-1 md:border-t-0 md:border-e md:bg-sidebar md:pt-4 md:pb-0 lg:w-[84px]",
              inChat && "max-md:hidden",
            )}
          >
            <NavLinks />
          </nav>
          <div className="flex min-h-0 min-w-0 flex-1 flex-col">
            <EmailBanner />
            <div className="min-h-0 flex-1">{children}</div>
          </div>
        </div>
        <Toaster dir={getDirection(locale)} containerAriaLabel={tCommon("notifications")} />
      </RealtimeProvider>
    </QueryProvider>
  )
}
