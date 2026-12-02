"use client"

import { useRef, useState, type ChangeEvent, type ReactNode } from "react"
import { useRouter } from "next/navigation"
import {
  Camera,
  Check,
  Crown,
  EllipsisVertical,
  LoaderCircle,
  LogOut,
  Pencil,
  ShieldCheck,
  ShieldOff,
  Trash2,
  UserMinus,
  UserPlus,
  X,
  type LucideIcon,
} from "lucide-react"
import { useLocale, useTranslations } from "next-intl"
import { toast } from "sonner"
import { PanelShell } from "@/components/chats/new-chat"
import { PeoplePicker, SelectedChips } from "@/components/chats/people-picker"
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
import { Dialog, DialogClose, DialogContent, DialogOverlay, DialogPortal, DialogTitle } from "@/components/ui/dialog"
import { Drawer, DrawerClose, DrawerContent, DrawerTitle, DrawerTrigger } from "@/components/ui/drawer"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { useUserProfile } from "@/hooks/use-chat-settings"
import { useDesktop, useWide } from "@/hooks/use-desktop"
import { GROUP_TITLE_MAX_LENGTH, useGroupActions } from "@/hooks/use-groups"
import { MAX_FILE_BYTES, PHOTO_ACCEPT, checkImage } from "@/lib/attachments"
import { groupErrorKey } from "@/lib/chat-errors"
import { daysBetween, formatDate, formatFileSize, formatTime } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { ConversationDetailsResponse, ConversationMemberResponse, GroupRole, UserSummary } from "@/types/api"

type MemberAction = "makeAdmin" | "removeAdmin" | "transfer" | "remove"

const rank: Record<GroupRole, number> = { Member: 0, Admin: 1, Owner: 2 }

const actionIcons: Record<MemberAction, LucideIcon> = {
  makeAdmin: ShieldCheck,
  removeAdmin: ShieldOff,
  transfer: Crown,
  remove: UserMinus,
}

function actionsFor(myRole: GroupRole, myId: string, member: ConversationMemberResponse): MemberAction[] {
  if (member.user.id === myId) return []
  const actions: MemberAction[] = []
  if (myRole === "Owner") actions.push(member.role === "Admin" ? "removeAdmin" : "makeAdmin", "transfer")
  if (rank[myRole] >= rank.Admin && rank[myRole] > rank[member.role]) actions.push("remove")
  return actions
}

export function usePresenceLabel(user: UserSummary | null, now: number) {
  const t = useTranslations("chat")
  const locale = useLocale()
  if (!user) return null
  if (user.isOnline) return t("online")
  if (!user.lastSeenUtc || now <= 0) return null
  const seen = new Date(user.lastSeenUtc)
  const days = daysBetween(seen, new Date(now))
  if (days <= 0) return t("lastSeenToday", { time: formatTime(seen, locale) })
  if (days === 1) return t("lastSeenYesterday", { time: formatTime(seen, locale) })
  return t("lastSeenDate", { date: formatDate(seen, locale) })
}

function SectionTitle({ children }: { children: ReactNode }) {
  return (
    <h3 className="px-5 pt-5 pb-2 text-xs font-semibold tracking-[.08em] text-muted-foreground uppercase rtl:text-[13px] rtl:tracking-normal rtl:normal-case">
      {children}
    </h3>
  )
}

function RoleBadge({ role }: { role: GroupRole }) {
  const t = useTranslations("chatInfo")
  if (role === "Member") return null
  return (
    <span className="shrink-0 rounded-full bg-brand-soft px-2 py-0.5 text-[11px] font-semibold text-brand-text">
      {role === "Owner" ? t("owner") : t("admin")}
    </span>
  )
}

