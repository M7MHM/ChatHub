"use client"

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ChangeEvent, type ReactNode } from "react"
import Image from "next/image"
import { useRouter } from "next/navigation"
import { ArrowLeft, Camera, ChevronRight, LoaderCircle, Trash2, Users, X } from "lucide-react"
import { useLocale, useTranslations } from "next-intl"
import { toast } from "sonner"
import { PeoplePicker, SelectedChips } from "@/components/chats/people-picker"
import { Button } from "@/components/ui/button"
import { Dialog, DialogClose, DialogContent, DialogOverlay, DialogPortal, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { useDesktop } from "@/hooks/use-desktop"
import {
  GROUP_MAX_INITIAL_MEMBERS,
  GROUP_TITLE_MAX_LENGTH,
  useCreateDirect,
  useCreateGroup,
} from "@/hooks/use-groups"
import { MAX_FILE_BYTES, PHOTO_ACCEPT, checkImage } from "@/lib/attachments"
import { groupErrorKey } from "@/lib/chat-errors"
import { formatFileSize } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { UserSummary } from "@/types/api"

type Step = "direct" | "members" | "details"

const NewChatContext = createContext<() => void>(() => {})

export function useNewChat() {
  return useContext(NewChatContext)
}

export function NewChatProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const show = useCallback(() => setOpen(true), [])

  return (
    <NewChatContext value={show}>
      {children}
      <NewChatDialog open={open} onOpenChange={setOpen} />
    </NewChatContext>
  )
}

export function PanelShell({
  open,
  onOpenChange,
  title,
  onBack,
  children,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  onBack?: () => void
  children: ReactNode
}) {
  const t = useTranslations("newChat")
  const desktop = useDesktop()

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogPortal>
        <DialogOverlay className="bg-backdrop backdrop-blur-sm" />
        <DialogContent
          aria-describedby={undefined}
          className={cn(
            "flex flex-col bg-header text-foreground data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0 motion-reduce:animate-none",
            desktop
              ? "inset-0 m-auto h-[min(640px,calc(100dvh-4rem))] w-[calc(100%-2rem)] max-w-[440px] rounded-[22px] shadow-dialog data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95"
              : "inset-0 h-dvh pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] data-[state=open]:slide-in-from-bottom-8",
          )}
        >
          <div className="flex shrink-0 items-center gap-2 px-3 pt-3 pb-3 md:px-4 md:pt-4">
            {onBack && (
              <Button variant="ghost" size="icon" aria-label={t("back")} onClick={onBack}>
                <ArrowLeft className="rtl:-scale-x-100" />
              </Button>
            )}
            <DialogTitle className={cn("min-w-0 flex-1 truncate text-lg font-bold", !onBack && "ps-1")}>
              {title}
            </DialogTitle>
            <DialogClose asChild>
              <Button variant="ghost" size="icon" aria-label={t("close")}>
                <X />
              </Button>
            </DialogClose>
          </div>
          {children}
        </DialogContent>
      </DialogPortal>
    </Dialog>
  )
}

function NewChatDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const t = useTranslations()
  const [step, setStep] = useState<Step>("direct")
  const [members, setMembers] = useState<UserSummary[]>([])

  function change(next: boolean) {
    onOpenChange(next)
    if (!next) {
      setStep("direct")
      setMembers([])
    }
  }

  const title = step === "direct" ? t("newChat.title") : step === "members" ? t("newGroup.membersTitle") : t("newGroup.detailsTitle")
  const back = step === "members" ? () => setStep("direct") : step === "details" ? () => setStep("members") : undefined

  return (
    <PanelShell open={open} onOpenChange={change} title={title} onBack={back}>
      {step === "direct" && <DirectStep onNewGroup={() => setStep("members")} onDone={() => change(false)} />}
      {step === "members" && (
        <MembersStep members={members} onChange={setMembers} onNext={() => setStep("details")} />
      )}
      {step === "details" && <DetailsStep members={members} onDone={() => change(false)} />}
    </PanelShell>
  )
}

