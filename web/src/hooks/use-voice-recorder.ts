import { useCallback, useEffect, useRef, useState } from "react"
import { VOICE_MAX_MS, VOICE_MIN_MS, pickRecorderType, voiceFile } from "@/lib/voice"

export type RecorderProblem = "unsupported" | "insecure" | "denied" | "noMic" | "busy" | "failed" | "tooShort"

interface Session {
  recorder: MediaRecorder
  stream: MediaStream
  chunks: Blob[]
  startedAt: number
  send: boolean
}

function problemOf(error: unknown): RecorderProblem {
  const name = error instanceof DOMException ? error.name : ""
  if (name === "NotAllowedError" || name === "SecurityError") return "denied"
  if (name === "NotFoundError" || name === "OverconstrainedError") return "noMic"
  if (name === "NotReadableError" || name === "AbortError") return "busy"
  return "failed"
}

function stopTracks(stream: MediaStream) {
  for (const track of stream.getTracks()) track.stop()
}

export function useVoiceRecorder({
  onRecorded,
  onProblem,
}: {
  onRecorded: (file: File, durationMs: number) => void
  onProblem: (problem: RecorderProblem) => void
}) {
  const [state, setState] = useState<"idle" | "starting" | "recording">("idle")
  const [elapsed, setElapsed] = useState(0)
  const session = useRef<Session | null>(null)
  const startToken = useRef(0)
  const handlers = useRef({ onRecorded, onProblem })

  useEffect(() => {
    handlers.current = { onRecorded, onProblem }
  })

  const finish = useCallback((send: boolean) => {
    const current = session.current
    if (!current) return
    current.send = send
    if (current.recorder.state === "inactive") {
      stopTracks(current.stream)
      session.current = null
      setState("idle")
      return
    }
    current.recorder.stop()
  }, [])

  useEffect(() => {
    if (state !== "recording") return
    const timer = setInterval(() => {
      const current = session.current
      if (!current) return
      const ms = performance.now() - current.startedAt
      setElapsed(ms)
      if (ms >= VOICE_MAX_MS) finish(true)
    }, 200)
    return () => clearInterval(timer)
  }, [state, finish])

  useEffect(
    () => () => {
      startToken.current += 1
      const current = session.current
      session.current = null
      if (!current) return
      current.send = false
      if (current.recorder.state !== "inactive") current.recorder.stop()
      stopTracks(current.stream)
    },
    [],
  )

  async function start() {
    if (state !== "idle") return
    if (!window.isSecureContext) return handlers.current.onProblem("insecure")
    const type = pickRecorderType()
    if (!navigator.mediaDevices?.getUserMedia || !type) return handlers.current.onProblem("unsupported")

    const token = ++startToken.current
    setState("starting")
    let stream: MediaStream
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    } catch (error) {
      if (token === startToken.current) {
        setState("idle")
        handlers.current.onProblem(problemOf(error))
      }
      return
    }
    if (token !== startToken.current) {
      stopTracks(stream)
      return
    }

    let recorder: MediaRecorder
    try {
      recorder = new MediaRecorder(stream, { mimeType: type })
    } catch {
      stopTracks(stream)
      setState("idle")
      handlers.current.onProblem("unsupported")
      return
    }

    const current: Session = { recorder, stream, chunks: [], startedAt: performance.now(), send: false }
    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) current.chunks.push(event.data)
    }
    recorder.onstop = () => {
      stopTracks(stream)
      if (session.current === current) {
        session.current = null
        setState("idle")
        setElapsed(0)
      }
      if (!current.send) return
      const durationMs = Math.min(performance.now() - current.startedAt, VOICE_MAX_MS)
      if (durationMs < VOICE_MIN_MS || current.chunks.length === 0) {
        handlers.current.onProblem("tooShort")
        return
      }
      handlers.current.onRecorded(voiceFile(current.chunks, recorder.mimeType || type), durationMs)
    }
    recorder.onerror = () => {
      current.send = false
      if (recorder.state !== "inactive") recorder.stop()
      else stopTracks(stream)
      handlers.current.onProblem("failed")
    }

    session.current = current
    setElapsed(0)
    setState("recording")
    recorder.start(250)
  }

  const cancel = useCallback(() => {
    if (session.current) {
      finish(false)
      return
    }
    startToken.current += 1
    setState("idle")
  }, [finish])

  return {
    state,
    elapsed,
    start: () => void start(),
    send: () => finish(true),
    cancel,
  }
}
