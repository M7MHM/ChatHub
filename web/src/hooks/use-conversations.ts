import { useMemo } from "react"
import { useInfiniteQuery, useQuery, type InfiniteData, type QueryClient } from "@tanstack/react-query"
import { api } from "@/lib/api"
import type {
  ConversationDetailsResponse,
  ConversationListItem,
  CursorPage,
  LastMessagePreview,
  MessageResponse,
} from "@/types/api"

const PAGE_SIZE = 20
const PREVIEW_MAX_LENGTH = 100

const conversationsKey = ["conversations"] as const
const detailsKey = (id: string) => ["conversation", id] as const

type ConversationPages = InfiniteData<CursorPage<ConversationListItem>, string | null>

export function useConversations() {
  const query = useInfiniteQuery({
    queryKey: conversationsKey,
    queryFn: ({ pageParam, signal }) =>
      api<CursorPage<ConversationListItem>>("/api/conversations", {
        query: { cursor: pageParam, pageSize: PAGE_SIZE },
        signal,
      }),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => (last.hasMore ? last.nextCursor : null),
  })

  const items = useMemo(() => {
    const seen = new Set<string>()
    return (query.data?.pages ?? [])
      .flatMap((page) => page.items)
      .filter((item) => !seen.has(item.id) && seen.add(item.id))
  }, [query.data])

  return { ...query, items }
}

export function useConversationDetails(id: string) {
  return useQuery({
    queryKey: detailsKey(id),
    queryFn: ({ signal }) => api<ConversationDetailsResponse>(`/api/conversations/${encodeURIComponent(id)}`, { signal }),
  })
}

function previewOf(message: MessageResponse): LastMessagePreview {
  const text =
    message.type === "Text" || message.type === "System"
      ? (message.content ?? "").split(/\s+/).filter(Boolean).join(" ")
      : `[${message.type}]`
  return {
    messageId: message.id,
    senderId: message.sender.id,
    senderName: message.sender.displayName,
    type: message.type,
    text: text.length > PREVIEW_MAX_LENGTH ? `${text.slice(0, PREVIEW_MAX_LENGTH - 1)}…` : text,
    isDeleted: message.isDeleted,
    sentAtUtc: message.createdAtUtc,
  }
}

function itemFromDetails(details: ConversationDetailsResponse | undefined): ConversationListItem | undefined {
  return (
    details && {
      id: details.id,
      type: details.type,
      title: details.title,
      imageUrl: details.imageUrl,
      otherUser: details.otherUser,
      lastMessage: null,
      lastMessageAtUtc: null,
      unreadCount: 0,
      isMuted: details.isMuted,
    }
  )
}

export function touchConversation(queryClient: QueryClient, conversationId: string, message: MessageResponse) {
  queryClient.setQueryData<ConversationPages>(conversationsKey, (data) => {
    if (!data?.pages.length) return data

    let current: ConversationListItem | undefined
    const pages = data.pages.map((page) => {
      const found = page.items.find((item) => item.id === conversationId)
      if (!found) return page
      current ??= found
      return { ...page, items: page.items.filter((item) => item.id !== conversationId) }
    })
    current ??= itemFromDetails(queryClient.getQueryData<ConversationDetailsResponse>(detailsKey(conversationId)))
    if (!current) return data

    const updated = { ...current, lastMessage: previewOf(message), lastMessageAtUtc: message.createdAtUtc }
    pages[0] = { ...pages[0], items: [updated, ...pages[0].items] }
    return { ...data, pages }
  })
}

export function clearUnread(queryClient: QueryClient, conversationId: string) {
  queryClient.setQueryData<ConversationPages>(conversationsKey, (data) => {
    if (!data?.pages.some((page) => page.items.some((item) => item.id === conversationId && item.unreadCount > 0)))
      return data
    return {
      ...data,
      pages: data.pages.map((page) => ({
        ...page,
        items: page.items.map((item) => (item.id === conversationId ? { ...item, unreadCount: 0 } : item)),
      })),
    }
  })
}