function DirectStep({ onNewGroup, onDone }: { onNewGroup: () => void; onDone: () => void }) {
  const t = useTranslations()
  const router = useRouter()
  const createDirect = useCreateDirect()
  const busyId = createDirect.isPending ? createDirect.variables : null

  function pick(user: UserSummary) {
    if (createDirect.isPending) return
    createDirect.mutate(user.id, {
      onSuccess: ({ conversationId }) => {
        onDone()
        router.push(`/chats/${conversationId}`)
      },
      onError: (error) => toast.error(t(`groupErrors.${groupErrorKey(error)}`)),
    })
  }

  return (
    <PeoplePicker
      onPick={pick}
      busyId={busyId}
      disabled={createDirect.isPending}
      top={
        <button
          type="button"
          onClick={onNewGroup}
          className="mb-1 flex w-full items-center gap-3.5 rounded-2xl p-3 text-start transition-colors duration-150 hover:bg-accent"
        >
          <span className="flex size-[42px] shrink-0 items-center justify-center rounded-full bg-brand-soft text-brand-text">
            <Users aria-hidden className="size-5" />
          </span>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="text-[15px] font-semibold">{t("newChat.newGroup")}</span>
            <span className="truncate text-[13px]/5 text-muted-foreground">{t("newChat.newGroupSub")}</span>
          </span>
          <ChevronRight aria-hidden className="size-5 shrink-0 text-muted-foreground rtl:-scale-x-100" />
        </button>
      }
    />
  )
}

function MembersStep({
  members,
  onChange,
  onNext,
}: {
  members: UserSummary[]
  onChange: (members: UserSummary[]) => void
  onNext: () => void
}) {
  const t = useTranslations("newGroup")
  const selectedIds = new Set(members.map((member) => member.id))

  function toggle(user: UserSummary) {
    if (selectedIds.has(user.id)) {
      onChange(members.filter((member) => member.id !== user.id))
      return
    }
    if (members.length >= GROUP_MAX_INITIAL_MEMBERS) {
      toast.error(t("tooMany", { max: GROUP_MAX_INITIAL_MEMBERS }))
      return
    }
    onChange([...members, user])
  }

  return (
    <>
      <SelectedChips users={members} onRemove={toggle} />
      <PeoplePicker multi selectedIds={selectedIds} onPick={toggle} />
      <div className="flex shrink-0 items-center justify-between gap-3 border-t px-4 py-3">
        <p className="min-w-0 truncate text-[13px] text-muted-foreground">{t("selected", { count: members.length })}</p>
        <Button onClick={onNext}>
          {t("next")}
          <ChevronRight aria-hidden className="rtl:-scale-x-100" />
        </Button>
      </div>
    </>
  )
}

function useImagePick(onProblem: (message: string) => void) {
  const t = useTranslations("newGroup.photoErrors")
  const locale = useLocale()
  const [image, setImage] = useState<File | null>(null)
  const [preview, setPreview] = useState<string | null>(null)

  useEffect(() => {
    if (!preview) return
    return () => URL.revokeObjectURL(preview)
  }, [preview])

  function onPicked(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ""
    if (!file) return
    const checked = checkImage(file)
    if (typeof checked === "string") {
      onProblem(t(checked, { max: formatFileSize(MAX_FILE_BYTES, locale) }))
      return
    }
    setImage(checked)
    setPreview(URL.createObjectURL(checked))
  }

  function clear() {
    setImage(null)
    setPreview(null)
  }

  return { image, preview, onPicked, clear }
}

