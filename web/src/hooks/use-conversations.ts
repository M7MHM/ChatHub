import { useMemo } from "react"
import { queryOptions, useInfiniteQuery, useQuery, type InfiniteData, type QueryClient } from "@tanstack/react-query"
import { useHydrated } from "@/hooks/use-hydrated"
import { api } from "@/lib/api"
import { resync } from "@/lib/query-sync"
import type {
  ConversationDetailsResponse,
  ConversationListItem,
  ConversationUpdatedEvent,
  CursorPage,
  LastMessagePreview,
  MemberAddedEvent,
  MemberRoleChangedEvent,
  MessageResponse,
  PresenceChangedEvent,
  UserSummary,
} from "@/types/api"

const PAGE_SIZE = 20
const PREVIEW_MAX_LENGTH = 100

export const conversationsKey = ["conversations"] as const
const detailsRoot = ["conversation"] as const
const detailsKey = (id: string) => [...detailsRoot, id] as const

const detailsQuery = (id: string) =>
  queryOptions({
    queryKey: detailsKey(id),
    queryFn: ({ signal }) => api<ConversationDetailsResponse>(`/api/conversations/${encodeURIComponent(id)}`, { signal }),
  })

type ConversationPages = InfiniteData<CursorPage<ConversationListItem>, string | null>
type MediaDetails = Pick<LastMessagePreview, "fileName" | "caption">

const mediaDetails = new Map<string, MediaDetails>()

export function rememberMedia(message: MessageResponse) {
  if (message.type !== "Image" && message.type !== "File") return
  mediaDetails.set(message.id, { fileName: message.attachment?.fileName ?? null, caption: message.content })
}

function withMedia(item: ConversationListItem): ConversationListItem {
  const last = item.lastMessage
  const details = last && last.fileName === undefined ? mediaDetails.get(last.messageId) : undefined
  return last && details ? { ...item, lastMessage: { ...last, ...details } } : item
}

export function useConversations() {
  const query = useInfiniteQuery({
    queryKey: conversationsKey,
    queryFn: ({ pageParam, signal }) =>
      api<CursorPage<ConversationListItem>>("/api/conversations", {
        query: { cursor: pageParam, pageSize: PAGE_SIZE },
        signal,
      }).then((page) => ({ ...page, items: page.items.map(withMedia) })),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => (last.hasMore ? last.nextCursor : null),
  })

  const items = useMemo(() => {
    const seen = new Set<string>()
    return (query.data?.pages ?? [])
      .flatMap((page) => page.items)
      .filter((item) => !seen.has(item.id) && seen.add(item.id))
  }, [query.data])
  const hydrated = useHydrated()

  if (!hydrated) {
    return { ...query, data: undefined, status: "pending", isPending: true, isSuccess: false, isError: false, isLoadingError: false, items: [] } as typeof query & { items: ConversationListItem[] }
  }
  return { ...query, items }
}

export function useConversationDetails(id: string) {
  return useQuery(detailsQuery(id))
}

function previewOf(message: MessageResponse): LastMessagePreview {
  const text =
    message.type === "Text" || message.type === "System"
      ? (message.content ?? "").split(/\s+/).filter(Boolean).join(" ")
      : `[${message.type}]`
  rememberMedia(message)
  return {
    messageId: message.id,
    senderId: message.sender.id,
    senderName: message.sender.displayName,
    type: message.type,
    text: text.length > PREVIEW_MAX_LENGTH ? `${text.slice(0, PREVIEW_MAX_LENGTH - 1)}…` : text,
    isDeleted: message.isDeleted,
    sentAtUtc: message.createdAtUtc,
    ...mediaDetails.get(message.id),
  }
}

