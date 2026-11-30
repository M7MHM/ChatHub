"use client"

import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentType,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
} from "react"
import { ChevronDown, Copy, Pencil, Reply, Trash2, type LucideIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import type { DisplayMessage } from "@/components/chats/message-list"
import { ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuTrigger } from "@/components/ui/context-menu"
import { Drawer, DrawerClose, DrawerContent, DrawerTitle } from "@/components/ui/drawer"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { cn } from "@/lib/utils"

export type MessageAction = "reply" | "copy" | "edit" | "delete"

export type ActionHandler = (action: MessageAction, message: DisplayMessage) => void

export interface ActionTarget {
  message: DisplayMessage
  actions: MessageAction[]
}

const icons: Record<MessageAction, LucideIcon> = { reply: Reply, copy: Copy, edit: Pencil, delete: Trash2 }

const LONG_PRESS_MS = 400
const MOVE_TOLERANCE_PX = 10
const DESKTOP_QUERY = "(min-width: 768px)"

export function actionsFor(message: DisplayMessage, myId: string): MessageAction[] {
  if (message.local || message.isDeleted || message.type === "System") return []
  const mine = myId !== "" && message.sender.id === myId
  const actions: MessageAction[] = ["reply"]
  if (message.type === "Text" && message.content) actions.push("copy")
  if (mine && message.type === "Text") actions.push("edit")
  if (mine) actions.push("delete")
  return actions
}

function subscribeDesktop(listener: () => void) {
  const query = window.matchMedia(DESKTOP_QUERY)
  query.addEventListener("change", listener)
  return () => query.removeEventListener("change", listener)
}

export function useDesktop() {
  return useSyncExternalStore(
    subscribeDesktop,
    () => window.matchMedia(DESKTOP_QUERY).matches,
    () => false,
  )
}

function useDeferredChoice(onAction: ActionHandler) {
  const chosen = useRef<{ action: MessageAction; message: DisplayMessage } | null>(null)

  return {
    choose(action: MessageAction, message: DisplayMessage) {
      chosen.current = { action, message }
    },
    run(event: Event) {
      const next = chosen.current
      chosen.current = null
      if (!next) return
      event.preventDefault()
      onAction(next.action, next.message)
    },
  }
}

export function useLongPress(onLongPress: () => void, enabled: boolean) {
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const origin = useRef<{ x: number; y: number } | null>(null)
  const fired = useRef(false)

  useEffect(() => () => clearTimeout(timer.current), [])

  if (!enabled) return {}

  const cancel = () => {
    clearTimeout(timer.current)
    origin.current = null
  }

  return {
    onPointerDown(event: PointerEvent<HTMLElement>) {
      if (event.pointerType === "mouse" || event.button !== 0) return
      fired.current = false
      origin.current = { x: event.clientX, y: event.clientY }
      clearTimeout(timer.current)
      timer.current = setTimeout(() => {
        origin.current = null
        fired.current = true
        navigator.vibrate?.(10)
        onLongPress()
      }, LONG_PRESS_MS)
    },
    onPointerMove(event: PointerEvent<HTMLElement>) {
      const start = origin.current
      if (start && Math.hypot(event.clientX - start.x, event.clientY - start.y) > MOVE_TOLERANCE_PX) cancel()
    },
    onPointerUp: cancel,
    onPointerCancel: cancel,
    onContextMenu(event: MouseEvent<HTMLElement>) {
      event.preventDefault()
    },
    onClickCapture(event: MouseEvent<HTMLElement>) {
      if (!fired.current) return
      fired.current = false
      event.preventDefault()
      event.stopPropagation()
    },
  }
}

type ItemComponent = ComponentType<{
  variant?: "default" | "destructive"
  onSelect?: (event: Event) => void
  children: ReactNode
}>

function ActionItems({
  actions,
  Item,
  onSelect,
}: {
  actions: MessageAction[]
  Item: ItemComponent
  onSelect: (action: MessageAction) => void
}) {
  const t = useTranslations("chat.actions")

  return actions.map((action) => {
    const Icon = icons[action]
    return (
      <Item key={action} variant={action === "delete" ? "destructive" : "default"} onSelect={() => onSelect(action)}>
        <Icon aria-hidden className={cn(action === "reply" && "rtl:-scale-x-100")} />
        {t(action)}
      </Item>
    )
  })
}

export function MessageContextMenu({
  target,
  onAction,
  children,
}: {
  target: ActionTarget
  onAction: ActionHandler
  children: ReactNode
}) {
  const deferred = useDeferredChoice(onAction)

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>{children}</ContextMenuTrigger>
      <ContextMenuContent onCloseAutoFocus={deferred.run}>
        <ActionItems
          actions={target.actions}
          Item={ContextMenuItem}
          onSelect={(action) => deferred.choose(action, target.message)}
        />
      </ContextMenuContent>
    </ContextMenu>
  )
}

export function MessageMenuButton({
  target,
  onAction,
  out,
}: {
  target: ActionTarget
  onAction: ActionHandler
  out: boolean
}) {
  const t = useTranslations("chat.actions")
  const deferred = useDeferredChoice(onAction)

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={t("menu")}
          className={cn(
            "absolute end-1 top-1 z-10 flex size-7 items-center justify-center rounded-full opacity-0 transition-opacity duration-150 group-hover/bubble:opacity-100 focus-visible:opacity-100 data-[state=open]:opacity-100",
            out ? "bg-bubble-out text-bubble-out-foreground/80" : "bg-bubble-in text-muted-foreground",
          )}
        >
          <ChevronDown aria-hidden className="size-[18px]" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" onCloseAutoFocus={deferred.run}>
        <ActionItems
          actions={target.actions}
          Item={DropdownMenuItem}
          onSelect={(action) => deferred.choose(action, target.message)}
        />
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export function MessageActionsDrawer({
  target,
  onClose,
  onAction,
}: {
  target: ActionTarget | null
  onClose: () => void
  onAction: ActionHandler
}) {
  const t = useTranslations("chat.actions")
  const deferred = useDeferredChoice(onAction)
  const [shown, setShown] = useState(target)
  if (target && target !== shown) setShown(target)
  const current = target ?? shown

  return (
    <Drawer
      open={target !== null}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DrawerContent aria-describedby={undefined} onCloseAutoFocus={deferred.run}>
        <DrawerTitle className="sr-only">{t("title")}</DrawerTitle>
        <div className="flex flex-col px-2 pb-1">
          {current?.actions.map((action) => {
            const Icon = icons[action]
            return (
              <DrawerClose key={action} asChild>
                <button
                  type="button"
                  onClick={() => deferred.choose(action, current.message)}
                  className={cn(
                    "flex min-h-12 items-center gap-4 rounded-xl px-4 text-start text-[15px] font-medium transition-colors duration-150 hover:bg-accent active:bg-accent",
                    action === "delete" && "text-destructive",
                  )}
                >
                  <Icon
                    aria-hidden
                    className={cn(
                      "size-5 shrink-0",
                      action === "delete" ? "text-destructive" : "text-muted-foreground",
                      action === "reply" && "rtl:-scale-x-100",
                    )}
                  />
                  {t(action)}
                </button>
              </DrawerClose>
            )
          })}
        </div>
      </DrawerContent>
    </Drawer>
  )
}
