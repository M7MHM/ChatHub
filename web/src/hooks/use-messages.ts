import { useMemo } from "react"
import {
  useInfiniteQuery,
  useMutation,
  useMutationState,
  useQuery,
  useQueryClient,
  type InfiniteData,
} from "@tanstack/react-query"
import { touchConversation } from "@/hooks/use-conversations"
import { api } from "@/lib/api"
import { createLocalId } from "@/lib/local-id"
import type { CursorPage, MemberReadState, MessageResponse } from "@/types/api"

const PAGE_SIZE = 30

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
    queryKey: ["read-state", conversationId],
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
      const sent: ChatMessage = { ...message, localId: outgoing.localId }
      queryClient.setQueryData<MessagePages>(messagesKey(conversationId), (data) => {
        const [first, ...rest] = data?.pages ?? []
        if (!data || !first || data.pages.some((page) => page.items.some((item) => item.id === sent.id))) return data
        return { ...data, pages: [{ ...first, items: [sent, ...first.items] }, ...rest] }
      })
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
