"use client"

import { useState, type FormEvent } from "react"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { CircleCheck, LoaderCircle, LogIn, Unlink } from "lucide-react"
import { useTranslations } from "next-intl"
import { AuthCard } from "@/components/auth/auth-card"
import { PasswordInput, errorClass, labelClass } from "@/components/auth/auth-fields"
import { BackToLogin } from "@/components/auth/forgot-password-form"
import { PasswordStrength } from "@/components/auth/password-strength"
import { Button } from "@/components/ui/button"
import { publicApi } from "@/lib/api"
import { isLinkProblem, resetErrorKey, type ResetErrorKey, type ResetLinkProblem } from "@/lib/auth-errors"
import { meetsPasswordRules } from "@/lib/password"
import { logout } from "@/lib/session"

const MAX_TOKEN_LENGTH = 256

function LinkProblem({ problem }: { problem: ResetLinkProblem }) {
  const t = useTranslations("auth.reset")

  return (
    <AuthCard title={t(`link.${problem}Title`)}>
      <div className="flex flex-col items-center gap-4 text-center">
        <span className="flex size-14 items-center justify-center rounded-2xl bg-destructive/10 text-destructive">
          <Unlink className="size-7" />
        </span>
        <p className="text-[15px] text-muted-foreground">{t(`link.${problem}Body`)}</p>
      </div>
      <div className="flex flex-col gap-2">
        <Button asChild size="lg" className="w-full">
          <Link href="/forgot-password">{t("link.requestNew")}</Link>
        </Button>
        <BackToLogin />
      </div>
    </AuthCard>
  )
}

export function ResetPasswordForm() {
  const t = useTranslations("auth.reset")
  const tAuth = useTranslations("auth")
  const token = useSearchParams().get("token")?.trim() ?? ""
  const [password, setPassword] = useState("")
  const [confirm, setConfirm] = useState("")
  const [pending, setPending] = useState(false)
  const [done, setDone] = useState(false)
  const [error, setError] = useState<ResetErrorKey | "mismatch" | null>(null)

  if (!token || token.length > MAX_TOKEN_LENGTH) return <LinkProblem problem="invalid" />
  if (error && error !== "mismatch" && isLinkProblem(error)) return <LinkProblem problem={error} />

  if (done) {
    return (
      <AuthCard title={t("doneTitle")}>
        <div className="flex flex-col items-center gap-4 text-center">
          <span className="flex size-14 items-center justify-center rounded-2xl bg-online/15 text-online">
            <CircleCheck className="size-7" />
          </span>
          <p className="text-[15px] text-muted-foreground">{t("doneBody")}</p>
        </div>
        <Button asChild size="lg" className="w-full">
          <Link href="/login">
            <LogIn className="rtl:-scale-x-100" />
            {tAuth("signIn")}
          </Link>
        </Button>
      </AuthCard>
    )
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    if (!meetsPasswordRules(password)) return setError("weak")
    if (password !== confirm) return setError("mismatch")

    setError(null)
    setPending(true)
    try {
      await publicApi("/api/auth/reset-password", { method: "POST", body: { token, newPassword: password } })
    } catch (cause) {
      setError(resetErrorKey(cause))
      setPending(false)
      return
    }
    await logout().catch(() => undefined)
    setDone(true)
  }

  return (
    <AuthCard title={t("title")} subtitle={t("subtitle")}>
      <form
        // Chrome on iOS autofill adds a __gcruniqueid attribute before React hydrates.
        suppressHydrationWarning
        noValidate
        onSubmit={onSubmit}
        className="flex flex-col gap-4"
      >
        <div className="flex flex-col gap-2">
          <label htmlFor="new-password" className={labelClass}>
            {t("new")}
          </label>
          <PasswordInput
            id="new-password"
            autoComplete="new-password"
            value={password}
            disabled={pending}
            invalid={error === "weak"}
            describedBy={error === "weak" ? "reset-error password-rules" : "password-rules"}
            onChange={(value) => {
              setPassword(value)
              if (error === "weak" || error === "mismatch") setError(null)
            }}
          />
        </div>
        <PasswordStrength id="password-rules" password={password} />
        <div className="flex flex-col gap-2">
          <label htmlFor="confirm-password" className={labelClass}>
            {t("confirm")}
          </label>
          <PasswordInput
            id="confirm-password"
            autoComplete="new-password"
            value={confirm}
            disabled={pending}
            invalid={error === "mismatch"}
            describedBy={error === "mismatch" ? "reset-error" : undefined}
            onChange={(value) => {
              setConfirm(value)
              if (error === "mismatch") setError(null)
            }}
          />
        </div>
        <Button type="submit" size="lg" disabled={pending} aria-busy={pending} className="mt-2 w-full">
          {pending && <LoaderCircle aria-hidden className="animate-spin" />}
          {t("submit")}
        </Button>
        {error && (
          <p id="reset-error" role="alert" className={errorClass}>
            {t(`errors.${error}`)}
          </p>
        )}
      </form>
      <BackToLogin />
    </AuthCard>
  )
}
