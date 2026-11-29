"use client"

import { useLayoutEffect, useRef, useState, type KeyboardEvent } from "react"
import { SendHorizontal } from "lucide-react"
import { useTranslations } from "next-intl"
import { Button } from "@/components/ui/button"

export function Composer({ onSend, onTyping }: { onSend: (text: string) => void; onTyping?: () => void }) {
  const t = useTranslations("chat")
  const [text, setText] = useState("")
  const field = useRef<HTMLTextAreaElement>(null)
  const canSend = text.trim().length > 0

  useLayoutEffect(() => {
    const element = field.current
    if (!element) return
    element.style.height = "auto"
    element.style.height = `${element.scrollHeight}px`
  }, [text])

  function send() {
    const value = text.trim()
    if (!value) return
    onSend(value)
    setText("")
    field.current?.focus()
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return
    if (window.matchMedia("(max-width: 767px)").matches) return
    event.preventDefault()
    send()
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        send()
      }}
      className="flex shrink-0 items-end gap-2 p-3 pb-[max(1rem,env(safe-area-inset-bottom))]"
    >
      <div className="flex min-h-[52px] min-w-0 flex-1 items-center rounded-[26px] border bg-header p-1.5 shadow-elev transition-colors duration-150 focus-within:border-primary">
        <textarea
          ref={field}
          rows={1}
          maxLength={4000}
          value={text}
          onChange={(event) => {
            setText(event.target.value)
            if (event.target.value.trim()) onTyping?.()
          }}
          onKeyDown={onKeyDown}
          placeholder={t("placeholder")}
          aria-label={t("placeholder")}
          className="max-h-[calc(5lh+1rem)] min-h-10 w-full min-w-0 resize-none bg-transparent px-3 py-2 text-base leading-normal outline-none placeholder:text-muted-foreground md:text-[15px]"
        />
      </div>
      <Button type="submit" size="round" disabled={!canSend} aria-label={t("send")} className="shrink-0">
        <SendHorizontal className="rtl:-scale-x-100" />
      </Button>
    </form>
  )
}
