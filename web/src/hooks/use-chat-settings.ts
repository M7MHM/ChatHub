import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { clearPreview, setMuted } from "@/hooks/use-conversations"
import { clearMessages } from "@/hooks/use-messages"
import { api } from "@/lib/api"
import type { UserProfileResponse } from "@/types/api"

export type ChatSettingsAction = "mute" | "unmute" | "clear" | "block" | "unblock"

const profileKey = (userId: string) => ["user", userId] as const
const conversationEndpoint = (conversationId: string, action: string) =>
  `/api/conversations/${encodeURIComponent(conversationId)}/${action}`
const userEndpoint = (userId: string) => `/api/users/${encodeURIComponent(userId)}`

export function useUserProfile(userId: string | null) {
  return useQuery({
    queryKey: profileKey(userId ?? ""),
    queryFn: ({ signal }) => api<UserProfileResponse>(userEndpoint(userId ?? ""), { signal }),
    enabled: userId !== null,
  })
}

export function useBlockedByMe(userId: string | null) {
  return useUserProfile(userId).data?.isBlockedByMe ?? false
}

export function useChatSettings(
  conversationId: string,
  otherUserId: string | null,
  onError: (action: ChatSettingsAction, error: unknown) => void,
) {
  const queryClient = useQueryClient()

  const mute = useMutation({
    mutationFn: (muted: boolean) =>
      api<void>(conversationEndpoint(conversationId, "mute"), { method: muted ? "POST" : "DELETE" }),
    onMutate: (muted) => setMuted(queryClient, conversationId, muted),
    onError: (error, muted, previous) => {
      setMuted(queryClient, conversationId, previous ?? !muted)
      onError(muted ? "mute" : "unmute", error)
    },
  })

  const clear = useMutation({
    mutationFn: () => api<void>(conversationEndpoint(conversationId, "clear"), { method: "POST" }),
    onSuccess: () => {
      clearMessages(queryClient, conversationId)
      clearPreview(queryClient, conversationId)
    },
    onError: (error) => onError("clear", error),
  })

  const block = useMutation({
    mutationFn: (blocked: boolean) =>
      api<void>(`${userEndpoint(otherUserId ?? "")}/block`, { method: blocked ? "POST" : "DELETE" }),
    onMutate: (blocked) => {
      if (!otherUserId) return undefined
      const key = profileKey(otherUserId)
      const previous = queryClient.getQueryData<UserProfileResponse>(key)
      if (previous) queryClient.setQueryData(key, { ...previous, isBlockedByMe: blocked })
      return previous
    },
    onError: (error, blocked, previous) => {
      if (otherUserId && previous) queryClient.setQueryData(profileKey(otherUserId), previous)
      onError(blocked ? "block" : "unblock", error)
    },
    onSettled: () => {
      if (otherUserId) void queryClient.invalidateQueries({ queryKey: profileKey(otherUserId) })
    },
  })

  function run(action: ChatSettingsAction) {
    if (action === "mute" || action === "unmute") mute.mutate(action === "mute")
    else if (action === "clear") clear.mutate()
    else if (otherUserId) block.mutate(action === "block")
  }

  return run
}
