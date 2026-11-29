import { useMemo } from "react"
import {
  useInfiniteQuery,
  useMutation,
  useMutationState,
  useQuery,
  useQueryClient,
  type InfiniteData,
  type QueryClient,
} from "@tanstack/react-query"
import { touchConversation } from "@/hooks/use-conversations"
import { api } from "@/lib/api"
import { createLocalId } from "@/lib/local-id"
import { resync } from "@/lib/query-sync"
import type { CursorPage, MemberReadState, MessageResponse } from "@/types/api"

const PAGE_SIZE = 30
const REPLY_PREVIEW_LENGTH = 100

export type ChatMessage = MessageResponse & { localId?: string }

type MessagePages = InfiniteData<CursorPage<ChatMessage>, string | null>

interface Outgoing {
  localId: string
  content: string
  createdAtUtc: string
}

export interface PendingMessage extends Outgoing {
  mutationId: number
  status: "pending" | "error"
  error: unknown
}

const messagesKey = (conversationId: string) => ["messages", conversationId] as const
const readStateKey = (conversationId: string) => ["read-state", conversationId] as const
const sendKey = (conversationId: string) => ["send-message", conversationId] as const
const endpoint = (conversationId: string, action: string) =>
  `/api/conversations/${encodeURIComponent(conversationId)}/${action}`

export function useMessages(conversationId: string) {
  const query = useInfiniteQuery({
    queryKey: messagesKey(conversationId),
    queryFn: ({ pageParam, signal }) =>
      api<CursorPage<ChatMessage>>(endpoint(conversationId, "messages"), {
        query: { cursor: pageParam, pageSize: PAGE_SIZE },
        signal,
      }),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => (last.hasMore ? last.nextCursor : null),
  })

  const messages = useMemo(() => {
    const seen = new Set<string>()
    return (query.data?.pages ?? [])
      .flatMap((page) => page.items)
      .filter((message) => !seen.has(message.id) && seen.add(message.id))
      .reverse()
  }, [query.data])

  return { ...query, messages }
}

export function useReadState(conversationId: string) {
  return useQuery({
    queryKey: readStateKey(conversationId),
    queryFn: ({ signal }) => api<MemberReadState[]>(endpoint(conversationId, "read-state"), { signal }),
    staleTime: 0,
  })
}

export function useSendMessage(conversationId: string) {
  const queryClient = useQueryClient()

  const mutation = useMutation({
    mutationKey: sendKey(conversationId),
    gcTime: Infinity,
    mutationFn: (outgoing: Outgoing) =>
      api<MessageResponse>(endpoint(conversationId, "messages"), {
        method: "POST",
        body: { type: "Text", content: outgoing.content, attachmentFileId: null, replyToMessageId: null },
      }),
    onSuccess: (message, outgoing) => {
      insertMessage(queryClient, { ...message, localId: outgoing.localId })
      touchConversation(queryClient, conversationId, message)
    },
  })

  const pending = useMutationState({
    filters: {
      mutationKey: sendKey(conversationId),
      predicate: (entry) => entry.state.status === "pending" || entry.state.status === "error",
    },
    select: (entry): PendingMessage => ({
      ...(entry.state.variables as Outgoing),
      mutationId: entry.mutationId,
      status: entry.state.status === "error" ? "error" : "pending",
      error: entry.state.error,
    }),
  })

  function send(content: string) {
    mutation.mutate({ localId: createLocalId(), content, createdAtUtc: new Date().toISOString() })
  }

  function retry(item: PendingMessage) {
    const cache = queryClient.getMutationCache()
    const failed = cache.getAll().find((entry) => entry.mutationId === item.mutationId)
    if (failed) cache.remove(failed)
    mutation.mutate({ localId: item.localId, content: item.content, createdAtUtc: new Date().toISOString() })
  }

  return { pending, send, retry }
}

export function markPointer(conversationId: string, pointer: "read" | "delivered", messageId: string) {
  return api<void>(endpoint(conversationId, pointer), { method: "POST", body: { messageId } })
}

function findMessage(data: MessagePages | undefined, messageId: string) {
  for (const page of data?.pages ?? []) {
    const found = page.items.find((item) => item.id === messageId)
    if (found) return found
  }
  return undefined
}

function mapMessages(data: MessagePages, change: (item: ChatMessage) => ChatMessage): MessagePages {
  return { ...data, pages: data.pages.map((page) => ({ ...page, items: page.items.map(change) })) }
}

