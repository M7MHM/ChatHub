"use client"

import { useState, type ReactNode } from "react"
import { useRouter } from "next/navigation"
import { Ban, Check, Circle, Eye, EyeOff, KeyRound, LoaderCircle, Trash2, UserCheck } from "lucide-react"
import { useLocale, useTranslations } from "next-intl"
import { toast } from "sonner"
import { PanelShell } from "@/components/chats/new-chat"
import { UserRowText } from "@/components/chats/people-picker"
import { SettingsButtonRow } from "@/components/settings/settings-ui"
import { UserAvatar } from "@/components/user-avatar"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button, buttonVariants } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { useBlockedUsers, useDeleteAccount, useUnblock } from "@/hooks/use-account"
import { useMe } from "@/hooks/use-me"
import { passwordErrorKey, retryableKey, type PasswordErrorKey } from "@/lib/account-errors"
import { formatDate } from "@/lib/format"
import { leaveNotice } from "@/lib/notice"
import {
  PASSWORD_MAX_LENGTH,
  checkPassword,
  meetsPasswordRules,
  passwordStrength,
} from "@/lib/password"
import { changePassword, logout } from "@/lib/session"
import { cn } from "@/lib/utils"

const DELETE_WORD = "DELETE"

export function BlockedUsersRow() {
  const t = useTranslations("settings.blocked")
  const locale = useLocale()
  const [open, setOpen] = useState(false)
  const blocked = useBlockedUsers()
  const unblock = useUnblock()
  const count = blocked.data?.length

  function release(userId: string, name: string) {
    unblock.mutate(userId, {
      onSuccess: () => toast.success(t("unblocked", { name })),
      onError: (error) => toast.error(t(`errors.${retryableKey(error)}`)),
    })
  }

  let body: ReactNode
  if (blocked.isPending) {
    body = (
      <div aria-hidden className="flex flex-col gap-0.5 px-2">
        {Array.from({ length: 3 }, (_, i) => (
          <div key={i} className="flex items-center gap-3.5 p-3">
            <Skeleton className="size-[42px] shrink-0 rounded-full" />
            <div className="flex flex-1 flex-col gap-2">
              <Skeleton className="h-3.5 w-2/5" />
              <Skeleton className="h-3 w-1/4" />
            </div>
          </div>
        ))}
      </div>
    )
  } else if (blocked.isError) {
    body = (
      <div role="alert" className="flex flex-col items-center gap-3 px-6 py-12 text-center">
        <p className="text-sm text-muted-foreground">{t("loadError")}</p>
        <Button variant="outline" onClick={() => void blocked.refetch()}>
          {t("retry")}
        </Button>
      </div>
    )
  } else if (blocked.data.length === 0) {
    body = (
      <div className="flex flex-col items-center gap-3 px-6 py-12 text-center">
        <span className="flex size-12 items-center justify-center rounded-lg bg-brand-soft text-brand-text">
          <UserCheck className="size-6" />
        </span>
        <p className="text-sm text-muted-foreground">{t("empty")}</p>
      </div>
    )
  } else {
    body = (
      <ul className="flex flex-col gap-0.5 px-2 pb-3">
        {blocked.data.map(({ user, blockedAtUtc }) => {
          const busy = unblock.isPending && unblock.variables === user.id
          return (
            <li key={user.id} className="flex min-w-0 items-center gap-3.5 rounded-2xl p-3">
              <UserAvatar size="sm" id={user.id} name={user.displayName} src={user.avatarUrl} />
              <span className="flex min-w-0 flex-1 flex-col">
                <UserRowText user={user} />
                <span className="text-xs text-muted-foreground">
                  {t("since", { date: formatDate(new Date(blockedAtUtc), locale) })}
                </span>
              </span>
              <Button
                variant="outline"
                disabled={busy}
                onClick={() => release(user.id, user.displayName)}
                className="h-9 shrink-0 px-3.5"
              >
                {busy && <LoaderCircle aria-hidden className="size-4 animate-spin motion-reduce:animate-none" />}
                {t("unblock")}
              </Button>
            </li>
          )
        })}
      </ul>
    )
  }

  return (
    <>
      <SettingsButtonRow
        icon={Ban}
        label={t("label")}
        sub={count === undefined ? t("sub") : t("count", { count })}
        onClick={() => setOpen(true)}
      />
      <PanelShell open={open} onOpenChange={setOpen} title={t("label")}>
        <div className="min-h-0 flex-1 overflow-y-auto scrollbar-thin">{body}</div>
      </PanelShell>
    </>
  )
}

