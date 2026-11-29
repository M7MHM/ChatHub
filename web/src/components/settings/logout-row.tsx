"use client"

import { useState, useSyncExternalStore } from "react"
import { useRouter } from "next/navigation"
import { LoaderCircle, LogOut } from "lucide-react"
import { useTranslations } from "next-intl"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { buttonVariants } from "@/components/ui/button"
import { authErrorKey, type AuthErrorKey } from "@/lib/auth-errors"
import { getSession, isGuest, logout, subscribe } from "@/lib/session"

const noSession = () => null

export function LogoutRow() {
  const t = useTranslations()
  const router = useRouter()
  const session = useSyncExternalStore(subscribe, getSession, noSession)
  const [open, setOpen] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<AuthErrorKey | null>(null)

  async function confirm() {
    setPending(true)
    setError(null)
    try {
      await logout()
      router.replace("/login")
    } catch (cause) {
      setError(authErrorKey(cause))
      setPending(false)
    }
  }

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (pending) return
        setOpen(next)
        if (!next) setError(null)
      }}
    >
      <AlertDialogTrigger asChild>
        <button
          type="button"
          className="flex min-h-[68px] w-full items-center gap-4 px-5 py-3.5 text-start transition-colors duration-150 hover:bg-accent"
        >
          <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-destructive/10 text-destructive">
            <LogOut className="size-5 rtl:-scale-x-100" />
          </span>
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="text-[15px] font-medium text-destructive">{t("settings.logout.label")}</span>
            <span className="text-[13px] text-muted-foreground">{t("settings.logout.sub")}</span>
          </span>
        </button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <span className="flex size-12 items-center justify-center rounded-lg bg-destructive/10 text-destructive">
          <LogOut className="size-6 rtl:-scale-x-100" />
        </span>
        <AlertDialogHeader>
          <AlertDialogTitle>{t("settings.logout.title")}</AlertDialogTitle>
          <AlertDialogDescription>
            {session && isGuest(session.user) ? t("settings.logout.guestBody") : t("settings.logout.body")}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {error && (
          <p role="alert" className="text-[13px] text-destructive">
            {t(`auth.errors.${error}`)}
          </p>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>{t("settings.logout.cancel")}</AlertDialogCancel>
          <AlertDialogAction
            disabled={pending}
            aria-busy={pending}
            className={buttonVariants({ variant: "destructive" })}
            onClick={(event) => {
              event.preventDefault()
              void confirm()
            }}
          >
            {pending && <LoaderCircle aria-hidden className="animate-spin" />}
            {t("settings.logout.confirm")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
