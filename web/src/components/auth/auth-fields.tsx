"use client"

import { useState, type Ref } from "react"
import { Eye, EyeOff, Lock } from "lucide-react"
import { useTranslations } from "next-intl"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { PASSWORD_MAX_LENGTH } from "@/lib/password"
import { cn } from "@/lib/utils"

export const labelClass = "text-[13px] font-semibold"
export const fieldClass =
  "h-[52px] rounded-xl border-input bg-field ps-[46px] pe-4 focus-visible:border-primary focus-visible:ring-4 focus-visible:ring-brand-soft aria-invalid:ring-4 aria-invalid:ring-destructive/15 md:text-[15px] dark:bg-field"
export const iconClass = "pointer-events-none absolute start-4 top-1/2 size-[18px] -translate-y-1/2 text-muted-foreground"
export const linkClass = "font-semibold text-brand-text transition-colors duration-150 hover:underline"
export const errorClass = "text-[13px] text-destructive"
export const hintClass = "text-[13px] text-muted-foreground"

export function PasswordInput({
  id,
  value,
  onChange,
  autoComplete,
  invalid,
  describedBy,
  disabled,
  inputRef,
}: {
  id: string
  value: string
  onChange: (value: string) => void
  autoComplete: string
  invalid?: boolean
  describedBy?: string
  disabled?: boolean
  inputRef?: Ref<HTMLInputElement>
}) {
  const t = useTranslations("auth.password")
  const [shown, setShown] = useState(false)

  return (
    <div className="relative">
      <Lock aria-hidden className={iconClass} />
      <Input
        ref={inputRef}
        id={id}
        name={id}
        type={shown ? "text" : "password"}
        dir="ltr"
        autoComplete={autoComplete}
        maxLength={PASSWORD_MAX_LENGTH}
        disabled={disabled}
        value={value}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        onChange={(event) => onChange(event.target.value)}
        className={cn(fieldClass, "pe-[52px] text-start")}
      />
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label={shown ? t("hide") : t("show")}
        aria-controls={id}
        onClick={() => setShown((current) => !current)}
        className="absolute end-1.5 top-1/2 -translate-y-1/2"
      >
        {shown ? <EyeOff className="size-[18px]" /> : <Eye className="size-[18px]" />}
      </Button>
    </div>
  )
}
