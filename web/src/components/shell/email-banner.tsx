"use client"

import { useState } from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { LoaderCircle, MailWarning, X } from "lucide-react"
import { useTranslations } from "next-intl"
import { toast } from "sonner"
import { meKey, useMe } from "@/hooks/use-me"
import { verificationErrorKey } from "@/lib/account-errors"
import { api } from "@/lib/api"

const DISMISS_KEY = "chathub-verify-banner-dismissed"

function readDismissed() {
  try {
    return typeof window !== "undefined" && sessionStorage.getItem(DISMISS_KEY) === "1"
  } catch {
    return false
  }
}

function rememberDismissed() {
  try {
    sessionStorage.setItem(DISMISS_KEY, "1")
  } catch {
    return
  }
}

export function EmailBanner() {
  const t = useTranslations("verifyBanner")
  const queryClient = useQueryClient()
  const { data: me } = useMe({ refetchOnFocus: true })
  const [dismissed, setDismissed] = useState(readDismissed)
  const resend = useMutation({
    mutationFn: () => api<unknown>("/api/auth/email-verification", { method: "POST" }),
  })

  if (!me || me.isGuest || !me.email || me.emailVerified || dismissed) return null

  function send() {
    resend.mutate(undefined, {
      onSuccess: () => toast.success(t("sent")),
      onError: (error) => {
        const key = verificationErrorKey(error)
        if (key === "alreadyVerified" || key === "noEmail") void queryClient.invalidateQueries({ queryKey: meKey, exact: true })
        toast.error(t(`errors.${key}`))
      },
    })
  }

  return (
    <div
      role="status"
      className="flex shrink-0 items-center gap-2 border-b border-avatar-3/25 bg-avatar-3/12 py-1.5 ps-4 pe-1.5 text-[13px] font-medium"
    >
      <MailWarning aria-hidden className="size-4 shrink-0 text-avatar-3" />
      <span className="min-w-0 flex-1">{t("text")}</span>
      <button
        type="button"
        onClick={send}
        disabled={resend.isPending}
        aria-busy={resend.isPending}
        className="flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2.5 font-semibold text-brand-text transition-colors duration-150 hover:bg-accent disabled:opacity-60"
      >
        {resend.isPending && <LoaderCircle aria-hidden className="size-3.5 animate-spin motion-reduce:animate-none" />}
        {t("resend")}
      </button>
      <button
        type="button"
        onClick={() => {
          rememberDismissed()
          setDismissed(true)
        }}
        aria-label={t("dismiss")}
        className="flex size-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors duration-150 hover:bg-accent hover:text-foreground"
      >
        <X aria-hidden className="size-4" />
      </button>
    </div>
  )
}
