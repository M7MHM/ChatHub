"use client"

import { useSyncExternalStore } from "react"
import { Check, EyeOff, Languages, Mail, Moon, Sparkles, Sun, Type } from "lucide-react"
import { useTranslations } from "next-intl"
import { useTheme } from "next-themes"
import { toast } from "sonner"
import { useSwitchLanguage } from "@/components/language-toggle"
import { Segmented, SettingsRow, SettingsSection, SwitchRow } from "@/components/settings/settings-ui"
import { useEmailDigestSetting, usePrivacySetting } from "@/hooks/use-account"
import { useMe } from "@/hooks/use-me"
import { retryableKey } from "@/lib/account-errors"
import {
  getPreferences,
  getServerPreferences,
  messageSizes,
  setMessageSize,
  setPattern,
  subscribePreferences,
  type MessageSize,
} from "@/lib/preferences"
import { cn } from "@/lib/utils"

const noop = () => () => {}

function useMounted() {
  return useSyncExternalStore(
    noop,
    () => true,
    () => false,
  )
}

const themes = [
  { value: "dark", icon: Moon },
  { value: "light", icon: Sun },
] as const

export function AppearanceSection() {
  const t = useTranslations("settings.appearance")
  const mounted = useMounted()
  const { theme, setTheme } = useTheme()
  const preferences = useSyncExternalStore(subscribePreferences, getPreferences, getServerPreferences)

  return (
    <SettingsSection title={t("title")}>
      <div className="flex flex-col gap-3 px-5 py-4">
        <p id="theme-label" className="text-[15px] font-medium">
          {t("theme")}
        </p>
        <div role="radiogroup" aria-labelledby="theme-label" className="grid grid-cols-2 gap-3">
          {themes.map(({ value, icon: Icon }) => {
            const active = mounted && theme === value
            return (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setTheme(value)}
                className={cn(
                  "relative flex min-h-24 flex-col items-center justify-center gap-2 rounded-2xl border-2 bg-field p-4 transition-colors duration-150 hover:bg-accent",
                  active ? "border-primary text-brand-text" : "border-transparent text-muted-foreground",
                )}
              >
                <Icon aria-hidden className="size-6" />
                <span className="text-sm font-semibold">{t(value)}</span>
                {active && (
                  <span className="absolute end-2.5 top-2.5 flex size-5 items-center justify-center rounded-full bg-primary text-primary-foreground">
                    <Check aria-hidden className="size-3.5" strokeWidth={3} />
                  </span>
                )}
              </button>
            )
          })}
        </div>
      </div>
      <SettingsRow
        icon={Type}
        label={t("textSize")}
        sub={t("textSizeSub")}
        className="flex-wrap"
        trailing={
          <Segmented<MessageSize>
            label={t("textSize")}
            value={preferences.messageSize}
            onChange={setMessageSize}
            options={messageSizes.map((size) => ({ value: size, label: t(`sizes.${size}`) }))}
          />
        }
      />
      <SwitchRow
        id="wallpaper-pattern"
        icon={Sparkles}
        label={t("pattern")}
        sub={t("patternSub")}
        checked={preferences.pattern}
        onCheckedChange={setPattern}
      />
    </SettingsSection>
  )
}

export function LanguageSection() {
  const t = useTranslations("settings.language")
  const { locale, isPending, switchTo } = useSwitchLanguage()

  return (
    <SettingsSection title={t("title")}>
      <SettingsRow
        icon={Languages}
        label={t("label")}
        sub={t("sub")}
        className="flex-wrap"
        trailing={
          <Segmented
            label={t("label")}
            value={locale}
            disabled={isPending}
            onChange={switchTo}
            options={[
              { value: "en", label: "EN", lang: "en" },
              { value: "ar", label: "عربي", lang: "ar" },
            ]}
          />
        }
      />
    </SettingsSection>
  )
}

export function NotificationsSection() {
  const t = useTranslations("settings")
  const { data: me } = useMe()
  const digests = useEmailDigestSetting()

  if (!me || me.isGuest || !me.email) return null

  return (
    <SettingsSection title={t("sections.notifications")}>
      <SwitchRow
        id="email-digests"
        icon={Mail}
        label={t("digests.label")}
        sub={t("digests.sub")}
        checked={me.emailNotificationsEnabled}
        onCheckedChange={(value) =>
          digests.mutate(value, { onError: (error) => toast.error(t(`digests.errors.${retryableKey(error)}`)) })
        }
      />
    </SettingsSection>
  )
}

export function PrivacySection() {
  const t = useTranslations("settings")
  const { data: me } = useMe()
  const privacy = usePrivacySetting()

  return (
    <SettingsSection title={t("sections.privacy")}>
      <SwitchRow
        id="hide-presence"
        icon={EyeOff}
        label={t("presence.label")}
        sub={t("presence.sub")}
        checked={me ? !me.showLastSeen : false}
        disabled={!me}
        onCheckedChange={(hide) =>
          privacy.mutate(!hide, { onError: (error) => toast.error(t(`presence.errors.${retryableKey(error)}`)) })
        }
      />
    </SettingsSection>
  )
}
