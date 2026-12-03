"use client"

import { useRef, useState, type ChangeEvent } from "react"
import {
  AtSign,
  BadgeCheck,
  Camera,
  CircleAlert,
  CloudOff,
  Info,
  LoaderCircle,
  Mail,
  Phone,
  Trash2,
  X,
} from "lucide-react"
import { useLocale, useTranslations } from "next-intl"
import { toast } from "sonner"
import { SettingsRow, SettingsSection } from "@/components/settings/settings-ui"
import { UserAvatar } from "@/components/user-avatar"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import {
  BIO_MAX_LENGTH,
  DISPLAY_NAME_MAX_LENGTH,
  USERNAME_MAX_LENGTH,
  USERNAME_MIN_LENGTH,
  useChangeUsername,
  useUpdateProfile,
  useUsernameAvailability,
} from "@/hooks/use-account"
import { useMe } from "@/hooks/use-me"
import { useNow } from "@/hooks/use-now"
import { profileErrorKey, usernameErrorKey, type UsernameErrorKey } from "@/lib/account-errors"
import { MAX_FILE_BYTES, PHOTO_ACCEPT, checkImage } from "@/lib/attachments"
import { formatDate, formatFileSize, formatTime } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { MeResponse } from "@/types/api"

const fieldClass =
  "rounded-xl border-input bg-field px-4 text-base focus-visible:border-primary focus-visible:ring-4 focus-visible:ring-brand-soft aria-invalid:border-destructive aria-invalid:ring-4 aria-invalid:ring-destructive/15 md:text-[15px] dark:bg-field"

function Counter({ value, max }: { value: number; max: number }) {
  return (
    <span dir="ltr" className={cn("shrink-0 text-[13px] tabular-nums", value > max ? "text-destructive" : "text-muted-foreground")}>
      {value}/{max}
    </span>
  )
}

function Hero({ me }: { me: MeResponse }) {
  const t = useTranslations("profile")
  const locale = useLocale()
  const update = useUpdateProfile()
  const picker = useRef<HTMLInputElement>(null)
  const busy = update.isPending

  function save(change: Parameters<typeof update.mutate>[0], previewUrl?: string) {
    update.mutate(change, {
      onSuccess: () => toast.success(t("photo.saved")),
      onError: (error) => toast.error(t(`errors.${profileErrorKey(error)}`)),
      onSettled: () => {
        if (previewUrl) URL.revokeObjectURL(previewUrl)
      },
    })
  }

  function onPicked(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ""
    if (!file) return
    const checked = checkImage(file)
    if (typeof checked === "string") {
      toast.error(t(`photo.errors.${checked}`, { max: formatFileSize(MAX_FILE_BYTES, locale) }))
      return
    }
    const previewUrl = URL.createObjectURL(checked)
    save({ displayName: me.displayName, bio: me.bio, avatar: { file: checked, previewUrl } }, previewUrl)
  }

  return (
    <Card className="gap-0 rounded-3xl border py-0 ring-0">
      <div aria-hidden className="h-28 bg-brand-hero md:h-36" />
      <div className="flex flex-col items-center gap-1 px-5 pb-6 text-center">
        <div className="relative -mt-[62px]">
          <UserAvatar
            id={me.id}
            name={me.displayName}
            src={me.avatarUrl}
            className="size-[116px] ring-4 ring-card [&_[data-slot=avatar-fallback]]:text-4xl"
          />
          {busy && (
            <span className="absolute inset-0 flex items-center justify-center rounded-full bg-black/45 text-white">
              <LoaderCircle aria-hidden className="size-8 animate-spin motion-reduce:animate-none" />
            </span>
          )}
          <button
            type="button"
            onClick={() => picker.current?.click()}
            disabled={busy}
            aria-label={t("photo.change")}
            className="absolute end-1 bottom-1 flex size-10 items-center justify-center rounded-full bg-primary text-primary-foreground ring-4 ring-card transition-[background-color,scale] duration-150 hover:bg-brand-strong active:scale-[.94] disabled:opacity-60"
          >
            <Camera aria-hidden className="size-[18px]" />
          </button>
          <input ref={picker} type="file" accept={PHOTO_ACCEPT} hidden onChange={onPicked} />
        </div>
        <h2 dir="auto" className="mt-3 max-w-full text-xl font-bold tracking-[-0.02em] break-words rtl:tracking-normal">
          {me.displayName}
        </h2>
        {!me.isGuest && (
          <p className="text-[15px] text-muted-foreground">
            <bdi dir="ltr">@{me.username}</bdi>
          </p>
        )}
        <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
          <Button variant="outline" onClick={() => picker.current?.click()} disabled={busy} className="h-9 px-3.5">
            <Camera aria-hidden className="size-4" />
            {t("photo.change")}
          </Button>
          {me.avatarUrl && (
            <Button
              variant="ghost"
              onClick={() => save({ displayName: me.displayName, bio: me.bio, removeAvatar: true })}
              disabled={busy}
              className="h-9 px-3.5 text-destructive hover:text-destructive"
            >
              <Trash2 aria-hidden className="size-4" />
              {t("photo.remove")}
            </Button>
          )}
        </div>
        <p className="mt-1 text-[13px] text-muted-foreground">
          {t("photo.hint", { max: formatFileSize(MAX_FILE_BYTES, locale) })}
        </p>
      </div>
    </Card>
  )
}

