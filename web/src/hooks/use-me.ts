import { useQuery } from "@tanstack/react-query"
import { api } from "@/lib/api"
import type { MeResponse } from "@/types/api"

export const meKey = ["me"] as const

export function useMe() {
  return useQuery({
    queryKey: meKey,
    queryFn: ({ signal }) => api<MeResponse>("/api/users/me", { signal }),
  })
}