function MemberMenu({
  name,
  actions,
  onChoose,
}: {
  name: string
  actions: MemberAction[]
  onChoose: (action: MemberAction) => void
}) {
  const t = useTranslations("chatInfo")
  const desktop = useDesktop()
  const chosen = useRef<MemberAction | null>(null)

  function run(event: Event) {
    const next = chosen.current
    chosen.current = null
    if (!next) return
    event.preventDefault()
    onChoose(next)
  }

  const trigger = (
    <Button variant="ghost" size="icon" aria-label={t("memberActions", { name })} className="shrink-0">
      <EllipsisVertical />
    </Button>
  )

  if (desktop) {
    return (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>{trigger}</DropdownMenuTrigger>
        <DropdownMenuContent align="end" onCloseAutoFocus={run}>
          {actions.map((action) => {
            const Icon = actionIcons[action]
            return (
              <DropdownMenuItem
                key={action}
                variant={action === "remove" ? "destructive" : "default"}
                onSelect={() => {
                  chosen.current = action
                }}
              >
                <Icon aria-hidden />
                {t(`actions.${action}`)}
              </DropdownMenuItem>
            )
          })}
        </DropdownMenuContent>
      </DropdownMenu>
    )
  }

  return (
    <Drawer>
      <DrawerTrigger asChild>{trigger}</DrawerTrigger>
      <DrawerContent aria-describedby={undefined} onCloseAutoFocus={run}>
        <DrawerTitle className="truncate px-6 pb-2 text-start">
          <bdi>{name}</bdi>
        </DrawerTitle>
        <div className="flex flex-col px-2 pb-1">
          {actions.map((action) => {
            const Icon = actionIcons[action]
            const danger = action === "remove"
            return (
              <DrawerClose key={action} asChild>
                <button
                  type="button"
                  onClick={() => {
                    chosen.current = action
                  }}
                  className={cn(
                    "flex min-h-12 items-center gap-4 rounded-xl px-4 text-start text-[15px] font-medium transition-colors duration-150 hover:bg-accent active:bg-accent",
                    danger && "text-destructive",
                  )}
                >
                  <Icon
                    aria-hidden
                    className={cn("size-5 shrink-0", danger ? "text-destructive" : "text-muted-foreground")}
                  />
                  {t(`actions.${action}`)}
                </button>
              </DrawerClose>
            )
          })}
        </div>
      </DrawerContent>
    </Drawer>
  )
}

function TitleEditor({ initial, pending, onSave, onCancel }: {
  initial: string
  pending: boolean
  onSave: (title: string) => void
  onCancel: () => void
}) {
  const t = useTranslations()
  const [value, setValue] = useState(initial)
  const [error, setError] = useState<string | null>(null)

  function submit() {
    const trimmed = value.trim()
    if (!trimmed) {
      setError(t("newGroup.nameRequired"))
      return
    }
    if (trimmed === initial) {
      onCancel()
      return
    }
    onSave(trimmed)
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
      className="flex w-full flex-col gap-1.5"
    >
      <div className="flex items-center gap-1.5">
        <Input
          dir="auto"
          autoFocus
          value={value}
          maxLength={GROUP_TITLE_MAX_LENGTH}
          disabled={pending}
          aria-label={t("newGroup.name")}
          aria-invalid={error !== null}
          onChange={(event) => {
            setValue(event.target.value)
            if (error) setError(null)
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.stopPropagation()
              onCancel()
            }
          }}
          className="h-11 flex-1 rounded-xl bg-field px-3.5 text-base focus-visible:border-primary focus-visible:ring-4 focus-visible:ring-brand-soft md:text-[15px] dark:bg-field"
        />
        <Button type="submit" size="icon" disabled={pending} aria-label={t("chatInfo.save")} className="bg-primary text-primary-foreground hover:bg-brand-strong hover:text-primary-foreground">
          {pending ? <LoaderCircle className="animate-spin motion-reduce:animate-none" /> : <Check />}
        </Button>
        <Button type="button" variant="ghost" size="icon" disabled={pending} aria-label={t("chatInfo.cancel")} onClick={onCancel}>
          <X />
        </Button>
      </div>
      <p className={cn("text-[13px]", error ? "text-destructive" : "text-muted-foreground")} role={error ? "alert" : undefined}>
        {error ?? <span dir="ltr">{value.length}/{GROUP_TITLE_MAX_LENGTH}</span>}
      </p>
    </form>
  )
}

