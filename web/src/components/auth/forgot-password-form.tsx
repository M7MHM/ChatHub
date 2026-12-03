"use client"

import { useState, type FormEvent } from "react"
import Link from "next/link"
import { ArrowLeft, LoaderCircle, Mail, MailCheck } from "lucide-react"
import { useTranslations } from "next-intl"
import { AuthCard } from "@/components/auth/auth-card"
import { errorClass, fieldClass, hintClass, iconClass, labelClass } from "@/components/auth/auth-fields"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { publicApi } from "@/lib/api"
import { forgotErrorKey, type ForgotErrorKey } from "@/lib/auth-errors"

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function BackToLogin({ variant = "outline" }: { variant?: "outline" | "default" }) {
  const t = useTranslations("auth.placeholder")
  return (
    <Button asChild variant={variant} size="lg" className="w-full">
      <Link href="/login">
        <ArrowLeft className="rtl:-scale-x-100" />
        {t("backToLogin")}
      </Link>
    </Button>
  )
}

export function ForgotPasswordForm() {
  const t = useTranslations("auth.forgot")
  const tAuth = useTranslations("auth")
  const [email, setEmail] = useState("")
  const [pending, setPending] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState<ForgotErrorKey | "emailRequired" | null>(null)

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    const trimmed = email.trim()
    if (!trimmed) return setError("emailRequired")
    if (!EMAIL_PATTERN.test(trimmed)) return setError("emailInvalid")

    setError(null)
    setPending(true)
    try {
      await publicApi("/api/auth/forgot-password", { method: "POST", body: { email: trimmed } })
    } catch (cause) {
      setError(forgotErrorKey(cause))
      setPending(false)
      return
    }
    setSent(true)
  }

  if (sent) {
    return (
      <AuthCard title={t("sentTitle")}>
        <div className="flex flex-col items-center gap-4 text-center">
          <span className="flex size-14 items-center justify-center rounded-2xl bg-brand-soft text-brand-text">
            <MailCheck className="size-7" />
          </span>
          <p className="text-[15px]">{t("sentBody")}</p>
          <p className={hintClass}>{t("sentNote")}</p>
        </div>
        <BackToLogin variant="default" />
      </AuthCard>
    )
  }

  const fieldError = error === "emailRequired" || error === "emailInvalid"

  return (
    <AuthCard title={tAuth("forgotTitle")} subtitle={t("subtitle")}>
      <form
        // Chrome on iOS autofill adds a __gcruniqueid attribute before React hydrates.
        suppressHydrationWarning
        noValidate
        onSubmit={onSubmit}
        className="flex flex-col gap-4"
      >
        <div className="flex flex-col gap-2">
          <label htmlFor="email" className={labelClass}>
            {t("email")}
          </label>
          <div className="relative" dir="ltr">
            <Mail aria-hidden className={iconClass} />
            <Input
              id="email"
              name="email"
              type="email"
              inputMode="email"
              autoComplete="email"
              autoCapitalize="none"
              spellCheck={false}
              autoFocus
              placeholder={tAuth("identifier.placeholder")}
              value={email}
              disabled={pending}
              aria-invalid={fieldError || undefined}
              aria-describedby={fieldError ? "email-error" : "email-hint"}
              onChange={(event) => {
                setEmail(event.target.value)
                if (error) setError(null)
              }}
              className={fieldClass}
            />
          </div>
          {fieldError ? (
            <p id="email-error" className={errorClass}>
              {t(`errors.${error}`)}
            </p>
          ) : (
            <p id="email-hint" className={hintClass}>
              {t("verifiedOnly")}
            </p>
          )}
        </div>
        <Button type="submit" size="lg" disabled={pending} aria-busy={pending} className="mt-2 w-full">
          {pending && <LoaderCircle aria-hidden className="animate-spin" />}
          {t("submit")}
        </Button>
        {error && !fieldError && (
          <p role="alert" className={errorClass}>
            {t(`errors.${error}`)}
          </p>
        )}
      </form>
      <BackToLogin />
    </AuthCard>
  )
}
