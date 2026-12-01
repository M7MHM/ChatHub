"use client"

import { useRef, useState } from "react"
import { Ban, Bell, BellOff, EllipsisVertical, Eraser, Info, LogOut, UserCheck, type LucideIcon } from "lucide-react"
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
} from "@/components/ui/alert-dialog"
import { Button, buttonVariants } from "@/components/ui/button"
import { Drawer, DrawerClose, DrawerContent, DrawerTitle, DrawerTrigger } from "@/components/ui/drawer"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { useDesktop } from "@/hooks/use-desktop"
import type { ChatSettingsAction } from "@/hooks/use-chat-settings"
import { cn } from "@/lib/utils"

export type ConfirmKind = "clear" | "block" | "unblock"

export type ChatMenuAction = ChatSettingsAction | "groupInfo" | "contactInfo" | "leave"

const icons: Record<ChatMenuAction, LucideIcon> = {
  groupInfo: Info,
  contactInfo: Info,
  mute: BellOff,
  unmute: Bell,
  clear: Eraser,
  block: Ban,
  unblock: UserCheck,
  leave: LogOut,
}

const destructive = (action: ChatMenuAction) => action === "clear" || action === "block" || action === "leave"

export function ChatMenu({
  actions,
  onChoose,
}: {
  actions: ChatMenuAction[]
  onChoose: (action: ChatMenuAction) => void
}) {
  const t = useTranslations()
  const desktop = useDesktop()
  const chosen = useRef<ChatMenuAction | null>(null)

  function run(event: Event) {
    const next = chosen.current
    chosen.current = null
    if (!next) return
    event.preventDefault()
    onChoose(next)
  }

  const trigger = (
    <Button variant="ghost" size="icon" aria-label={t("chat.menu")} className="ms-auto shrink-0">
      <EllipsisVertical />
    </Button>
  )

  if (desktop) {
    return (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>{trigger}</DropdownMenuTrigger>
        <DropdownMenuContent align="end" onCloseAutoFocus={run}>
          {actions.map((action) => {
            const Icon = icons[action]
            return (
              <DropdownMenuItem
                key={action}
                variant={destructive(action) ? "destructive" : "default"}
                onSelect={() => {
                  chosen.current = action
                }}
              >
                <Icon aria-hidden className={cn(action === "leave" && "rtl:-scale-x-100")} />
                {t(`chatMenu.${action}`)}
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
        <DrawerTitle className="sr-only">{t("chatMenu.title")}</DrawerTitle>
        <div className="flex flex-col px-2 pb-1">
          {actions.map((action) => {
            const Icon = icons[action]
            return (
              <DrawerClose key={action} asChild>
                <button
                  type="button"
                  onClick={() => {
                    chosen.current = action
                  }}
                  className={cn(
                    "flex min-h-12 items-center gap-4 rounded-xl px-4 text-start text-[15px] font-medium transition-colors duration-150 hover:bg-accent active:bg-accent",
                    destructive(action) && "text-destructive",
                  )}
                >
                  <Icon
                    aria-hidden
                    className={cn(
                      "size-5 shrink-0",
                      destructive(action) ? "text-destructive" : "text-muted-foreground",
                      action === "leave" && "rtl:-scale-x-100",
                    )}
                  />
                  {t(`chatMenu.${action}`)}
                </button>
              </DrawerClose>
            )
          })}
        </div>
      </DrawerContent>
    </Drawer>
  )
}

export function ChatConfirmDialog({
  kind,
  name,
  onConfirm,
  onClose,
}: {
  kind: ConfirmKind | null
  name: string
  onConfirm: (kind: ConfirmKind) => void
  onClose: () => void
}) {
  const t = useTranslations("chatMenu")
  const [shown, setShown] = useState(kind)
  if (kind && kind !== shown) setShown(kind)
  const current = kind ?? shown
  const Icon = current ? icons[current] : Eraser
  const danger = current !== "unblock"

  return (
    <AlertDialog
      open={kind !== null}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <AlertDialogContent>
        <span
          className={cn(
            "flex size-12 items-center justify-center rounded-lg",
            danger ? "bg-destructive/10 text-destructive" : "bg-brand-soft text-brand-text",
          )}
        >
          <Icon className="size-6" />
        </span>
        {current && (
          <>
            <AlertDialogHeader>
              <AlertDialogTitle>
                {t.rich(`${current}Title`, { name, bdi: (chunks) => <bdi>{chunks}</bdi> })}
              </AlertDialogTitle>
              <AlertDialogDescription>{t(`${current}Body`)}</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>{t("cancel")}</AlertDialogCancel>
              <AlertDialogAction
                className={danger ? buttonVariants({ variant: "destructive" }) : undefined}
                onClick={() => onConfirm(current)}
              >
                {t(`${current}Confirm`)}
              </AlertDialogAction>
            </AlertDialogFooter>
          </>
        )}
      </AlertDialogContent>
    </AlertDialog>
  )
}