function DetailsForm({ me }: { me: MeResponse }) {
  const t = useTranslations("profile")
  const update = useUpdateProfile()
  const [draft, setDraft] = useState<{ name: string; bio: string } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const name = draft?.name ?? me.displayName
  const bio = draft?.bio ?? me.bio ?? ""
  const trimmedName = name.trim()
  const trimmedBio = bio.trim()
  const changed = trimmedName !== me.displayName || trimmedBio !== (me.bio ?? "")
  const nameProblem = trimmedName === "" ? t("details.nameRequired") : name.length > DISPLAY_NAME_MAX_LENGTH ? t("details.nameTooLong", { max: DISPLAY_NAME_MAX_LENGTH }) : null
  const valid = nameProblem === null && bio.length <= BIO_MAX_LENGTH

  function edit(change: Partial<{ name: string; bio: string }>) {
    setDraft({ name, bio, ...change })
    if (error) setError(null)
  }

  function submit() {
    if (!changed || !valid || update.isPending) return
    update.mutate(
      { displayName: trimmedName, bio: trimmedBio || null },
      {
        onSuccess: () => {
          setDraft(null)
          toast.success(t("details.saved"))
        },
        onError: (failure) => setError(t(`errors.${profileErrorKey(failure)}`)),
      },
    )
  }

  return (
    <SettingsSection title={t("details.title")}>
      <form
        // Chrome on iOS autofill adds a __gcruniqueid attribute before React hydrates.
        suppressHydrationWarning
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          submit()
        }}
        className="flex flex-col gap-4 p-5"
      >
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-3">
            <label htmlFor="display-name" className="text-[13px] font-semibold">
              {t("details.name")}
            </label>
            <Counter value={name.length} max={DISPLAY_NAME_MAX_LENGTH} />
          </div>
          <Input
            id="display-name"
            dir="auto"
            autoComplete="name"
            value={name}
            maxLength={DISPLAY_NAME_MAX_LENGTH}
            aria-invalid={draft !== null && nameProblem !== null ? true : undefined}
            aria-describedby={nameProblem && draft ? "display-name-error" : undefined}
            onChange={(event) => edit({ name: event.target.value })}
            className={cn(fieldClass, "h-12")}
          />
          {draft && nameProblem && (
            <p id="display-name-error" className="text-[13px] text-destructive">
              {nameProblem}
            </p>
          )}
        </div>
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-3">
            <label htmlFor="bio" className="text-[13px] font-semibold">
              {t("details.bio")}
            </label>
            <Counter value={bio.length} max={BIO_MAX_LENGTH} />
          </div>
          <textarea
            id="bio"
            dir="auto"
            rows={4}
            value={bio}
            maxLength={BIO_MAX_LENGTH}
            placeholder={t("details.bioPlaceholder")}
            onChange={(event) => edit({ bio: event.target.value })}
            className={cn(
              fieldClass,
              "min-h-28 w-full resize-y border py-3 leading-relaxed transition-colors outline-none placeholder:text-muted-foreground",
            )}
          />
        </div>
        {error && (
          <p role="alert" className="text-[13px] text-destructive">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2">
          {draft && changed && (
            <Button type="button" variant="ghost" disabled={update.isPending} onClick={() => setDraft(null)}>
              {t("details.reset")}
            </Button>
          )}
          <Button type="submit" disabled={!changed || !valid || update.isPending} aria-busy={update.isPending} className="min-w-24">
            {update.isPending && <LoaderCircle aria-hidden className="animate-spin motion-reduce:animate-none" />}
            {t("details.save")}
          </Button>
        </div>
      </form>
    </SettingsSection>
  )
}