function AddMembersDialog({
  open,
  onOpenChange,
  conversationId,
  memberIds,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  conversationId: string
  memberIds: ReadonlySet<string>
}) {
  const t = useTranslations()
  const { addMembers } = useGroupActions(conversationId)
  const [picked, setPicked] = useState<UserSummary[]>([])
  const selectedIds = new Set(picked.map((user) => user.id))

  function change(next: boolean) {
    if (!next && addMembers.isPending) return
    onOpenChange(next)
    if (!next) setPicked([])
  }

  function toggle(user: UserSummary) {
    setPicked((current) =>
      current.some((entry) => entry.id === user.id) ? current.filter((entry) => entry.id !== user.id) : [...current, user],
    )
  }

  function submit() {
    addMembers.mutate(
      picked.map((user) => user.id),
      {
        onSuccess: ({ added, error }) => {
          if (added > 0) toast.success(t("chatInfo.toasts.added", { count: added }))
          if (error) toast.error(t(`groupErrors.${groupErrorKey(error)}`))
          else {
            onOpenChange(false)
            setPicked([])
          }
        },
        onError: (error) => toast.error(t(`groupErrors.${groupErrorKey(error)}`)),
      },
    )
  }

  return (
    <PanelShell open={open} onOpenChange={change} title={t("chatInfo.addMembers")}>
      <SelectedChips users={picked} onRemove={toggle} />
      <PeoplePicker multi selectedIds={selectedIds} disabledIds={memberIds} disabled={addMembers.isPending} onPick={toggle} />
      <div className="flex shrink-0 items-center justify-between gap-3 border-t px-4 py-3">
        <p className="min-w-0 truncate text-[13px] text-muted-foreground">{t("newGroup.selected", { count: picked.length })}</p>
        <Button onClick={submit} disabled={picked.length === 0 || addMembers.isPending} className="min-w-24">
          {addMembers.isPending && <LoaderCircle aria-hidden className="animate-spin motion-reduce:animate-none" />}
          {t("chatInfo.addDialog.add")}
        </Button>
      </div>
    </PanelShell>
  )
}

type Confirm = { action: "remove" | "transfer"; member: ConversationMemberResponse }