function DetailsStep({ members, onDone }: { members: UserSummary[]; onDone: () => void }) {
  const t = useTranslations()
  const locale = useLocale()
  const router = useRouter()
  const createGroup = useCreateGroup()
  const [title, setTitle] = useState("")
  const [error, setError] = useState<string | null>(null)
  const picker = useRef<HTMLInputElement>(null)
  const photo = useImagePick((message) => toast.error(message))
  const pending = createGroup.isPending

  function submit() {
    const trimmed = title.trim()
    if (!trimmed) {
      setError(t("newGroup.nameRequired"))
      return
    }
    if (trimmed.length > GROUP_TITLE_MAX_LENGTH) {
      setError(t("newGroup.nameTooLong", { max: GROUP_TITLE_MAX_LENGTH }))
      return
    }
    setError(null)
    createGroup.mutate(
      { title: trimmed, image: photo.image, memberIds: members.map((member) => member.id) },
      {
        onSuccess: ({ conversationId }) => {
          onDone()
          router.push(`/chats/${conversationId}`)
        },
        onError: (failure) => {
          const key = groupErrorKey(failure)
          if (key === "titleInvalid") setError(t("newGroup.nameRequired"))
          else toast.error(t(`groupErrors.${key}`))
        },
      },
    )
  }

  return (
    <form
      // Chrome on iOS autofill adds a __gcruniqueid attribute before React hydrates.
      suppressHydrationWarning
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        submit()
      }}
      className="flex min-h-0 flex-1 flex-col"
    >
      <div className="flex min-h-0 flex-1 flex-col items-center gap-6 overflow-y-auto px-5 pt-4 pb-6 scrollbar-thin">
        <div className="flex flex-col items-center gap-2">
          <button
            type="button"
            onClick={() => picker.current?.click()}
            disabled={pending}
            aria-label={photo.preview ? t("newGroup.changePhoto") : t("newGroup.addPhoto")}
            className="relative flex size-24 items-center justify-center overflow-hidden rounded-full bg-brand-soft text-brand-text transition-colors duration-150 hover:bg-primary/20"
          >
            {photo.preview ? (
              <Image src={photo.preview} alt="" fill unoptimized className="object-cover" />
            ) : (
              <Camera aria-hidden className="size-8" />
            )}
          </button>
          {photo.preview ? (
            <Button type="button" variant="ghost" onClick={photo.clear} disabled={pending} className="h-8 px-3 text-[13px] text-destructive">
              <Trash2 aria-hidden className="size-4" />
              {t("newGroup.removePhoto")}
            </Button>
          ) : (
            <p className="text-center text-[13px] text-muted-foreground">
              {t("newGroup.photoHint", { max: formatFileSize(MAX_FILE_BYTES, locale) })}
            </p>
          )}
          <input ref={picker} type="file" accept={PHOTO_ACCEPT} hidden onChange={photo.onPicked} />
        </div>

        <div className="flex w-full flex-col gap-1.5">
          <label htmlFor="group-title" className="text-[13px] font-semibold">
            {t("newGroup.name")}
          </label>
          <Input
            id="group-title"
            dir="auto"
            autoFocus
            autoComplete="off"
            value={title}
            maxLength={GROUP_TITLE_MAX_LENGTH}
            disabled={pending}
            aria-invalid={error !== null}
            aria-describedby="group-title-hint"
            onChange={(event) => {
              setTitle(event.target.value)
              if (error) setError(null)
            }}
            placeholder={t("newGroup.namePlaceholder")}
            className="h-12 rounded-xl bg-field px-4 text-base focus-visible:border-primary focus-visible:ring-4 focus-visible:ring-brand-soft md:text-[15px] dark:bg-field"
          />
          <div id="group-title-hint" className="flex items-start justify-between gap-3 text-[13px]">
            <p className={error ? "text-destructive" : "text-muted-foreground"} role={error ? "alert" : undefined}>
              {error ?? t("newGroup.membersCount", { count: members.length })}
            </p>
            <span className="shrink-0 text-muted-foreground tabular-nums" dir="ltr">
              {title.length}/{GROUP_TITLE_MAX_LENGTH}
            </span>
          </div>
        </div>
      </div>
      <div className="flex shrink-0 justify-end border-t px-4 py-3">
        <Button type="submit" disabled={pending} className="min-w-32">
          {pending && <LoaderCircle aria-hidden className="animate-spin motion-reduce:animate-none" />}
          {t("newGroup.create")}
        </Button>
      </div>
    </form>
  )
}
