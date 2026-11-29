import { useCallback, useMemo, useRef, useSyncExternalStore } from "react"
import { invokeRealtime } from "@/lib/realtime"

const TYPING_TIMEOUT_MS = 5_000
const TYPING_SIGNAL_MS = 3_000

export interface Typist {
  userId: string
  name: string | null
}

const none: readonly Typist[] = []
let typing: ReadonlyMap<string, readonly Typist[]> = new Map()
const expiry = new Map<string, ReturnType<typeof setTimeout>>()
const listeners = new Set<() => void>()

const slot = (conversationId: string, userId: string) => `${conversationId}:${userId}`

function publish(next: ReadonlyMap<string, readonly Typist[]>) {
  typing = next
  for (const listener of [...listeners]) listener()
}

function put(conversationId: string, typists: readonly Typist[]) {
  const next = new Map(typing)
  if (typists.length > 0) next.set(conversationId, typists)
  else next.delete(conversationId)
  publish(next)
}

function rename(conversationId: string, userId: string, name: string | null) {
  const current = typing.get(conversationId) ?? none
  const existing = current.find((typist) => typist.userId === userId)
  const resolved = name ?? existing?.name ?? null
  if (existing?.name === resolved) return
  put(
    conversationId,
    existing
      ? current.map((typist) => (typist.userId === userId ? { userId, name: resolved } : typist))
      : [...current, { userId, name: resolved }],
  )
}

export function noteTyping(conversationId: string, userId: string, name: string | null) {
  const key = slot(conversationId, userId)
  const fresh = !expiry.has(key)
  clearTimeout(expiry.get(key))
  expiry.set(key, setTimeout(() => stopTyping(conversationId, userId), TYPING_TIMEOUT_MS))
  rename(conversationId, userId, name)
  return fresh
}

export function nameTypist(conversationId: string, userId: string, name: string) {
  if (expiry.has(slot(conversationId, userId))) rename(conversationId, userId, name)
}

export function stopTyping(conversationId: string, userId: string) {
  const key = slot(conversationId, userId)
  if (!expiry.has(key)) return
  clearTimeout(expiry.get(key))
  expiry.delete(key)
  put(conversationId, (typing.get(conversationId) ?? none).filter((typist) => typist.userId !== userId))
}

export function clearTyping() {
  for (const timer of expiry.values()) clearTimeout(timer)
  expiry.clear()
  if (typing.size > 0) publish(new Map())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function useTypists(conversationId: string) {
  return useSyncExternalStore(
    subscribe,
    () => typing.get(conversationId) ?? none,
    () => none,
  )
}

export function useTypingSignal(conversationId: string) {
  const lastSent = useRef(0)

  const typed = useCallback(() => {
    const now = Date.now()
    if (now - lastSent.current < TYPING_SIGNAL_MS) return
    if (invokeRealtime("Typing", conversationId)) lastSent.current = now
  }, [conversationId])

  const sent = useCallback(() => {
    lastSent.current = 0
  }, [])

  return useMemo(() => ({ typed, sent }), [typed, sent])
}