function GroupInfo({
  details,
  myId,
  now,
  onLeave,
}: {
  details: ConversationDetailsResponse
  myId: string
  now: number
  onLeave: () => void
}) {
  const t = useTranslations()
  const locale = useLocale()
  const actions = useGroupActions(details.id)
  const [editing, setEditing] = useState(false)
  const [adding, setAdding] = useState(false)
  const [confirm, setConfirm] = useState<Confirm | null>(null)
  const [shownConfirm, setShownConfirm] = useState<Confirm | null>(null)
  if (confirm && confirm !== shownConfirm) setShownConfirm(confirm)
  const dialog = confirm ?? shownConfirm
  const picker = useRef<HTMLInputElement>(null)
  const title = details.title ?? ""
  const canEdit = rank[details.myRole] >= rank.Admin
  const memberIds = new Set(details.members.map((member) => member.user.id))
  const savingInfo = actions.updateInfo.isPending

  const members = [...details.members].sort(
    (a, b) =>
      rank[b.role] - rank[a.role] ||
      Number(b.user.id === myId) - Number(a.user.id === myId) ||
      a.user.displayName.localeCompare(b.user.displayName, locale),
  )

  const fail = (error: unknown) => toast.error(t(`groupErrors.${groupErrorKey(error)}`))

  function onPhoto(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ""
    if (!file) return
    const checked = checkImage(file)
    if (typeof checked === "string") {
      toast.error(t(`newGroup.photoErrors.${checked}`, { max: formatFileSize(MAX_FILE_BYTES, locale) }))
      return
    }
    actions.updateInfo.mutate(
      { title, image: checked },
      { onSuccess: () => toast.success(t("chatInfo.toasts.saved")), onError: fail },
    )
  }

  function removePhoto() {
    actions.updateInfo.mutate(
      { title, removeImage: true },
      { onSuccess: () => toast.success(t("chatInfo.toasts.saved")), onError: fail },
    )
  }

  function saveTitle(next: string) {
    actions.updateInfo.mutate(
      { title: next },
      {
        onSuccess: () => {
          setEditing(false)
          toast.success(t("chatInfo.toasts.saved"))
        },
        onError: fail,
      },
    )
  }

  function choose(action: MemberAction, member: ConversationMemberResponse) {
    const name = member.user.displayName
    if (action === "remove" || action === "transfer") {
      setConfirm({ action, member })
      return
    }
    actions.changeRole.mutate(
      { userId: member.user.id, role: action === "makeAdmin" ? "Admin" : "Member" },
      {
        onSuccess: () => toast.success(t(action === "makeAdmin" ? "chatInfo.toasts.madeAdmin" : "chatInfo.toasts.adminRemoved", { name })),
        onError: fail,
      },
    )
  }

  function runConfirm() {
    if (!confirm) return
    const { action, member } = confirm
    const name = member.user.displayName
    if (action === "remove") {
      actions.kick.mutate(member.user.id, {
        onSuccess: () => toast.success(t("chatInfo.toasts.removed", { name })),
        onError: fail,
      })
    } else {
      actions.transfer.mutate(member.user.id, {
        onSuccess: () => toast.success(t("chatInfo.toasts.transferred", { name })),
        onError: fail,
      })
    }
  }

  return (
    <>
      <div className="flex flex-col items-center gap-3 px-5 pt-6 pb-5 text-center">
        <div className="relative">
          <UserAvatar
            id={details.id}
            name={title}
            src={details.imageUrl}
            className="size-24 [&_[data-slot=avatar-fallback]]:text-3xl"
          />
          {savingInfo && (
            <span className="absolute inset-0 flex items-center justify-center rounded-full bg-black/45 text-white">
              <LoaderCircle aria-hidden className="size-7 animate-spin motion-reduce:animate-none" />
            </span>
          )}
          {canEdit && (
            <button
              type="button"
              onClick={() => picker.current?.click()}
              disabled={savingInfo}
              aria-label={t("chatInfo.changePhoto")}
              className="absolute end-0 bottom-0 flex size-9 items-center justify-center rounded-full bg-primary text-primary-foreground ring-4 ring-header transition-[background-color,scale] duration-150 hover:bg-brand-strong active:scale-[.94] disabled:opacity-60"
            >
              <Camera aria-hidden className="size-4" />
            </button>
          )}
          <input ref={picker} type="file" accept={PHOTO_ACCEPT} hidden onChange={onPhoto} />
        </div>
        {canEdit && details.imageUrl && (
          <Button variant="ghost" onClick={removePhoto} disabled={savingInfo} className="h-8 px-3 text-[13px] text-destructive">
            <Trash2 aria-hidden className="size-4" />
            {t("chatInfo.removePhoto")}
          </Button>
        )}
        {editing ? (
          <TitleEditor initial={title} pending={savingInfo} onSave={saveTitle} onCancel={() => setEditing(false)} />
        ) : (
          <div className="flex max-w-full items-center gap-1">
            <h2 dir="auto" className="min-w-0 text-xl font-bold tracking-[-0.02em] break-words rtl:tracking-normal">
              {title}
            </h2>
            {canEdit && (
              <Button variant="ghost" size="icon" aria-label={t("chatInfo.editName")} onClick={() => setEditing(true)}>
                <Pencil className="size-[18px]" />
              </Button>
            )}
          </div>
        )}
        <p className="text-[13px] text-muted-foreground">{t("chat.members", { count: details.members.length })}</p>
      </div>

      <div className="border-t">
        <SectionTitle>{t("chatInfo.membersTitle")}</SectionTitle>
        {canEdit && (
          <button
            type="button"
            onClick={() => setAdding(true)}
            className="mx-2 flex w-[calc(100%-1rem)] items-center gap-3.5 rounded-2xl p-3 text-start transition-colors duration-150 hover:bg-accent"
          >
            <span className="flex size-[42px] shrink-0 items-center justify-center rounded-full bg-brand-soft text-brand-text">
              <UserPlus aria-hidden className="size-5" />
            </span>
            <span className="text-[15px] font-medium text-brand-text">{t("chatInfo.addMembers")}</span>
          </button>
        )}
        <ul className="flex flex-col gap-0.5 px-2 pb-2">
          {members.map((member) => (
            <MemberRow
              key={member.user.id}
              member={member}
              me={member.user.id === myId}
              now={now}
              actions={actionsFor(details.myRole, myId, member)}
              onChoose={(action) => choose(action, member)}
            />
          ))}
        </ul>
      </div>

      <div className="border-t p-2">
        <button
          type="button"
          onClick={onLeave}
          className="flex w-full items-center gap-3.5 rounded-2xl p-3 text-start text-destructive transition-colors duration-150 hover:bg-destructive/10"
        >
          <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-destructive/10">
            <LogOut aria-hidden className="size-5 rtl:-scale-x-100" />
          </span>
          <span className="text-[15px] font-medium">{t("chatInfo.leave")}</span>
        </button>
      </div>

      <AddMembersDialog open={adding} onOpenChange={setAdding} conversationId={details.id} memberIds={memberIds} />

      <AlertDialog
        open={confirm !== null}
        onOpenChange={(open) => {
          if (!open) setConfirm(null)
        }}
      >
        <AlertDialogContent>
          <span
            className={cn(
              "flex size-12 items-center justify-center rounded-lg",
              dialog?.action === "remove" ? "bg-destructive/10 text-destructive" : "bg-brand-soft text-brand-text",
            )}
          >
            {dialog?.action === "transfer" ? <Crown className="size-6" /> : <UserMinus className="size-6" />}
          </span>
          {dialog && (
            <>
              <AlertDialogHeader>
                <AlertDialogTitle>
                  {t.rich(`chatInfo.dialogs.${dialog.action}Title`, {
                    name: dialog.member.user.displayName,
                    bdi: (chunks) => <bdi>{chunks}</bdi>,
                  })}
                </AlertDialogTitle>
                <AlertDialogDescription>{t(`chatInfo.dialogs.${dialog.action}Body`)}</AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>{t("chatInfo.cancel")}</AlertDialogCancel>
                <AlertDialogAction
                  className={dialog.action === "remove" ? buttonVariants({ variant: "destructive" }) : undefined}
                  onClick={runConfirm}
                >
                  {t(`chatInfo.dialogs.${dialog.action}Confirm`)}
                </AlertDialogAction>
              </AlertDialogFooter>
            </>
          )}
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}

function MemberRow({
  member,
  me,
  now,
  actions,
  onChoose,
}: {
  member: ConversationMemberResponse
  me: boolean
  now: number
  actions: MemberAction[]
  onChoose: (action: MemberAction) => void
}) {
  const t = useTranslations()
  const presence = usePresenceLabel(me ? null : member.user, now)
  const user = member.user

  return (
    <li className="flex min-w-0 items-center gap-3.5 rounded-2xl p-3 pe-1.5">
      <UserAvatar
        size="sm"
        id={user.id}
        name={user.displayName}
        src={user.avatarUrl}
        onlineLabel={!me && user.isOnline ? t("chats.online") : undefined}
        dotClassName="ring-sidebar"
      />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="flex min-w-0 items-center gap-2">
          <span dir="auto" className="min-w-0 truncate text-[15px] font-semibold">
            {me ? t("chats.you") : user.displayName}
          </span>
          <RoleBadge role={member.role} />
        </span>
        <span className="truncate text-[13px] text-muted-foreground">
          {user.username ? <bdi dir="ltr">@{user.username}</bdi> : presence}
        </span>
      </span>
      {actions.length > 0 && <MemberMenu name={user.displayName} actions={actions} onChoose={onChoose} />}
    </li>
  )
}

function ContactInfo({ user, now }: { user: UserSummary; now: number }) {
  const t = useTranslations("chatInfo")
  const profile = useUserProfile(user.id)
  const presence = usePresenceLabel(user, now)
  const username = profile.data?.username ?? user.username
  const bio = profile.data?.bio

  return (
    <>
      <div className="flex flex-col items-center gap-2 px-5 pt-6 pb-5 text-center">
        <UserAvatar
          id={user.id}
          name={user.displayName}
          src={user.avatarUrl}
          onlineLabel={user.isOnline ? presence ?? undefined : undefined}
          dotClassName="size-5 ring-4 ring-sidebar"
          className="mb-1 size-24 [&_[data-slot=avatar-fallback]]:text-3xl"
        />
        <h2 dir="auto" className="max-w-full text-xl font-bold tracking-[-0.02em] break-words rtl:tracking-normal">
          {user.displayName}
        </h2>
        {username && (
          <p className="text-[15px] text-muted-foreground">
            <bdi dir="ltr">@{username}</bdi>
          </p>
        )}
        {presence && (
          <p className={cn("flex items-center gap-1.5 text-[13px]", user.isOnline ? "text-brand-text" : "text-muted-foreground")}>
            {user.isOnline && <span aria-hidden className="size-2 shrink-0 rounded-full bg-online" />}
            {presence}
          </p>
        )}
      </div>
      <div className="border-t">
        <SectionTitle>{t("bio")}</SectionTitle>
        <div className="px-5 pb-5">
          {profile.isPending ? (
            <Skeleton className="h-4 w-3/4" />
          ) : bio ? (
            <p dir="auto" className="text-[15px] leading-relaxed break-words whitespace-pre-wrap">
              {bio}
            </p>
          ) : (
            <p className="text-[15px] text-muted-foreground">{t("noBio")}</p>
          )}
        </div>
      </div>
    </>
  )
}

function InfoSkeleton() {
  return (
    <div aria-hidden className="flex flex-col items-center gap-3 px-5 pt-6">
      <Skeleton className="size-24 rounded-full" />
      <Skeleton className="h-5 w-40" />
      <Skeleton className="h-3.5 w-24" />
      <div className="mt-6 flex w-full flex-col gap-4">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="flex items-center gap-3.5">
            <Skeleton className="size-[42px] shrink-0 rounded-full" />
            <Skeleton className="h-3.5 w-1/2" />
          </div>
        ))}
      </div>
    </div>
  )
}

