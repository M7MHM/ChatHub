import { useSyncExternalStore } from "react"
import { getMockData, type MockData } from "@/mocks/conversations"
import { getMockThread, type MockThread } from "@/mocks/messages"
import type { ConversationListItem } from "@/types/api"

const subscribe = () => () => {}

function useInBrowser() {
  return useSyncExternalStore(subscribe, () => true, () => false)
}

export function useConversations(): MockData | null {
  return useInBrowser() ? getMockData() : null
}

export interface ConversationView {
  item: ConversationListItem | null
  thread: MockThread | null
  typing: boolean
  now: Date
}

export function useConversation(id: string): ConversationView | null {
  if (!useInBrowser()) return null
  const data = getMockData()
  return {
    item: data.page.items.find((entry) => entry.id === id) ?? null,
    thread: getMockThread(id),
    typing: data.typing.some((event) => event.conversationId === id),
    now: data.fetchedAt,
  }
}
