import { useEffect, useRef } from "react"
import { useQueryClient } from "@tanstack/react-query"
import { useRouter } from "next/navigation"
import { useTranslations } from "next-intl"
import { toast } from "sonner"
import {
  addMember,
  changeMemberRole,
  conversationTitle,
  conversationsKey,
  deletePreview,
  dropMember,
  editPreview,
  fetchMemberName,
  knownMemberName,
  removeConversation,
  touchConversation,
  updateGroupInfo,
  updatePresence,
  updateProfile,
  upsertConversation,
} from "@/hooks/use-conversations"
import {
  deleteMessage,
  insertMessage,
  markPointer,
  movePointer,
  updateMessage,
  whenSendsSettle,
} from "@/hooks/use-messages"
import { isLeaving } from "@/hooks/use-groups"
import { useRealtimeEvent } from "@/hooks/use-realtime"
import { clearTyping, nameTypist, noteTyping, stopTyping } from "@/hooks/use-typing"
import { resync } from "@/lib/query-sync"
import { onRealtimeConnected } from "@/lib/realtime"
import { getSession } from "@/lib/session"

const DELIVERED_DELAY_MS = 1_000

interface OpenChat {
  id: string
  seeing: () => boolean
}

let openChat: OpenChat | null = null

export function useOpenChat(id: string, seeing: () => boolean) {
  useEffect(() => {
    const entry = { id, seeing }
    openChat = entry
    return () => {
      if (openChat === entry) openChat = null
    }
  }, [id, seeing])
}

function isSeeing(conversationId: string) {
  return openChat?.id === conversationId && openChat.seeing()
}

function isMine(senderId: string | undefined) {
  return senderId !== undefined && senderId === getSession()?.user.id
}

export function useLiveUpdates() {
  const queryClient = useQueryClient()
  const router = useRouter()
  const t = useTranslations("chatInfo.toasts")
  const deliveredTimers = useRef(new Map<string, ReturnType<typeof setTimeout>>())

  useEffect(() => {
    const timers = deliveredTimers.current
    return () => {
      for (const timer of timers.values()) clearTimeout(timer)
      timers.clear()
      clearTyping()
    }
  }, [])

  useEffect(
    () =>
      onRealtimeConnected(() => {
        const connectedAt = Date.now()
        resync(queryClient, conversationsKey, connectedAt)
        resync(queryClient, ["messages"], connectedAt)
      }),
    [queryClient],
  )

  function scheduleDelivered(conversationId: string, messageId: string) {
    const timers = deliveredTimers.current
    clearTimeout(timers.get(conversationId))
    timers.set(
      conversationId,
      setTimeout(() => {
        timers.delete(conversationId)
        markPointer(conversationId, "delivered", messageId).catch(() => undefined)
      }, DELIVERED_DELAY_MS),
    )
  }

  function applyPointer(conversationId: string, userId: string, pointer: "read" | "delivered", messageId: string) {
    if (movePointer(queryClient, conversationId, userId, pointer, messageId)) return
    whenSendsSettle(queryClient, conversationId, () => {
      movePointer(queryClient, conversationId, userId, pointer, messageId)
    })
  }

  useRealtimeEvent("MessageReceived", (message) => {
    const conversationId = message.conversationId
    const mine = isMine(message.sender.id)

    stopTyping(conversationId, message.sender.id)
    if (mine) whenSendsSettle(queryClient, conversationId, () => insertMessage(queryClient, message))
    else insertMessage(queryClient, message)

    touchConversation(queryClient, conversationId, message, !mine && !isSeeing(conversationId))
    if (!mine) scheduleDelivered(conversationId, message.id)
  })

  useRealtimeEvent("MessageUpdated", (message) => {
    if (updateMessage(queryClient, message)) editPreview(queryClient, message)
  })

  useRealtimeEvent("MessageDeleted", ({ conversationId, messageId }) => {
    const removed = deleteMessage(queryClient, conversationId, messageId)
    deletePreview(queryClient, conversationId, messageId, !isMine(removed?.sender.id))
  })

  useRealtimeEvent("MessagesRead", ({ conversationId, userId, messageId }) =>
    applyPointer(conversationId, userId, "read", messageId),
  )

  useRealtimeEvent("MessagesDelivered", ({ conversationId, userId, messageId }) =>
    applyPointer(conversationId, userId, "delivered", messageId),
  )

  useRealtimeEvent("UserTyping", ({ conversationId, userId }) => {
    if (isMine(userId)) return
    const name = knownMemberName(queryClient, conversationId, userId)
    if (!noteTyping(conversationId, userId, name) || name !== null) return
    fetchMemberName(queryClient, conversationId, userId)
      .then((found) => found && nameTypist(conversationId, userId, found))
      .catch(() => undefined)
  })

  useRealtimeEvent("PresenceChanged", (presence) => updatePresence(queryClient, presence))

  useRealtimeEvent("ProfileUpdated", (user) => updateProfile(queryClient, user))

  useRealtimeEvent("ConversationCreated", (item) => upsertConversation(queryClient, item))

  useRealtimeEvent("ConversationUpdated", (update) => updateGroupInfo(queryClient, update))

  useRealtimeEvent("MemberAdded", (event) => addMember(queryClient, event))

  useRealtimeEvent("MemberRoleChanged", (event) => changeMemberRole(queryClient, event, getSession()?.user.id))

  useRealtimeEvent("MemberRemoved", ({ conversationId, userId, reason }) => {
    dropMember(queryClient, conversationId, userId)
    if (!isMine(userId)) return
    const title = conversationTitle(queryClient, conversationId)
    removeConversation(queryClient, conversationId)
    if (isLeaving(conversationId) || openChat?.id !== conversationId) return
    router.replace("/chats")
    toast(reason === "Kicked" ? t("removedYou", { name: title }) : t("left", { name: title }))
  })
}
