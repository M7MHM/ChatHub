import { useEffect, useLayoutEffect, useRef, useSyncExternalStore } from "react"
import {
  getRealtimeState,
  onRealtimeEvent,
  subscribeRealtimeState,
  type RealtimeEvents,
  type RealtimeState,
} from "@/lib/realtime"

const serverState = (): RealtimeState => "idle"

export function useRealtimeState() {
  return useSyncExternalStore(subscribeRealtimeState, getRealtimeState, serverState)
}

export function useRealtimeEvent<K extends keyof RealtimeEvents>(
  name: K,
  handler: (payload: RealtimeEvents[K]) => void,
) {
  const latest = useRef(handler)

  useLayoutEffect(() => {
    latest.current = handler
  })

  useEffect(() => onRealtimeEvent(name, (payload) => latest.current(payload)), [name])
}