function UsernameEditor({ me, onClose }: { me: MeResponse; onClose: () => void }) {
  const t = useTranslations("profile.username")
  const [input, setInput] = useState(me.username)
  const [failure, setFailure] = useState<UsernameErrorKey | null>(null)
  const availability = useUsernameAvailability(input, me.username)
  const change = useChangeUsername()
  const typed = input.trim().toLowerCase()
  const same = typed === me.username
  const result = availability.settled ? availability.data : undefined
  const canSave = !same && result?.available === true && !change.isPending

  let status: { tone: "muted" | "ok" | "error"; text: string; busy?: boolean }
  if (failure) status = { tone: "error", text: t(`errors.${failure}`) }
  else if (!typed) status = { tone: "muted", text: t("rules", { min: USERNAME_MIN_LENGTH, max: USERNAME_MAX_LENGTH }) }
  else if (same) status = { tone: "muted", text: t("current") }
  else if (availability.isError && !availability.isFetching) status = { tone: "error", text: t("errors.network") }
  else if (!result) status = { tone: "muted", text: t("checking"), busy: true }
  else if (result.available) status = { tone: "ok", text: t("available", { username: result.username }) }
  else status = { tone: "error", text: t(`errors.${result.reason ?? "invalid"}`) }

  function save() {
    if (!canSave) return
    change.mutate(typed, {
      onSuccess: ({ username }) => {
        toast.success(t("changed", { username }))
        onClose()
      },
      onError: (error) => setFailure(usernameErrorKey(error)),
    })
  }

  return (
    <form
      // Chrome on iOS autofill adds a __gcruniqueid attribute before React hydrates.
      suppressHydrationWarning
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        save()
      }}
      className="flex flex-col gap-2 px-5 pt-1 pb-5"
    >
      <label htmlFor="username" className="sr-only">
        {t("label")}
      </label>
      <div className="relative" dir="ltr">
        <AtSign
          aria-hidden
          className="pointer-events-none absolute start-4 top-1/2 size-[18px] -translate-y-1/2 text-muted-foreground"
        />
        <Input
          id="username"
          autoFocus
          autoCapitalize="none"
          autoCorrect="off"
          autoComplete="off"
          spellCheck={false}
          value={input}
          maxLength={USERNAME_MAX_LENGTH}
          disabled={change.isPending}
          aria-invalid={status.tone === "error" || undefined}
          aria-describedby="username-status"
          onChange={(event) => {
            setInput(event.target.value)
            if (failure) setFailure(null)
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") onClose()
          }}
          className={cn(fieldClass, "h-12 ps-[46px] lowercase")}
        />
      </div>
      <p
        id="username-status"
        aria-live="polite"
        className={cn(
          "flex items-center gap-1.5 text-[13px]",
          status.tone === "ok" ? "text-online" : status.tone === "error" ? "text-destructive" : "text-muted-foreground",
        )}
      >
        {status.busy && <LoaderCircle aria-hidden className="size-3.5 shrink-0 animate-spin motion-reduce:animate-none" />}
        {status.tone === "ok" && <BadgeCheck aria-hidden className="size-4 shrink-0" />}
        {status.tone === "error" && <CircleAlert aria-hidden className="size-4 shrink-0" />}
        <span>{status.text}</span>
      </p>
      <p className="text-[13px] text-muted-foreground">{t("cooldownHint")}</p>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onClose} disabled={change.isPending}>
          <X aria-hidden className="size-4" />
          {t("cancel")}
        </Button>
        <Button type="submit" disabled={!canSave} aria-busy={change.isPending} className="min-w-24">
          {change.isPending && <LoaderCircle aria-hidden className="animate-spin motion-reduce:animate-none" />}
          {t("save")}
        </Button>
      </div>
    </form>
  )
}

