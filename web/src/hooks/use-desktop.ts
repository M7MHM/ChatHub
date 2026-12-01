import { useCallback, useSyncExternalStore } from "react"

const DESKTOP_QUERY = "(min-width: 768px)"
const WIDE_QUERY = "(min-width: 1280px)"

function useMediaQuery(query: string) {
  const subscribe = useCallback(
    (listener: () => void) => {
      const list = window.matchMedia(query)
      list.addEventListener("change", listener)
      return () => list.removeEventListener("change", listener)
    },
    [query],
  )

  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => false,
  )
}

export function useDesktop() {
  return useMediaQuery(DESKTOP_QUERY)
}

export function useWide() {
  return useMediaQuery(WIDE_QUERY)
}