const fieldClass =
  "h-12 rounded-xl border-input bg-field ps-4 pe-[52px] text-base focus-visible:border-primary focus-visible:ring-4 focus-visible:ring-brand-soft aria-invalid:ring-4 aria-invalid:ring-destructive/15 md:text-[15px] dark:bg-field"

function PasswordField({
  id,
  label,
  value,
  onChange,
  autoComplete,
  invalid,
  describedBy,
  autoFocus,
  disabled,
}: {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
  autoComplete: string
  invalid?: boolean
  describedBy?: string
  autoFocus?: boolean
  disabled?: boolean
}) {
  const t = useTranslations("auth.password")
  const [shown, setShown] = useState(false)

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-[13px] font-semibold">
        {label}
      </label>
      <div className="relative">
        <Input
          id={id}
          type={shown ? "text" : "password"}
          dir="ltr"
          autoComplete={autoComplete}
          autoFocus={autoFocus}
          disabled={disabled}
          maxLength={PASSWORD_MAX_LENGTH}
          value={value}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          onChange={(event) => onChange(event.target.value)}
          className={fieldClass}
        />
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={shown ? t("hide") : t("show")}
          aria-controls={id}
          onClick={() => setShown((current) => !current)}
          className="absolute end-1 top-1/2 -translate-y-1/2"
        >
          {shown ? <EyeOff className="size-[18px]" /> : <Eye className="size-[18px]" />}
        </Button>
      </div>
    </div>
  )
}

function StrengthHint({ password }: { password: string }) {
  const t = useTranslations("settings.password")
  const checks = checkPassword(password)
  const strength = passwordStrength(password)
  const tone = ["bg-border", "bg-destructive", "bg-avatar-3", "bg-online"][strength]

  return (
    <div id="password-rules" className="flex flex-col gap-2">
      <div aria-hidden className="grid grid-cols-3 gap-1.5">
        {[1, 2, 3].map((level) => (
          <span
            key={level}
            className={cn("h-1 rounded-full transition-colors duration-150", strength >= level ? tone : "bg-border")}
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
              <Check aria-hidden className="size-4 text-online" />
            ) : (
              <Circle aria-hidden className="size-4" />
            )}
            {t(`rules.${rule}`)}
          </li>
        ))}
      </ul>
    </div>
  )
}

type PasswordProblem = PasswordErrorKey | "missingCurrent" | "mismatch"

function ChangePasswordForm({ onDone }: { onDone: () => void }) {
  const t = useTranslations("settings.password")
  const [current, setCurrent] = useState("")
  const [next, setNext] = useState("")
  const [confirm, setConfirm] = useState("")
  const [pending, setPending] = useState(false)
  const [problem, setProblem] = useState<PasswordProblem | null>(null)

  async function submit() {
    if (!current) return setProblem("missingCurrent")
    if (!meetsPasswordRules(next)) return setProblem("weak")
    if (next === current) return setProblem("same")
    if (next !== confirm) return setProblem("mismatch")
    setProblem(null)
    setPending(true)
    try {
      await changePassword(current, next)
    } catch (error) {
      setProblem(passwordErrorKey(error))
      setPending(false)
      return
    }
    toast.success(t("changed"))
    onDone()
  }

  const currentInvalid = problem === "missingCurrent" || problem === "wrongCurrent"
  const nextInvalid = problem === "weak" || problem === "same"

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        void submit()
      }}
      className="flex min-h-0 flex-1 flex-col"
    >
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-5 pt-1 pb-5 scrollbar-thin">
        <p className="text-[13px] text-muted-foreground">{t("intro")}</p>
        <PasswordField
          id="current-password"
          label={t("current")}
          value={current}
          onChange={(value) => {
            setCurrent(value)
            if (currentInvalid) setProblem(null)
          }}
          autoComplete="current-password"
          autoFocus
          disabled={pending}
          invalid={currentInvalid}
          describedBy={problem ? "password-error" : undefined}
        />
        <PasswordField
          id="new-password"
          label={t("new")}
          value={next}
          onChange={(value) => {
            setNext(value)
            if (nextInvalid || problem === "mismatch") setProblem(null)
          }}
          autoComplete="new-password"
          disabled={pending}
          invalid={nextInvalid}
          describedBy="password-rules"
        />
        <StrengthHint password={next} />
        <PasswordField
          id="confirm-password"
          label={t("confirm")}
          value={confirm}
          onChange={(value) => {
            setConfirm(value)
            if (problem === "mismatch") setProblem(null)
          }}
          autoComplete="new-password"
          disabled={pending}
          invalid={problem === "mismatch"}
          describedBy={problem === "mismatch" ? "password-error" : undefined}
        />
        {problem && (
          <p id="password-error" role="alert" className="text-[13px] text-destructive">
            {t(`errors.${problem}`)}
          </p>
        )}
      </div>
      <div className="flex shrink-0 justify-end border-t px-4 py-3">
        <Button type="submit" disabled={pending} aria-busy={pending} className="min-w-36">
          {pending && <LoaderCircle aria-hidden className="animate-spin motion-reduce:animate-none" />}
          {t("submit")}
        </Button>
      </div>
    </form>
  )
}

