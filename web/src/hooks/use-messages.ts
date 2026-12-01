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
import { deletePreview, editPreview, enrichPreview, rememberMedia, touchConversation } from "@/hooks/use-conversations"
import { cancelUpload, discardUploadedFile, ensureUploaded, forgetUpload, registerUpload } from "@/hooks/use-uploads"
import { ApiError, api } from "@/lib/api"
import type { AttachmentKind, PickedAttachment } from "@/lib/attachments"
import { forgetFileUrl, moveImageSize, withStableUrl } from "@/lib/file-links"
import { createLocalId } from "@/lib/local-id"
import { resync } from "@/lib/query-sync"
import { moveVoiceDuration, rememberVoiceDuration } from "@/lib/voice"
import type { CursorPage, MemberReadState, MessageResponse, ReplyPreview } from "@/types/api"

const PAGE_SIZE = 30
const REPLY_PREVIEW_LENGTH = 100

export type ChatMessage = MessageResponse & { localId?: string }

type MessagePages = InfiniteData<CursorPage<ChatMessage>, string | null>

export interface OutgoingAttachment {
  kind: AttachmentKind
  fileName: string
  sizeBytes: number
  contentType: string
  previewUrl: string | null
}

interface Outgoing {
  localId: string
  content: string
  createdAtUtc: string
  replyTo: ReplyPreview | null
  attachment: OutgoingAttachment | null
}

export interface PendingMessage extends Outgoing {
  mutationId: number
  status: "pending" | "error"
  error: unknown
}

const messagesKey = (conversationId: string) => ["messages", conversationId] as const
const readStateKey = (conversationId: string) => ["read-state", conversationId] as const
const sendKey = (conversationId: string) => ["send-message", conversationId] as const
const editKey = (conversationId: string) => ["edit-message", conversationId] as const
const deleteKey = (conversationId: string) => ["delete-message", conversationId] as const
const endpoint = (conversationId: string, action: string) =>
  `/api/conversations/${encodeURIComponent(conversationId)}/${action}`
const messageEndpoint = (messageId: string) => `/api/messages/${encodeURIComponent(messageId)}`

interface LocalEdit {
  token: number
  base: ChatMessage
}

const localEdits = new Map<string, LocalEdit>()
const localDeletes = new Map<string, ChatMessage>()
const refreshing = new Map<string, Promise<MessageResponse>>()
let editTokens = 0

