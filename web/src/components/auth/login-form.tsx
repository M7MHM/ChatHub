"use client"

import { useRef, useState, type FormEvent } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { AtSign, Eye, EyeOff, LoaderCircle, Lock } from "lucide-react"
import { useTranslations } from "next-intl"
import { AuthCard } from "@/components/auth/auth-card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { DEFAULT_AFTER_LOGIN, authErrorKey, safeNextPath, type AuthErrorKey } from "@/lib/auth-errors"
import { continueAsGuest, login } from "@/lib/session"
import { cn } from "@/lib/utils"

const labelClass = "text-[13px] font-semibold"
const fieldClass =
  "h-[52px] rounded-xl border-input bg-field ps-[46px] pe-4 focus-visible:border-primary focus-visible:ring-4 focus-visible:ring-brand-soft aria-invalid:ring-4 aria-invalid:ring-destructive/15 md:text-[15px] dark:bg-field"
const iconClass =
  "pointer-events-none absolute start-4 top-1/2 size-[18px] -translate-y-1/2 text-muted-foreground"
const linkClass = "font-semibold text-brand-text transition-colors duration-150 hover:underline"
const errorClass = "text-[13px] text-destructive"

type Action = "login" | "guest"

export function LoginForm() {
  const t = useTranslations("auth")
  const router = useRouter()
  const identifierRef = useRef<HTMLInputElement>(null)
  const passwordRef = useRef<HTMLInputElement>(null)
  const [identifier, setIdentifier] = useState("")
  const [password, setPassword] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [missing, setMissing] = useState({ identifier: false, password: false })
  const [pending, setPending] = useState<Action | null>(null)
  const [error, setError] = useState<{ action: Action; key: AuthErrorKey } | null>(null)

  async function run(action: Action, task: () => Promise<unknown>, destination: () => string) {
    setPending(action)
    setError(null)
    try {
      await task()
    } catch (cause) {
      setError({ action, key: authErrorKey(cause) })
      setPending(null)
      return
    }
    router.replace(destination())
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return

    const empty = { identifier: identifier.trim() === "", password: password === "" }
    setMissing(empty)
    if (empty.identifier || empty.password) {
      ;(empty.identifier ? identifierRef : passwordRef).current?.focus()
      return
    }

    void run(
      "login",
      () => login(identifier.trim(), password),
      () => safeNextPath(new URLSearchParams(window.location.search).get("next"), window.location.origin),
    )
  }

  function onGuest() {
    if (pending) return
    void run("guest", continueAsGuest, () => DEFAULT_AFTER_LOGIN)
  }

  return (
    <AuthCard title={t("login.title")} subtitle={t("login.subtitle")}>
      <form noValidate onSubmit={onSubmit} className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <label htmlFor="identifier" className={labelClass}>
            {t("identifier.label")}
          </label>
          <div className="relative">
            <AtSign aria-hidden className={iconClass} />
            <Input
              ref={identifierRef}
              id="identifier"
              name="identifier"
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              placeholder={t("identifier.placeholder")}
              value={identifier}
              aria-invalid={missing.identifier || undefined}
              aria-describedby={missing.identifier ? "identifier-error" : undefined}
              onChange={(event) => {
                setIdentifier(event.target.value)
                if (missing.identifier) setMissing((current) => ({ ...current, identifier: false }))
              }}
              className={fieldClass}
            />
          </div>
          {missing.identifier && (
            <p id="identifier-error" className={errorClass}>
              {t("required.identifier")}
            </p>
          )}
        </div>

        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-3">
            <label htmlFor="password" className={labelClass}>
              {t("password.label")}
            </label>
            <Link href="/forgot-password" className={cn(linkClass, "text-[13px]")}>
              {t("forgotPassword")}
            </Link>
          </div>
          <div className="relative">
            <Lock aria-hidden className={iconClass} />
            <Input
              ref={passwordRef}
              id="password"
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              value={password}
              aria-invalid={missing.password || undefined}
              aria-describedby={missing.password ? "password-error" : undefined}
              onChange={(event) => {
                setPassword(event.target.value)
                if (missing.password) setMissing((current) => ({ ...current, password: false }))
              }}
              className={cn(fieldClass, "pe-[52px]")}
            />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={showPassword ? t("password.hide") : t("password.show")}
              aria-controls="password"
              onClick={() => setShowPassword((shown) => !shown)}
              className="absolute end-1.5 top-1/2 -translate-y-1/2"
            >
              {showPassword ? <EyeOff className="size-[18px]" /> : <Eye className="size-[18px]" />}
            </Button>
          </div>
          {missing.password && (
            <p id="password-error" className={errorClass}>
              {t("required.password")}
            </p>
          )}
        </div>

        <Button type="submit" size="lg" disabled={pending !== null} aria-busy={pending === "login"} className="mt-2 w-full">
          {pending === "login" && <LoaderCircle aria-hidden className="animate-spin" />}
          {t("signIn")}
        </Button>
        {error?.action === "login" && (
          <p role="alert" className={errorClass}>
            {t(`errors.${error.key}`)}
          </p>
        )}
      </form>

      <div className="flex flex-col gap-4">
        <div className="flex items-center gap-3 text-[13px] text-muted-foreground">
          <span aria-hidden className="h-px flex-1 bg-border" />
          {t("or")}
          <span aria-hidden className="h-px flex-1 bg-border" />
        </div>
        <div className="flex flex-col gap-2">
          <Button
            type="button"
            variant="outline"
            size="lg"
            disabled={pending !== null}
            aria-busy={pending === "guest"}
            onClick={onGuest}
            className="w-full"
          >
            {pending === "guest" && <LoaderCircle aria-hidden className="animate-spin" />}
            {t("continueAsGuest")}
          </Button>
          <p className="text-center text-[13px] text-muted-foreground">{t("guestHint")}</p>
          {error?.action === "guest" && (
            <p role="alert" className={errorClass}>
              {t(`errors.${error.key}`)}
            </p>
          )}
        </div>
      </div>

      <p className="text-center text-[13px] text-muted-foreground">
        {t("noAccount")}{" "}
        <Link href="/register" className={linkClass}>
          {t("createAccount")}
        </Link>
      </p>
    </AuthCard>
  )
}
