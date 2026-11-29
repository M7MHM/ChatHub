"use client"

import { useEffect, type ReactNode } from "react"
import { useLiveUpdates } from "@/hooks/use-live-updates"
import { retainRealtime } from "@/lib/realtime"
import { getSession, subscribe } from "@/lib/session"

export function RealtimeProvider({ children }: { children: ReactNode }) {
  useEffect(() => {
    let release: (() => void) | null = null
    const sync = () => {
      const signedIn = getSession() !== null
      if (signedIn && !release) release = retainRealtime()
      if (!signedIn && release) {
        release()
        release = null
      }
    }

    sync()
    const unsubscribe = subscribe(sync)
    return () => {
      unsubscribe()
      release?.()
    }
  }, [])

  useLiveUpdates()

  return children
}
