import { useSyncExternalStore } from "react"

const TICK_MS = 60_000
const listeners = new Set<() => void>()
let now = 0
let started = false

function getSnapshot() {
  if (!started) {
    started = true
    now = Date.now()
    setInterval(() => {
      now = Date.now()
      for (const listener of listeners) listener()
    }, TICK_MS)
  }
  return now
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

const getServerSnapshot = () => 0

export function useNow(): number {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
}
