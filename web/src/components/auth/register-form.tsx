"use client"

import { useState, type FormEvent, type ReactNode } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { AtSign, BadgeCheck, CircleAlert, LoaderCircle, Mail, Phone, UserRound } from "lucide-react"
import { useTranslations } from "next-intl"
import { AuthCard } from "@/components/auth/auth-card"
import {
  PasswordInput,
  errorClass,
  fieldClass,
  hintClass,
  iconClass,
  labelClass,
  linkClass,
} from "@/components/auth/auth-fields"
import { PasswordStrength } from "@/components/auth/password-strength"
import { Segmented } from "@/components/settings/settings-ui"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  DISPLAY_NAME_MAX_LENGTH,
  USERNAME_MAX_LENGTH,
  USERNAME_MIN_LENGTH,
  useUsernameAvailability,
} from "@/hooks/use-account"
import {
  DEFAULT_AFTER_LOGIN,
  authErrorKey,
  registerProblems,
  type AuthErrorKey,
  type RegisterErrorKey,
  type RegisterField,
} from "@/lib/auth-errors"
import { meetsPasswordRules } from "@/lib/password"
import { continueAsGuest, register } from "@/lib/session"
import { cn } from "@/lib/utils"

type ContactMode = "email" | "phone"
type ClientErrorKey = RegisterErrorKey | "nameRequired" | "usernameRequired" | "emailRequired" | "phoneRequired"
type FieldErrors = Partial<Record<RegisterField | "confirm", ClientErrorKey | "mismatch">>

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const PHONE_PATTERN = /^[\d\s()+.-]{6,32}$/
const fieldOrder: (keyof FieldErrors)[] = ["displayName", "username", "contact", "password", "confirm"]
const inputIds: Record<keyof FieldErrors, string> = {
  displayName: "display-name",
  username: "username",
  contact: "contact",
  password: "password",
  confirm: "confirm-password",
}

function Field({
  id,
  label,
  error,
  hint,
  children,
}: {
  id: string
  label: string
  error?: string | null
  hint?: ReactNode
  children: ReactNode
}) {
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className={labelClass}>
        {label}
      </label>
      {children}
      {error ? (
        <p id={`${id}-error`} className={errorClass}>
          {error}
        </p>
      ) : (
        hint
      )}
    </div>
  )
}

