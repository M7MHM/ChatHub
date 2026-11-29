import { useMemo } from "react"
import { useInfiniteQuery, useQuery, type InfiniteData, type QueryClient } from "@tanstack/react-query"
import { api } from "@/lib/api"
import { resync } from "@/lib/query-sync"
import type {
  ConversationDetailsResponse,
  ConversationListItem,
  CursorPage,
  LastMessagePreview,
  MessageResponse,
} from "@/types/api"

const PAGE_SIZE = 20
const PREVIEW_MAX_LENGTH = 100

export const conversationsKey = ["conversations"] as const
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

function listOf(queryClient: QueryClient) {
  const data = queryClient.getQueryData<ConversationPages>(conversationsKey)
  return data?.pages.length ? data : undefined
}

function findItem(data: ConversationPages, conversationId: string) {
  for (const page of data.pages) {
    const found = page.items.find((item) => item.id === conversationId)
    if (found) return found
  }
  return undefined
}

function saveList(queryClient: QueryClient, data: ConversationPages) {
  queryClient.setQueryData<ConversationPages>(conversationsKey, data)
  resync(queryClient, conversationsKey)
}

function replaceItem(
  queryClient: QueryClient,
  data: ConversationPages,
  conversationId: string,
  change: (item: ConversationListItem) => ConversationListItem,
) {
  saveList(queryClient, {
    ...data,
    pages: data.pages.map((page) => ({
      ...page,
      items: page.items.map((item) => (item.id === conversationId ? change(item) : item)),
    })),
  })
}

export function touchConversation(
  queryClient: QueryClient,
  conversationId: string,
  message: MessageResponse,
  countUnread = false,
) {
  const data = listOf(queryClient)
  if (!data) return

  const current =
    findItem(data, conversationId) ??
    itemFromDetails(queryClient.getQueryData<ConversationDetailsResponse>(detailsKey(conversationId)))
  if (!current) {
    void queryClient.invalidateQueries({ queryKey: conversationsKey })
    return
  }
  if (current.lastMessage?.messageId === message.id) return
  if (current.lastMessageAtUtc && Date.parse(message.createdAtUtc) < Date.parse(current.lastMessageAtUtc)) return

  const updated: ConversationListItem = {
    ...current,
    lastMessage: previewOf(message),
    lastMessageAtUtc: message.createdAtUtc,
    unreadCount: current.unreadCount + (countUnread ? 1 : 0),
  }
  const pages = data.pages.map((page) => ({ ...page, items: page.items.filter((item) => item.id !== conversationId) }))
  pages[0] = { ...pages[0], items: [updated, ...pages[0].items] }
  saveList(queryClient, { ...data, pages })
}

export function editPreview(queryClient: QueryClient, message: MessageResponse) {
  const data = listOf(queryClient)
  if (!data || findItem(data, message.conversationId)?.lastMessage?.messageId !== message.id) return
  replaceItem(queryClient, data, message.conversationId, (item) => ({ ...item, lastMessage: previewOf(message) }))
}

export function deletePreview(queryClient: QueryClient, conversationId: string, messageId: string, fromOthers: boolean) {
  const data = listOf(queryClient)
  const current = data && findItem(data, conversationId)
  if (!data || !current) return

  const last = current.lastMessage
  if (last?.messageId === messageId) {
    replaceItem(queryClient, data, conversationId, (item) => ({
      ...item,
      lastMessage: { ...last, isDeleted: true, text: "" },
    }))
  }
  if (fromOthers && current.unreadCount > 0) void queryClient.invalidateQueries({ queryKey: conversationsKey })
}

export function upsertConversation(queryClient: QueryClient, item: ConversationListItem) {
  const data = listOf(queryClient)
  if (!data) return

  if (findItem(data, item.id)) {
    replaceItem(queryClient, data, item.id, () => item)
    return
  }
  const [first, ...rest] = data.pages
  saveList(queryClient, { ...data, pages: [{ ...first, items: [item, ...first.items] }, ...rest] })
}

export function clearUnread(queryClient: QueryClient, conversationId: string) {
  const data = listOf(queryClient)
  if (!data || !findItem(data, conversationId)?.unreadCount) return
  replaceItem(queryClient, data, conversationId, (item) => ({ ...item, unreadCount: 0 }))
}