function replyText(message: MessageResponse) {
  return (message.content ?? "").slice(0, REPLY_PREVIEW_LENGTH)
}

function withReplyText(data: MessagePages | undefined, message: ChatMessage): ChatMessage {
  if (!message.replyTo || message.replyTo.text !== null) return message
  const parent = findMessage(data, message.replyTo.messageId)
  if (!parent || parent.isDeleted) return message
  return { ...message, replyTo: { ...message.replyTo, text: replyText(parent) } }
}

function withMessage(data: MessagePages | undefined, message: ChatMessage): MessagePages | undefined {
  const [first, ...rest] = data?.pages ?? []
  if (!data || !first || findMessage(data, message.id)) return data

  const sentAt = Date.parse(message.createdAtUtc)
  const index = first.items.findIndex((item) => Date.parse(item.createdAtUtc) <= sentAt)
  const items =
    index === -1 ? [...first.items, message] : [...first.items.slice(0, index), message, ...first.items.slice(index)]
  return { ...data, pages: [{ ...first, items }, ...rest] }
}

export function insertMessage(queryClient: QueryClient, message: ChatMessage) {
  const key = messagesKey(message.conversationId)
  queryClient.setQueryData<MessagePages>(key, (data) => withMessage(data, withReplyText(data, message)))
  resync(queryClient, key)
}

export function updateMessage(queryClient: QueryClient, message: MessageResponse) {
  const key = messagesKey(message.conversationId)
  queryClient.setQueryData<MessagePages>(key, (data) => {
    if (!data) return data
    const updated = withReplyText(data, message)
    return mapMessages(data, (item) => {
      if (item.id === message.id) return { ...updated, localId: item.localId }
      if (item.replyTo?.messageId === message.id && item.replyTo.text !== null)
        return { ...item, replyTo: { ...item.replyTo, text: replyText(message) } }
      return item
    })
  })
  resync(queryClient, key)
}

export function deleteMessage(queryClient: QueryClient, conversationId: string, messageId: string) {
  const key = messagesKey(conversationId)
  const removed = findMessage(queryClient.getQueryData<MessagePages>(key), messageId)
  queryClient.setQueryData<MessagePages>(key, (data) =>
    data
      ? mapMessages(data, (item) => {
          if (item.id === messageId) return { ...item, isDeleted: true, content: null, attachment: null }
          if (item.replyTo?.messageId === messageId) return { ...item, replyTo: { ...item.replyTo, isDeleted: true } }
          return item
        })
      : data,
  )
  resync(queryClient, key)
  return removed
}

function advance(state: MemberReadState, pointer: "read" | "delivered", messageId: string, at: string) {
  const current = pointer === "read" ? state.lastReadMessageAtUtc : state.lastDeliveredMessageAtUtc
  if (current && Date.parse(current) >= Date.parse(at)) return state
  return pointer === "read"
    ? { ...state, lastReadMessageId: messageId, lastReadMessageAtUtc: at }
    : { ...state, lastDeliveredMessageId: messageId, lastDeliveredMessageAtUtc: at }
}

export function movePointer(
  queryClient: QueryClient,
  conversationId: string,
  userId: string,
  pointer: "read" | "delivered",
  messageId: string,
) {
  const message = findMessage(queryClient.getQueryData<MessagePages>(messagesKey(conversationId)), messageId)
  if (!message) return false

  const key = readStateKey(conversationId)
  const states = queryClient.getQueryData<MemberReadState[]>(key)
  const index = states?.findIndex((state) => state.userId === userId) ?? -1
  if (!states || index === -1) return true

  const moved = advance(states[index], pointer, messageId, message.createdAtUtc)
  if (moved === states[index]) return true
  queryClient.setQueryData<MemberReadState[]>(
    key,
    states.map((state, position) => (position === index ? moved : state)),
  )
  resync(queryClient, key)
  return true
}

export function whenSendsSettle(queryClient: QueryClient, conversationId: string, run: () => void) {
  const filters = { mutationKey: sendKey(conversationId) }
  if (queryClient.isMutating(filters) === 0) {
    run()
    return
  }
  const unsubscribe = queryClient.getMutationCache().subscribe(() => {
    if (queryClient.isMutating(filters) > 0) return
    unsubscribe()
    run()
  })
}