export function RegisterForm() {
  const t = useTranslations("auth")
  const router = useRouter()
  const [displayName, setDisplayName] = useState("")
  const [username, setUsername] = useState("")
  const [mode, setMode] = useState<ContactMode>("email")
  const [email, setEmail] = useState("")
  const [phone, setPhone] = useState("")
  const [password, setPassword] = useState("")
  const [confirm, setConfirm] = useState("")
  const [errors, setErrors] = useState<FieldErrors>({})
  const [pending, setPending] = useState<"register" | "guest" | null>(null)
  const [general, setGeneral] = useState<{ action: "register" | "guest"; key: AuthErrorKey } | null>(null)
  const availability = useUsernameAvailability(username, "")
  const typedUsername = username.trim().toLowerCase()
  const result = availability.settled ? availability.data : undefined
  const contact = mode === "email" ? email : phone

  function clear(field: keyof FieldErrors) {
    if (errors[field]) setErrors((current) => ({ ...current, [field]: undefined }))
  }

  function message(field: keyof FieldErrors) {
    const key = errors[field]
    return key ? t(`register.errors.${key}`) : null
  }

  function validate(): FieldErrors {
    const found: FieldErrors = {}
    if (!displayName.trim()) found.displayName = "nameRequired"
    if (!typedUsername) found.username = "usernameRequired"
    else if (result && !result.available) {
      found.username =
        result.reason === "taken" ? "usernameTaken" : result.reason === "reserved" ? "usernameReserved" : "usernameInvalid"
    }
    const trimmedContact = contact.trim()
    if (mode === "email") {
      if (!trimmedContact) found.contact = "emailRequired"
      else if (!EMAIL_PATTERN.test(trimmedContact)) found.contact = "emailInvalid"
    } else if (!trimmedContact) found.contact = "phoneRequired"
    else if (!PHONE_PATTERN.test(trimmedContact)) found.contact = "phoneInvalid"
    if (!meetsPasswordRules(password)) found.password = "weak"
    if (!found.password && confirm !== password) found.confirm = "mismatch"
    return found
  }

  function focusFirst(found: FieldErrors) {
    const first = fieldOrder.find((field) => found[field])
    if (first) document.getElementById(inputIds[first])?.focus()
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return

    const found = validate()
    setErrors(found)
    setGeneral(null)
    if (Object.values(found).some(Boolean)) {
      focusFirst(found)
      return
    }

    setPending("register")
    try {
      await register({
        displayName: displayName.trim(),
        username: typedUsername,
        email: mode === "email" ? email.trim() : null,
        phoneNumber: mode === "phone" ? phone.trim() : null,
        password,
      })
    } catch (cause) {
      const problems = registerProblems(cause)
      setErrors(problems.fields)
      if (problems.general) setGeneral({ action: "register", key: problems.general })
      focusFirst(problems.fields)
      setPending(null)
      return
    }
    router.replace(DEFAULT_AFTER_LOGIN)
  }

  async function onGuest() {
    if (pending) return
    setPending("guest")
    setGeneral(null)
    try {
      await continueAsGuest()
    } catch (cause) {
      setGeneral({ action: "guest", key: authErrorKey(cause) })
      setPending(null)
      return
    }
    router.replace(DEFAULT_AFTER_LOGIN)
  }

  let usernameStatus: ReactNode = (
    <p className={hintClass}>{t("register.usernameRules", { min: USERNAME_MIN_LENGTH, max: USERNAME_MAX_LENGTH })}</p>
  )
  if (typedUsername) {
    const tone = !result ? "muted" : result.available ? "ok" : "error"
    const text = !result
      ? availability.isError && !availability.isFetching
        ? t("register.usernameCheckFailed")
        : t("register.checking")
      : result.available
        ? t("register.usernameAvailable", { username: result.username })
        : t(
            `register.errors.${result.reason === "taken" ? "usernameTaken" : result.reason === "reserved" ? "usernameReserved" : "usernameInvalid"}`,
          )
    usernameStatus = (
      <p
        aria-live="polite"
        className={cn(
          "flex items-center gap-1.5 text-[13px]",
          tone === "ok" ? "text-online" : tone === "error" ? "text-destructive" : "text-muted-foreground",
        )}
      >
        {!result && !availability.isError && (
          <LoaderCircle aria-hidden className="size-3.5 shrink-0 animate-spin motion-reduce:animate-none" />
        )}
        {tone === "ok" && <BadgeCheck aria-hidden className="size-4 shrink-0" />}
        {tone === "error" && <CircleAlert aria-hidden className="size-4 shrink-0" />}
        <span>{text}</span>
      </p>
    )
  }

  const busy = pending !== null

  return (
    <AuthCard title={t("register.title")} subtitle={t("register.subtitle")}>
      <form
        // Chrome on iOS autofill adds a __gcruniqueid attribute before React hydrates.
        suppressHydrationWarning
        noValidate
        onSubmit={onSubmit}
        className="flex flex-col gap-4"
      >
        <Field id="display-name" label={t("register.displayName")} error={message("displayName")}>
          <div className="relative">
            <UserRound aria-hidden className={iconClass} />
            <Input
              id="display-name"
              name="displayName"
              dir="auto"
              autoComplete="name"
              maxLength={DISPLAY_NAME_MAX_LENGTH}
              value={displayName}
              disabled={busy}
              aria-invalid={errors.displayName ? true : undefined}
              aria-describedby={errors.displayName ? "display-name-error" : undefined}
              onChange={(event) => {
                setDisplayName(event.target.value)
                clear("displayName")
              }}
              className={fieldClass}
            />
          </div>
        </Field>

        <Field id="username" label={t("register.username")} error={message("username")} hint={usernameStatus}>
          <div className="relative" dir="ltr">
            <AtSign aria-hidden className={iconClass} />
            <Input
              id="username"
              name="username"
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              maxLength={USERNAME_MAX_LENGTH}
              value={username}
              disabled={busy}
              aria-invalid={errors.username ? true : undefined}
              aria-describedby={errors.username ? "username-error" : undefined}
              onChange={(event) => {
                setUsername(event.target.value)
                clear("username")
              }}
              className={cn(fieldClass, "lowercase")}
            />
          </div>
        </Field>

        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="contact" className={labelClass}>
              {mode === "email" ? t("register.email") : t("register.phone")}
            </label>
            <Segmented<ContactMode>
              label={t("register.contactChoice")}
              value={mode}
              disabled={busy}
              onChange={(next) => {
                setMode(next)
                clear("contact")
              }}
              options={[
                { value: "email", label: t("register.useEmail") },
                { value: "phone", label: t("register.usePhone") },
              ]}
              className="w-auto"
            />
          </div>
          <div className="relative" dir="ltr">
            {mode === "email" ? <Mail aria-hidden className={iconClass} /> : <Phone aria-hidden className={iconClass} />}
            <Input
              key={mode}
              id="contact"
              name={mode === "email" ? "email" : "tel"}
              type={mode === "email" ? "email" : "tel"}
              inputMode={mode === "email" ? "email" : "tel"}
              autoComplete={mode === "email" ? "email" : "tel"}
              autoCapitalize="none"
              spellCheck={false}
              placeholder={mode === "email" ? t("identifier.placeholder") : t("register.phonePlaceholder")}
              value={contact}
              disabled={busy}
              aria-invalid={errors.contact ? true : undefined}
              aria-describedby={errors.contact ? "contact-error" : "contact-hint"}
              onChange={(event) => {
                if (mode === "email") setEmail(event.target.value)
                else setPhone(event.target.value)
                clear("contact")
              }}
              className={fieldClass}
            />
          </div>
          {errors.contact ? (
            <p id="contact-error" className={errorClass}>
              {t(`register.errors.${errors.contact}`)}
            </p>
          ) : (
            <p id="contact-hint" className={hintClass}>
              {mode === "email" ? t("register.emailHint") : t("register.phoneHint")}
            </p>
          )}
        </div>

        <Field id="password" label={t("password.label")} error={message("password")}>
          <PasswordInput
            id="password"
            autoComplete="new-password"
            value={password}
            disabled={busy}
            invalid={Boolean(errors.password)}
            describedBy={errors.password ? "password-error password-rules" : "password-rules"}
            onChange={(value) => {
              setPassword(value)
              clear("password")
            }}
          />
        </Field>
        <PasswordStrength id="password-rules" password={password} />

        <Field id="confirm-password" label={t("register.confirm")} error={message("confirm")}>
          <PasswordInput
            id="confirm-password"
            autoComplete="new-password"
            value={confirm}
            disabled={busy}
            invalid={Boolean(errors.confirm)}
            describedBy={errors.confirm ? "confirm-password-error" : undefined}
            onChange={(value) => {
              setConfirm(value)
              clear("confirm")
            }}
          />
        </Field>

        <Button type="submit" size="lg" disabled={busy} aria-busy={pending === "register"} className="mt-2 w-full">
          {pending === "register" && <LoaderCircle aria-hidden className="animate-spin" />}
          {t("createAccount")}
        </Button>
        {general?.action === "register" && (
          <p role="alert" className={errorClass}>
            {t(`errors.${general.key}`)}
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
            disabled={busy}
            aria-busy={pending === "guest"}
            onClick={() => void onGuest()}
            className="w-full"
          >
            {pending === "guest" && <LoaderCircle aria-hidden className="animate-spin" />}
            {t("continueAsGuest")}
          </Button>
          <p className="text-center text-[13px] text-muted-foreground">{t("guestHint")}</p>
          {general?.action === "guest" && (
            <p role="alert" className={errorClass}>
              {t(`errors.${general.key}`)}
            </p>
          )}
        </div>
      </div>

      <p className="text-center text-[13px] text-muted-foreground">
        {t("haveAccount")}{" "}
        <Link href="/login" className={linkClass}>
          {t("signIn")}
        </Link>
      </p>
    </AuthCard>
  )
}
