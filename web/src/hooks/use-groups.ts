import { useEffect, useState } from "react"
import { keepPreviousData, useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query"
import {
  addConversation,
  conversationsKey,
  fetchDetails,
  hasConversation,
  refreshDetails,
  removeConversation,
  updateGroupInfo,
} from "@/hooks/use-conversations"
import { api, apiUpload } from "@/lib/api"
import type {
  CreateDirectConversationResponse,
  CreateGroupResponse,
  FileResponse,
  GroupRole,
  UserSummary,
} from "@/types/api"

export const SEARCH_MIN_LENGTH = 2
export const GROUP_TITLE_MAX_LENGTH = 100
export const GROUP_MAX_INITIAL_MEMBERS = 200

const SEARCH_DEBOUNCE_MS = 300

const conversationPath = (conversationId: string, rest = "") =>
  `/api/conversations/${encodeURIComponent(conversationId)}${rest}`

export function useDebouncedValue<T>(value: T, delay = SEARCH_DEBOUNCE_MS) {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay)
    return () => clearTimeout(timer)
  }, [value, delay])
  return debounced
}

export function useUserSearch(input: string) {
  const term = useDebouncedValue(input.trim())
  const enabled = term.length >= SEARCH_MIN_LENGTH
  const query = useQuery({
    queryKey: ["users", "search", term],
    queryFn: ({ signal }) => api<UserSummary[]>("/api/users/search", { query: { query: term }, signal }),
    enabled,
    staleTime: 30_000,
    placeholderData: keepPreviousData,
  })
  const settling = input.trim() !== term
  return { ...query, term, enabled, settling }
}

async function showInList(queryClient: QueryClient, conversationId: string, created: boolean) {
  if (hasConversation(queryClient, conversationId)) return
  if (!created) {
    void queryClient.invalidateQueries({ queryKey: conversationsKey })
    return
  }
  const details = await fetchDetails(queryClient, conversationId).catch(() => null)
  if (details) addConversation(queryClient, details)
  else void queryClient.invalidateQueries({ queryKey: conversationsKey })
}

export function useCreateDirect() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (userId: string) =>
      api<CreateDirectConversationResponse>("/api/conversations/direct", {
        method: "POST",
        body: { otherUserId: userId },
      }),
    onSuccess: async ({ conversationId, created }) => {
      await showInList(queryClient, conversationId, created)
    },
  })
}

export function uploadGroupImage(file: File) {
  const form = new FormData()
  form.append("file", file, file.name)
  return apiUpload<FileResponse>("/api/files", form, { query: { purpose: "GroupImage" } })
}

export function useCreateGroup() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ title, image, memberIds }: { title: string; image: File | null; memberIds: string[] }) => {
      const imageFileId = image ? (await uploadGroupImage(image)).id : null
      return api<CreateGroupResponse>("/api/conversations/groups", {
        method: "POST",
        body: { title, imageFileId, memberIds },
      })
    },
    onSuccess: async ({ conversationId }) => {
      await showInList(queryClient, conversationId, true)
    },
  })
}

type InfoChange = { title: string; image?: File | null; removeImage?: boolean }

const leaving = new Set<string>()

export function isLeaving(conversationId: string) {
  return leaving.has(conversationId)
}

export function useGroupActions(conversationId: string) {
  const queryClient = useQueryClient()
  const settle = () => refreshDetails(queryClient, conversationId)

  const updateInfo = useMutation({
    mutationFn: async ({ title, image, removeImage }: InfoChange) => {
      const imageFileId = image ? (await uploadGroupImage(image)).id : null
      await api<void>(conversationPath(conversationId), {
        method: "PUT",
        body: { title, imageFileId, removeImage: removeImage ?? false },
      })
    },
    onSuccess: async () => {
      const details = await fetchDetails(queryClient, conversationId).catch(() => null)
      if (details) updateGroupInfo(queryClient, { conversationId, title: details.title, imageUrl: details.imageUrl })
    },
  })

  const addMembers = useMutation({
    mutationFn: async (userIds: string[]) => {
      const results = await Promise.allSettled(
        userIds.map((userId) =>
          api<void>(conversationPath(conversationId, "/members"), { method: "POST", body: { userId } }),
        ),
      )
      const failures = results.filter((result): result is PromiseRejectedResult => result.status === "rejected")
      return { added: results.length - failures.length, error: failures[0]?.reason as unknown }
    },
    onSettled: settle,
  })

  const kick = useMutation({
    mutationFn: (userId: string) =>
      api<void>(conversationPath(conversationId, `/members/${encodeURIComponent(userId)}`), { method: "DELETE" }),
    onSettled: settle,
  })

  const changeRole = useMutation({
    mutationFn: ({ userId, role }: { userId: string; role: Exclude<GroupRole, "Owner"> }) =>
      api<void>(conversationPath(conversationId, `/members/${encodeURIComponent(userId)}/role`), {
        method: "PUT",
        body: { role },
      }),
    onSettled: settle,
  })

  const transfer = useMutation({
    mutationFn: (userId: string) =>
      api<void>(conversationPath(conversationId, "/transfer-ownership"), {
        method: "POST",
        body: { newOwnerId: userId },
      }),
    onSettled: settle,
  })

  const leave = useMutation({
    mutationFn: async () => {
      leaving.add(conversationId)
      try {
        await api<void>(conversationPath(conversationId, "/leave"), { method: "POST" })
      } catch (error) {
        leaving.delete(conversationId)
        throw error
      }
    },
    onSuccess: () => {
      removeConversation(queryClient, conversationId)
      setTimeout(() => leaving.delete(conversationId), 10_000)
    },
  })

  return { updateInfo, addMembers, kick, changeRole, transfer, leave }
}
