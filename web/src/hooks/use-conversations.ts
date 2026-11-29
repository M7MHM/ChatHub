import { useMemo } from "react"
import { useInfiniteQuery, useQuery } from "@tanstack/react-query"
import { api } from "@/lib/api"
import type { ConversationDetailsResponse, ConversationListItem, CursorPage } from "@/types/api"

const PAGE_SIZE = 20

export function useConversations() {
  const query = useInfiniteQuery({
    queryKey: ["conversations"],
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
    queryKey: ["conversation", id],
    queryFn: ({ signal }) => api<ConversationDetailsResponse>(`/api/conversations/${encodeURIComponent(id)}`, { signal }),
  })
}
