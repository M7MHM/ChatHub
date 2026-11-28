import { useSyncExternalStore } from "react"
import { getMockData, type MockData } from "@/mocks/conversations"

const subscribe = () => () => {}

export function useConversations(): MockData | null {
  const inBrowser = useSyncExternalStore(subscribe, () => true, () => false)
  return inBrowser ? getMockData() : null
}