export function enrichPreview(queryClient: QueryClient, conversationId: string) {
  const data = listOf(queryClient)
  const item = data && findItem(data, conversationId)
  if (!data || !item || withMedia(item) === item) return
  replaceItem(queryClient, data, conversationId, withMedia)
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
  if (last?.messageId === messageId && !last.isDeleted) {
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

export function setMuted(queryClient: QueryClient, conversationId: string, muted: boolean) {
  const data = listOf(queryClient)
  const item = data && findItem(data, conversationId)
  const details = queryClient.getQueryData<ConversationDetailsResponse>(detailsKey(conversationId))
  const previous = item?.isMuted ?? details?.isMuted ?? !muted
  if (data && item && item.isMuted !== muted) replaceItem(queryClient, data, conversationId, (entry) => ({ ...entry, isMuted: muted }))
  if (details && details.isMuted !== muted) queryClient.setQueryData(detailsKey(conversationId), { ...details, isMuted: muted })
  return previous
}

export function clearPreview(queryClient: QueryClient, conversationId: string) {
  const data = listOf(queryClient)
  if (!data || !findItem(data, conversationId)) return
  replaceItem(queryClient, data, conversationId, (item) => ({ ...item, lastMessage: null, unreadCount: 0 }))
}

export function clearUnread(queryClient: QueryClient, conversationId: string) {
  const data = listOf(queryClient)
  if (!data || !findItem(data, conversationId)?.unreadCount) return
  replaceItem(queryClient, data, conversationId, (item) => ({ ...item, unreadCount: 0 }))
}

type UserPatch = Partial<Omit<UserSummary, "id">>
type WithOtherUser = Pick<ConversationListItem, "type" | "title" | "imageUrl" | "otherUser">

function differs(user: UserSummary, patch: UserPatch) {
  return (Object.keys(patch) as (keyof UserPatch)[]).some((key) => user[key] !== patch[key])
}

function patchOther<T extends WithOtherUser>(conversation: T, userId: string, patch: UserPatch): T {
  const other = conversation.otherUser
  if (other?.id !== userId || !differs(other, patch)) return conversation
  const otherUser = { ...other, ...patch }
  return conversation.type === "Direct"
    ? { ...conversation, otherUser, title: otherUser.displayName, imageUrl: otherUser.avatarUrl }
    : { ...conversation, otherUser }
}

function patchItem(item: ConversationListItem, userId: string, patch: UserPatch) {
  const next = patchOther(item, userId, patch)
  const last = next.lastMessage
  if (patch.displayName === undefined || last?.senderId !== userId || last.senderName === patch.displayName) return next
  return { ...next, lastMessage: { ...last, senderName: patch.displayName } }
}

function patchDetails(details: ConversationDetailsResponse, userId: string, patch: UserPatch) {
  const next = patchOther(details, userId, patch)
  if (!details.members.some((member) => member.user.id === userId && differs(member.user, patch))) return next
  return {
    ...next,
    members: next.members.map((member) =>
      member.user.id === userId ? { ...member, user: { ...member.user, ...patch } } : member,
    ),
  }
}

function updateUser(queryClient: QueryClient, userId: string, patch: UserPatch) {
  const data = listOf(queryClient)
  if (data) {
    let changed = false
    const pages = data.pages.map((page) => ({
      ...page,
      items: page.items.map((item) => {
        const next = patchItem(item, userId, patch)
        if (next !== item) changed = true
        return next
      }),
    }))
    if (changed) saveList(queryClient, { ...data, pages })
  }

  for (const [key, details] of queryClient.getQueriesData<ConversationDetailsResponse>({ queryKey: detailsRoot })) {
    if (!details) continue
    const next = patchDetails(details, userId, patch)
    if (next === details) continue
    queryClient.setQueryData(key, next)
    resync(queryClient, key)
  }
}

export function updatePresence(queryClient: QueryClient, { userId, isOnline, lastSeenUtc }: PresenceChangedEvent) {
  updateUser(queryClient, userId, { isOnline, lastSeenUtc })
}

export function updateProfile(queryClient: QueryClient, user: UserSummary) {
  updateUser(queryClient, user.id, {
    username: user.username,
    displayName: user.displayName,
    avatarUrl: user.avatarUrl,
  })
}

export function updateGroupInfo(queryClient: QueryClient, { conversationId, title, imageUrl }: ConversationUpdatedEvent) {
  const changed = (current: WithOtherUser) =>
    current.type === "Group" && (current.title !== title || current.imageUrl !== imageUrl)

  const data = listOf(queryClient)
  const item = data && findItem(data, conversationId)
  if (data && item && changed(item)) replaceItem(queryClient, data, conversationId, (entry) => ({ ...entry, title, imageUrl }))

  const key = detailsKey(conversationId)
  const details = queryClient.getQueryData<ConversationDetailsResponse>(key)
  if (details && changed(details)) {
    queryClient.setQueryData(key, { ...details, title, imageUrl })
    resync(queryClient, key)
  }
}

export function knownMemberName(queryClient: QueryClient, conversationId: string, userId: string) {
  const details = queryClient.getQueryData<ConversationDetailsResponse>(detailsKey(conversationId))
  const member = details?.members.find((entry) => entry.user.id === userId)
  if (member) return member.user.displayName

  const data = listOf(queryClient)
  const item = data && findItem(data, conversationId)
  if (item?.otherUser?.id === userId) return item.otherUser.displayName
  if (item?.lastMessage?.senderId === userId) return item.lastMessage.senderName
  return null
}

export function fetchDetails(queryClient: QueryClient, conversationId: string) {
  return queryClient.fetchQuery(detailsQuery(conversationId))
}

export function refreshDetails(queryClient: QueryClient, conversationId: string) {
  return queryClient.invalidateQueries({ queryKey: detailsKey(conversationId), exact: true })
}

export function addConversation(queryClient: QueryClient, details: ConversationDetailsResponse) {
  const data = listOf(queryClient)
  if (!data || findItem(data, details.id)) return
  const item = itemFromDetails(details)
  if (item) upsertConversation(queryClient, item)
}

export function hasConversation(queryClient: QueryClient, conversationId: string) {
  const data = listOf(queryClient)
  return data ? findItem(data, conversationId) !== undefined : false
}

export function conversationTitle(queryClient: QueryClient, conversationId: string) {
  const data = listOf(queryClient)
  const item = data && findItem(data, conversationId)
  return item?.title ?? queryClient.getQueryData<ConversationDetailsResponse>(detailsKey(conversationId))?.title ?? ""
}

export function removeConversation(queryClient: QueryClient, conversationId: string) {
  const data = listOf(queryClient)
  if (!data || !findItem(data, conversationId)) return
  saveList(queryClient, {
    ...data,
    pages: data.pages.map((page) => ({ ...page, items: page.items.filter((item) => item.id !== conversationId) })),
  })
}

function patchDetailsCache(
  queryClient: QueryClient,
  conversationId: string,
  change: (details: ConversationDetailsResponse) => ConversationDetailsResponse,
) {
  const key = detailsKey(conversationId)
  const details = queryClient.getQueryData<ConversationDetailsResponse>(key)
  if (!details) return
  const next = change(details)
  if (next === details) return
  queryClient.setQueryData(key, next)
  resync(queryClient, key)
}

export function addMember(queryClient: QueryClient, { conversationId, member, role }: MemberAddedEvent) {
  patchDetailsCache(queryClient, conversationId, (details) =>
    details.members.some((entry) => entry.user.id === member.id)
      ? details
      : { ...details, members: [...details.members, { user: member, role, joinedAtUtc: new Date().toISOString() }] },
  )
}

export function dropMember(queryClient: QueryClient, conversationId: string, userId: string) {
  patchDetailsCache(queryClient, conversationId, (details) =>
    details.members.some((entry) => entry.user.id === userId)
      ? { ...details, members: details.members.filter((entry) => entry.user.id !== userId) }
      : details,
  )
}

export function changeMemberRole(
  queryClient: QueryClient,
  { conversationId, userId, role }: MemberRoleChangedEvent,
  myId: string | undefined,
) {
  patchDetailsCache(queryClient, conversationId, (details) => {
    const member = details.members.find((entry) => entry.user.id === userId)
    const myRole = userId === myId ? role : details.myRole
    if (member?.role === role && myRole === details.myRole) return details
    return {
      ...details,
      myRole,
      members: details.members.map((entry) => (entry.user.id === userId ? { ...entry, role } : entry)),
    }
  })
}

export async function fetchMemberName(queryClient: QueryClient, conversationId: string, userId: string) {
  const details = await queryClient.ensureQueryData(detailsQuery(conversationId))
  return details.members.find((entry) => entry.user.id === userId)?.user.displayName ?? null
}