export function ChangePasswordRow() {
  const t = useTranslations("settings.password")
  const [open, setOpen] = useState(false)

  return (
    <>
      <SettingsButtonRow icon={KeyRound} label={t("label")} sub={t("sub")} onClick={() => setOpen(true)} />
      <PanelShell open={open} onOpenChange={setOpen} title={t("title")}>
        <ChangePasswordForm onDone={() => setOpen(false)} />
      </PanelShell>
    </>
  )
}

export function DeleteAccountRow() {
  const t = useTranslations("settings.delete")
  const router = useRouter()
  const { data: me } = useMe()
  const deleteAccount = useDeleteAccount()
  const [open, setOpen] = useState(false)
  const [typed, setTyped] = useState("")
  const [pending, setPending] = useState(false)
  const [failed, setFailed] = useState<"network" | "generic" | null>(null)
  const guest = me?.isGuest ?? false

  async function confirm() {
    setPending(true)
    setFailed(null)
    try {
      await deleteAccount.mutateAsync()
    } catch (error) {
      setFailed(retryableKey(error))
      setPending(false)
      return
    }
    leaveNotice("accountDeleted")
    await logout().catch(() => undefined)
    router.replace("/login")
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex min-h-[68px] w-full items-center gap-4 px-5 py-3.5 text-start transition-colors duration-150 hover:bg-destructive/5"
      >
        <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-destructive/10 text-destructive">
          <Trash2 aria-hidden className="size-5" />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="text-[15px] font-medium text-destructive">{guest ? t("guestLabel") : t("label")}</span>
          <span className="text-[13px] text-muted-foreground">{guest ? t("guestSub") : t("sub")}</span>
        </span>
      </button>
      <AlertDialog
        open={open}
        onOpenChange={(next) => {
          if (pending) return
          setOpen(next)
          if (!next) {
            setTyped("")
            setFailed(null)
          }
        }}
      >
        <AlertDialogContent>
          <span className="flex size-12 items-center justify-center rounded-lg bg-destructive/10 text-destructive">
            <Trash2 className="size-6" />
          </span>
          <AlertDialogHeader>
            <AlertDialogTitle>{guest ? t("guestTitle") : t("title")}</AlertDialogTitle>
            <AlertDialogDescription>{guest ? t("guestBody") : t("body")}</AlertDialogDescription>
          </AlertDialogHeader>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="delete-confirm" className="text-[13px] font-semibold">
              {t.rich("typeToConfirm", { word: DELETE_WORD, code: (chunks) => <bdi className="font-mono">{chunks}</bdi> })}
            </label>
            <Input
              id="delete-confirm"
              dir="ltr"
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              value={typed}
              disabled={pending}
              onChange={(event) => setTyped(event.target.value)}
              className="h-11 rounded-xl bg-field px-3.5 font-mono text-base focus-visible:border-destructive focus-visible:ring-4 focus-visible:ring-destructive/15 md:text-[15px] dark:bg-field"
            />
          </div>
          {failed && (
            <p role="alert" className="text-[13px] text-destructive">
              {t(`errors.${failed}`)}
            </p>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>{t("cancel")}</AlertDialogCancel>
            <AlertDialogAction
              disabled={pending || typed.trim() !== DELETE_WORD}
              aria-busy={pending}
              className={buttonVariants({ variant: "destructive" })}
              onClick={(event) => {
                event.preventDefault()
                void confirm()
              }}
            >
              {pending && <LoaderCircle aria-hidden className="animate-spin" />}
              {t("confirm")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
