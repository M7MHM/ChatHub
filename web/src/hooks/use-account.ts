import { keepPreviousData, useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query"
import { updateProfile } from "@/hooks/use-conversations"
import { useDebouncedValue } from "@/hooks/use-groups"
import { meKey } from "@/hooks/use-me"
import { api, apiUpload, publicApi } from "@/lib/api"
import type {
  BlockedUserResponse,
  FileResponse,
  MeResponse,
  UsernameAvailabilityResponse,
  UsernameResponse,
} from "@/types/api"

export const DISPLAY_NAME_MAX_LENGTH = 100
export const BIO_MAX_LENGTH = 500
export const USERNAME_MIN_LENGTH = 3
export const USERNAME_MAX_LENGTH = 30

const blockedKey = ["blocked-users"] as const

function patchMe(queryClient: QueryClient, change: Partial<MeResponse>) {
  const previous = queryClient.getQueryData<MeResponse>(meKey)
  if (previous) queryClient.setQueryData<MeResponse>(meKey, { ...previous, ...change })
  return previous
}

async function syncMe(queryClient: QueryClient) {
  await queryClient.invalidateQueries({ queryKey: meKey, exact: true })
  const me = queryClient.getQueryData<MeResponse>(meKey)
  if (me) {
    updateProfile(queryClient, {
      id: me.id,
      username: me.username,
      displayName: me.displayName,
      avatarUrl: me.avatarUrl,
      isOnline: me.isOnline,
      lastSeenUtc: me.lastSeenUtc,
    })
  }
}

export interface ProfileChange {
  displayName: string
  bio: string | null
  avatar?: { file: File; previewUrl: string } | null
  removeAvatar?: boolean
}

export function useUpdateProfile() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ displayName, bio, avatar, removeAvatar }: ProfileChange) => {
      let avatarFileId: string | null = null
      if (avatar) {
        const form = new FormData()
        form.append("file", avatar.file, avatar.file.name)
        avatarFileId = (await apiUpload<FileResponse>("/api/files", form, { query: { purpose: "Avatar" } })).id
      }
      await api<void>("/api/users/me", {
        method: "PUT",
        body: { displayName, bio, avatarFileId, removeAvatar: removeAvatar ?? false },
      })
    },
    onMutate: async ({ displayName, bio, avatar, removeAvatar }) => {
      await queryClient.cancelQueries({ queryKey: meKey, exact: true })
      const change: Partial<MeResponse> = { displayName, bio }
      if (avatar) change.avatarUrl = avatar.previewUrl
      else if (removeAvatar) change.avatarUrl = null
      return patchMe(queryClient, change)
    },
    onError: (_error, _change, previous) => {
      if (previous) queryClient.setQueryData(meKey, previous)
    },
    onSettled: () => syncMe(queryClient),
  })
}

export function useUsernameAvailability(input: string, current: string) {
  const value = useDebouncedValue(input.trim().toLowerCase())
  const enabled = value.length > 0 && value !== current
  const query = useQuery({
    queryKey: ["username-availability", value],
    queryFn: ({ signal }) =>
      publicApi<UsernameAvailabilityResponse>("/api/users/username-availability", { query: { username: value }, signal }),
    enabled,
    staleTime: 10_000,
    retry: false,
    placeholderData: keepPreviousData,
  })
  const settled = enabled && value === input.trim().toLowerCase() && query.data?.username === value && !query.isPlaceholderData
  return { ...query, value, settled }
}

export function useChangeUsername() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (username: string) => api<UsernameResponse>("/api/users/me/username", { method: "PUT", body: { username } }),
    onSuccess: ({ username, nextChangeAtUtc }) => {
      patchMe(queryClient, { username, usernameChangeAvailableAtUtc: nextChangeAtUtc })
    },
    onSettled: () => syncMe(queryClient),
  })
}

function useMeToggle(path: string, field: "showLastSeen" | "emailNotificationsEnabled", bodyKey: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (value: boolean) => api<void>(path, { method: "PUT", body: { [bodyKey]: value } }),
    onMutate: async (value) => {
      await queryClient.cancelQueries({ queryKey: meKey, exact: true })
      return patchMe(queryClient, { [field]: value })
    },
    onError: (_error, _value, previous) => {
      if (previous) queryClient.setQueryData(meKey, previous)
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: meKey, exact: true }),
  })
}

export function usePrivacySetting() {
  return useMeToggle("/api/users/me/privacy", "showLastSeen", "showLastSeen")
}

export function useEmailDigestSetting() {
  return useMeToggle("/api/users/me/email-preferences", "emailNotificationsEnabled", "emailNotificationsEnabled")
}

export function useBlockedUsers() {
  return useQuery({
    queryKey: blockedKey,
    queryFn: ({ signal }) => api<BlockedUserResponse[]>("/api/users/me/blocked", { signal }),
  })
}

export function useUnblock() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (userId: string) => api<void>(`/api/users/${encodeURIComponent(userId)}/block`, { method: "DELETE" }),
    onSuccess: (_result, userId) => {
      queryClient.setQueryData<BlockedUserResponse[]>(blockedKey, (current) =>
        current?.filter((entry) => entry.user.id !== userId),
      )
      void queryClient.invalidateQueries({ queryKey: ["user", userId] })
    },
  })
}

export function useDeleteAccount() {
  return useMutation({
    mutationFn: () => api<void>("/api/users/me", { method: "DELETE" }),
  })
}
