import { useSyncExternalStore } from "react"

const DESKTOP_QUERY = "(min-width: 768px)"

function subscribe(listener: () => void) {
  const query = window.matchMedia(DESKTOP_QUERY)
  query.addEventListener("change", listener)
  return () => query.removeEventListener("change", listener)
}

export function useDesktop() {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(DESKTOP_QUERY).matches,
    () => false,
  )
}