function InfoBody({
  details,
  loadError,
  onRetry,
  otherUser,
  myId,
  now,
  onLeave,
}: {
  details: ConversationDetailsResponse | undefined
  loadError: boolean
  onRetry: () => void
  otherUser: UserSummary | null
  myId: string
  now: number
  onLeave: () => void
}) {
  const t = useTranslations()

  if (otherUser) return <ContactInfo user={otherUser} now={now} />
  if (details?.type === "Group") return <GroupInfo details={details} myId={myId} now={now} onLeave={onLeave} />
  if (loadError) {
    return (
      <div role="alert" className="flex flex-col items-center gap-3 px-6 py-12 text-center">
        <p className="text-sm text-muted-foreground">{t("chatInfo.loadError")}</p>
        <Button variant="outline" onClick={onRetry}>
          {t("common.retry")}
        </Button>
      </div>
    )
  }
  return <InfoSkeleton />
}

export function ChatInfoPanel({
  open,
  onOpenChange,
  isGroup,
  ...body
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  isGroup: boolean
  details: ConversationDetailsResponse | undefined
  loadError: boolean
  onRetry: () => void
  otherUser: UserSummary | null
  myId: string
  now: number
  onLeave: () => void
}) {
  const t = useTranslations("chatInfo")
  const desktop = useDesktop()
  const wide = useWide()
  const title = isGroup ? t("groupTitle") : t("contactTitle")

  const bar = (heading: ReactNode) => (
    <div className="flex min-h-16 shrink-0 items-center gap-2 border-b bg-header px-3 md:min-h-[72px] md:px-4">
      {heading}
      {wide ? (
        <Button variant="ghost" size="icon" aria-label={t("close")} onClick={() => onOpenChange(false)} className="ms-auto">
          <X />
        </Button>
      ) : (
        <DialogClose asChild>
          <Button variant="ghost" size="icon" aria-label={t("close")} className="ms-auto">
            <X />
          </Button>
        </DialogClose>
      )}
    </div>
  )

  if (wide) {
    if (!open) return null
    return (
      <aside aria-label={title} className="flex h-full w-[360px] shrink-0 animate-pop flex-col border-s bg-sidebar motion-reduce:animate-none">
        {bar(<h2 className="min-w-0 truncate text-base font-semibold">{title}</h2>)}
        <div className="min-h-0 flex-1 overflow-y-auto scrollbar-thin">
          <InfoBody {...body} />
        </div>
      </aside>
    )
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogPortal>
        <DialogOverlay className="bg-backdrop backdrop-blur-sm max-md:hidden" />
        <DialogContent
          aria-describedby={undefined}
          className={cn(
            "flex flex-col bg-sidebar text-foreground data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:slide-out-to-end data-[state=open]:animate-in data-[state=open]:slide-in-from-end motion-reduce:animate-none",
            desktop
              ? "inset-y-0 end-0 w-[360px] border-s shadow-dialog"
              : "inset-0 h-dvh w-full pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]",
          )}
        >
          {bar(<DialogTitle className="min-w-0 truncate text-base font-semibold">{title}</DialogTitle>)}
          <div className="min-h-0 flex-1 overflow-y-auto scrollbar-thin">
            <InfoBody {...body} />
          </div>
        </DialogContent>
      </DialogPortal>
    </Dialog>
  )
}

