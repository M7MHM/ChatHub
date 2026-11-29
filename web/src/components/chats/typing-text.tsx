"use client"

import { useTranslations } from "next-intl"
import type { Typist } from "@/hooks/use-typing"

export function TypingText({ typists, isGroup }: { typists: readonly Typist[]; isGroup: boolean }) {
  const t = useTranslations("chats")
  const name = isGroup ? typists.find((typist) => typist.name)?.name : null

  if (!name) return t("typing")
  return t.rich("typingName", { name, sender: (chunks) => <bdi>{chunks}</bdi> })
}
