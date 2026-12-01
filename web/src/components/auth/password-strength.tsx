"use client"

import { Check, Circle } from "lucide-react"
import { useTranslations } from "next-intl"
import { checkPassword, passwordStrength } from "@/lib/password"
import { cn } from "@/lib/utils"

const tones = ["bg-border", "bg-destructive", "bg-avatar-3", "bg-online"] as const

export function PasswordStrength({ id, password }: { id: string; password: string }) {
  const t = useTranslations("passwordRules")
  const checks = checkPassword(password)
  const strength = passwordStrength(password)

  return (
    <div id={id} className="flex flex-col gap-2">
      <div aria-hidden className="grid grid-cols-3 gap-1.5">
        {[1, 2, 3].map((level) => (
          <span
            key={level}
            className={cn("h-1 rounded-full transition-colors duration-150", strength >= level ? tones[strength] : "bg-border")}
          />
        ))}
      </div>
      {password && <p className="text-[13px] text-muted-foreground">{t(`strength.${strength}`)}</p>}
      <ul className="flex flex-col gap-1 text-[13px]">
        {(["length", "letter", "digit"] as const).map((rule) => (
          <li
            key={rule}
            className={cn("flex items-center gap-2", checks[rule] ? "text-foreground" : "text-muted-foreground")}
          >
            {checks[rule] ? (
              <Check aria-hidden className="size-4 shrink-0 text-online" />
            ) : (
              <Circle aria-hidden className="size-4 shrink-0" />
            )}
            {t(`rules.${rule}`)}
          </li>
        ))}
      </ul>
    </div>
  )
}