export function useMessages(conversationId: string) {
  const queryClient = useQueryClient()
  const query = useInfiniteQuery({
    queryKey: messagesKey(conversationId),
    queryFn: async ({ pageParam, signal }) => {
      const page = await api<CursorPage<ChatMessage>>(endpoint(conversationId, "messages"), {
        query: { cursor: pageParam, pageSize: PAGE_SIZE },
        signal,
      })
      page.items.forEach(rememberMedia)
      enrichPreview(queryClient, conversationId)
      return { ...page, items: page.items.map(withStableUrl) }
    },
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
    mutationFn: async (outgoing: Outgoing) => {
      const attachmentFileId = outgoing.attachment ? await ensureUploaded(outgoing.localId) : null
      try {
        return await api<MessageResponse>(endpoint(conversationId, "messages"), {
          method: "POST",
          body: {
            type: outgoing.attachment?.kind ?? "Text",
            content: outgoing.content || null,
            attachmentFileId,
            replyToMessageId: outgoing.replyTo?.messageId ?? null,
          },
        })
      } catch (error) {
        if (error instanceof ApiError && error.code?.startsWith("File.")) discardUploadedFile(outgoing.localId)
        throw error
      }
    },
    onSuccess: (message, outgoing) => {
      if (message.attachment) moveImageSize(outgoing.localId, message.attachment.fileId)
      if (outgoing.attachment?.kind === "Voice") moveVoiceDuration(outgoing.localId, message.id)
      insertMessage(queryClient, { ...message, localId: outgoing.localId })
      touchConversation(queryClient, conversationId, message)
      if (outgoing.attachment) release(outgoing.localId, outgoing.attachment)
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

  function send(
    content: string,
    replyTo: ReplyPreview | null = null,
    picked: PickedAttachment | null = null,
    durationMs?: number,
  ) {
    const localId = createLocalId()
    if (picked) registerUpload(localId, picked.file)
    if (durationMs) rememberVoiceDuration(localId, durationMs / 1000)
    mutation.mutate({
      localId,
      content,
      createdAtUtc: new Date().toISOString(),
      replyTo,
      attachment: picked && {
        kind: picked.kind,
        fileName: picked.file.name,
        sizeBytes: picked.file.size,
        contentType: picked.contentType,
        previewUrl: picked.previewUrl,
      },
    })
  }

  function drop(item: PendingMessage) {
    const cache = queryClient.getMutationCache()
    const entry = cache.getAll().find((candidate) => candidate.mutationId === item.mutationId)
    if (entry) cache.remove(entry)
  }

  function retry(item: PendingMessage) {
    drop(item)
    mutation.mutate({
      localId: item.localId,
      content: item.content,
      createdAtUtc: new Date().toISOString(),
      replyTo: item.replyTo,
      attachment: item.attachment,
    })
  }

  function discard(item: PendingMessage) {
    cancelUpload(item.localId)
    drop(item)
    if (item.attachment) release(item.localId, item.attachment)
  }

  return { pending, send, retry, discard }
}

function release(localId: string, attachment: OutgoingAttachment) {
  forgetUpload(localId)
  if (attachment.previewUrl) URL.revokeObjectURL(attachment.previewUrl)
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
  const stable = withStableUrl(message)
  rememberMedia(message)
  queryClient.setQueryData<MessagePages>(key, (data) => withMessage(data, withReplyText(data, stable)))
  resync(queryClient, key)
}

function cachedMessage(queryClient: QueryClient, conversationId: string, messageId: string) {
  return findMessage(queryClient.getQueryData<MessagePages>(messagesKey(conversationId)), messageId)
}

function writeMessage(queryClient: QueryClient, written: ChatMessage) {
  const key = messagesKey(written.conversationId)
  const message = withStableUrl(written)
  queryClient.setQueryData<MessagePages>(key, (data) => {
    if (!data) return data
    const updated = withReplyText(data, message)
    return mapMessages(data, (item) => {
      if (item.id === message.id) return { ...updated, localId: item.localId }
      if (item.replyTo?.messageId !== message.id) return item
      const text = item.replyTo.text === null ? null : replyText(message)
      return { ...item, replyTo: { ...item.replyTo, text, isDeleted: message.isDeleted } }
    })
  })
  resync(queryClient, key)
}

function markDeleted(queryClient: QueryClient, conversationId: string, messageId: string) {
  const key = messagesKey(conversationId)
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
}

export function clearMessages(queryClient: QueryClient, conversationId: string) {
  const key = messagesKey(conversationId)
  queryClient.setQueryData<MessagePages>(key, (data) =>
    data ? { pages: [{ items: [], nextCursor: null, hasMore: false }], pageParams: [null] } : data,
  )
  resync(queryClient, key)
}

export function updateMessage(queryClient: QueryClient, message: MessageResponse) {
  const local = localEdits.get(message.id)
  if (local) {
    local.base = message
    return false
  }
  if (localDeletes.has(message.id)) return false
  if (cachedMessage(queryClient, message.conversationId, message.id)?.isDeleted && !message.isDeleted) return false
  writeMessage(queryClient, message)
  return true
}

export function deleteMessage(queryClient: QueryClient, conversationId: string, messageId: string) {
  localEdits.delete(messageId)
  localDeletes.delete(messageId)
  const removed = cachedMessage(queryClient, conversationId, messageId)
  markDeleted(queryClient, conversationId, messageId)
  return removed
}

export function refreshMessage(queryClient: QueryClient, message: MessageResponse) {
  const running = refreshing.get(message.id)
  if (running) return running

  const request = api<MessageResponse>(messageEndpoint(message.id))
    .then((fresh) => {
      if (fresh.attachment) forgetFileUrl(fresh.attachment.fileId)
      updateMessage(queryClient, fresh)
      return fresh
    })
    .finally(() => refreshing.delete(message.id))
  refreshing.set(message.id, request)
  return request
}

export function replyPreviewOf(message: MessageResponse): ReplyPreview {
  return {
    messageId: message.id,
    senderName: message.sender.displayName,
    text: replyText(message),
    type: message.type,
    isDeleted: message.isDeleted,
  }
}

interface EditVariables {
  message: MessageResponse
  content: string
}

export function useEditMessage(conversationId: string, onError: (error: unknown) => void) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationKey: editKey(conversationId),
    mutationFn: ({ message, content }: EditVariables) =>
      api<MessageResponse>(messageEndpoint(message.id), { method: "PUT", body: { content } }),
    onMutate: ({ message, content }) => {
      const current = cachedMessage(queryClient, conversationId, message.id) ?? message
      editTokens += 1
      const token = editTokens
      localEdits.set(message.id, { token, base: localEdits.get(message.id)?.base ?? current })
      const optimistic = { ...current, content, isEdited: true, editedAtUtc: new Date().toISOString() }
      writeMessage(queryClient, optimistic)
      editPreview(queryClient, optimistic)
      return token
    },
    onSuccess: (response, { message }, token) => {
      const local = localEdits.get(message.id)
      if (!local) return
      if (local.token !== token) {
        local.base = response
        return
      }
      localEdits.delete(message.id)
      writeMessage(queryClient, response)
      editPreview(queryClient, response)
    },
    onError: (error, { message }, token) => {
      const local = localEdits.get(message.id)
      if (local && local.token === token) {
        localEdits.delete(message.id)
        writeMessage(queryClient, local.base)
        editPreview(queryClient, local.base)
      }
      onError(error)
    },
  })
}

export function useDeleteMessage(conversationId: string, onError: (error: unknown) => void) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationKey: deleteKey(conversationId),
    mutationFn: (message: MessageResponse) => api<void>(messageEndpoint(message.id), { method: "DELETE" }),
    onMutate: (message) => {
      localEdits.delete(message.id)
      localDeletes.set(message.id, cachedMessage(queryClient, conversationId, message.id) ?? message)
      markDeleted(queryClient, conversationId, message.id)
      deletePreview(queryClient, conversationId, message.id, false)
    },
    onSuccess: (_, message) => {
      localDeletes.delete(message.id)
    },
    onError: (error, message) => {
      const base = localDeletes.get(message.id)
      if (!base) return
      localDeletes.delete(message.id)
      writeMessage(queryClient, base)
      editPreview(queryClient, base)
      onError(error)
    },
  })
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