function UsernameSection({ me }: { me: MeResponse }) {
  const t = useTranslations("profile.username")
  const locale = useLocale()
  const now = useNow()
  const [editing, setEditing] = useState(false)
  const nextAt = me.usernameChangeAvailableAtUtc ? new Date(me.usernameChangeAvailableAtUtc) : null
  const locked = now > 0 && nextAt !== null && nextAt.getTime() > now
  const nextLabel = nextAt ? t("nextChange", { date: formatDate(nextAt, locale), time: formatTime(nextAt, locale) }) : null

  return (
    <SettingsSection title={t("title")}>
      <SettingsRow
        icon={AtSign}
        label={<bdi dir="ltr">@{me.username}</bdi>}
        sub={locked ? nextLabel : t("sub")}
        trailing={
          !editing && (
            <Button variant="outline" onClick={() => setEditing(true)} disabled={locked} className="h-9 shrink-0 px-3.5">
              {t("change")}
            </Button>
          )
        }
      />
      {editing && !locked && <UsernameEditor me={me} onClose={() => setEditing(false)} />}
    </SettingsSection>
  )
}

function ContactSection({ me }: { me: MeResponse }) {
  const t = useTranslations("profile.contact")

  return (
    <SettingsSection title={t("title")}>
      <SettingsRow
        icon={Mail}
        label={t("email")}
        sub={me.email ? <bdi dir="ltr">{me.email}</bdi> : t("none")}
        trailing={
          me.email && (
            <span
              className={cn(
                "shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold",
                me.emailVerified ? "bg-online/15 text-online" : "bg-destructive/10 text-destructive",
              )}
            >
              {me.emailVerified ? t("verified") : t("unverified")}
            </span>
          )
        }
      />
      <SettingsRow
        icon={Phone}
        label={t("phone")}
        sub={me.phoneNumber ? <bdi dir="ltr">{me.phoneNumber}</bdi> : t("none")}
      />
      <p className="px-5 py-3 text-[13px] text-muted-foreground">{t("readOnly")}</p>
    </SettingsSection>
  )
}

function GuestNote() {
  const t = useTranslations("profile.guest")
  return (
    <div className="flex items-start gap-3 rounded-3xl border bg-brand-soft p-4 text-brand-text">
      <Info aria-hidden className="mt-0.5 size-5 shrink-0" />
      <div className="flex flex-col gap-0.5">
        <p className="text-[15px] font-semibold">{t("title")}</p>
        <p className="text-[13px] text-foreground/80">{t("body")}</p>
      </div>
    </div>
  )
}

function ProfileSkeleton() {
  return (
    <div aria-hidden className="flex flex-col gap-8">
      <Card className="gap-0 rounded-3xl border py-0 ring-0">
        <Skeleton className="h-28 rounded-none md:h-36" />
        <div className="flex flex-col items-center gap-3 pb-6">
          <Skeleton className="-mt-[58px] size-[116px] rounded-full ring-4 ring-card" />
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-4 w-24" />
        </div>
      </Card>
      <div className="flex flex-col gap-3">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-48 rounded-3xl" />
      </div>
    </div>
  )
}

export function ProfileView() {
  const t = useTranslations("profile")
  const me = useMe()

  if (me.isPending) return <ProfileSkeleton />
  if (me.isError) {
    return (
      <div role="alert" className="flex flex-col items-center gap-3 px-6 py-12 text-center">
        <span className="flex size-12 items-center justify-center rounded-lg bg-destructive/10 text-destructive">
          <CloudOff className="size-6" />
        </span>
        <p className="text-sm text-muted-foreground">{t("loadError")}</p>
        <Button variant="outline" onClick={() => void me.refetch()}>
          {t("retry")}
        </Button>
      </div>
    )
  }

  const data = me.data
  return (
    <div className="flex flex-col gap-8">
      <Hero me={data} />
      {data.isGuest && <GuestNote />}
      <DetailsForm me={data} />
      {!data.isGuest && <UsernameSection me={data} />}
      {!data.isGuest && <ContactSection me={data} />}
    </div>
  )
}
