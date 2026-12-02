import { useQuery } from "@tanstack/react-query"
import { useHydrated } from "@/hooks/use-hydrated"
import { api } from "@/lib/api"
import type { MeResponse } from "@/types/api"

export const meKey = ["me"] as const

export function useMe({ refetchOnFocus = false }: { refetchOnFocus?: boolean } = {}) {
  const query = useQuery({
    queryKey: meKey,
    queryFn: ({ signal }) => api<MeResponse>("/api/users/me", { signal }),
    refetchOnWindowFocus: refetchOnFocus ? "always" : undefined,
  })
  const hydrated = useHydrated()
  if (hydrated) return query
  return { ...query, data: undefined, status: "pending", isPending: true, isSuccess: false, isError: false } as typeof query
}