export function LeaveGroupDialog({
  open,
  onOpenChange,
  conversationId,
  title,
  mustTransfer,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  conversationId: string
  title: string
  mustTransfer: boolean
}) {
  const t = useTranslations()
  const router = useRouter()
  const { leave } = useGroupActions(conversationId)
  const blocked = mustTransfer

  function confirmLeave() {
    leave.mutate(undefined, {
      onSuccess: () => {
        router.replace("/chats")
        toast(t("chatInfo.toasts.left", { name: title }))
      },
      onError: (error) => toast.error(t(`groupErrors.${groupErrorKey(error)}`)),
    })
  }

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <span
          className={cn(
            "flex size-12 items-center justify-center rounded-lg",
            blocked ? "bg-brand-soft text-brand-text" : "bg-destructive/10 text-destructive",
          )}
        >
          {blocked ? <Crown className="size-6" /> : <LogOut className="size-6 rtl:-scale-x-100" />}
        </span>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {blocked
              ? t("chatInfo.dialogs.ownerTitle")
              : t.rich("chatInfo.dialogs.leaveTitle", { name: title, bdi: (chunks) => <bdi>{chunks}</bdi> })}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {blocked ? t("chatInfo.dialogs.ownerBody") : t("chatInfo.dialogs.leaveBody")}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          {blocked ? (
            <AlertDialogAction>{t("chatInfo.dialogs.ok")}</AlertDialogAction>
          ) : (
            <>
              <AlertDialogCancel>{t("chatInfo.cancel")}</AlertDialogCancel>
              <AlertDialogAction className={buttonVariants({ variant: "destructive" })} onClick={confirmLeave}>
                {t("chatInfo.dialogs.leaveConfirm")}
              </AlertDialogAction>
            </>
          )}
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
