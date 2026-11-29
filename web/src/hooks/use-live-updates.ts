import { useEffect, useRef } from "react"
import { useQueryClient } from "@tanstack/react-query"
import {
  conversationsKey,
  deletePreview,
  editPreview,
  touchConversation,
  upsertConversation,
} from "@/hooks/use-conversations"
import { deleteMessage, insertMessage, markPointer, updateMessage, whenSendsSettle } from "@/hooks/use-messages"
import { useRealtimeEvent } from "@/hooks/use-realtime"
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
  const deliveredTimers = useRef(new Map<string, ReturnType<typeof setTimeout>>())

  useEffect(() => {
    const timers = deliveredTimers.current
    return () => {
      for (const timer of timers.values()) clearTimeout(timer)
      timers.clear()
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

  useRealtimeEvent("MessageReceived", (message) => {
    const conversationId = message.conversationId
    const mine = isMine(message.sender.id)

    if (mine) whenSendsSettle(queryClient, conversationId, () => insertMessage(queryClient, message))
    else insertMessage(queryClient, message)

    touchConversation(queryClient, conversationId, message, !mine && !isSeeing(conversationId))
    if (!mine) scheduleDelivered(conversationId, message.id)
  })

  useRealtimeEvent("MessageUpdated", (message) => {
    updateMessage(queryClient, message)
    editPreview(queryClient, message)
  })

  useRealtimeEvent("MessageDeleted", ({ conversationId, messageId }) => {
    const removed = deleteMessage(queryClient, conversationId, messageId)
    deletePreview(queryClient, conversationId, messageId, !isMine(removed?.sender.id))
  })

  useRealtimeEvent("ConversationCreated", (item) => upsertConversation(queryClient, item))
}
