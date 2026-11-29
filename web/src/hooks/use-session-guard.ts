import { useEffect } from "react"
import { useRouter } from "next/navigation"
import { getAccessToken, getSession, subscribe } from "@/lib/session"

export function useSessionGuard() {
  const router = useRouter()

  useEffect(() => {
    let active = true
    const here = `${window.location.pathname}${window.location.search}`

    getAccessToken().then(
      (token) => {
        if (active && token === null) router.replace(`/login?next=${encodeURIComponent(here)}`)
      },
      () => undefined,
    )

    const unsubscribe = subscribe(() => {
      if (active && getSession() === null) router.replace("/login")
    })

    return () => {
      active = false
      unsubscribe()
    }
  }, [router])
}
