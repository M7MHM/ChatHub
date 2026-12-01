"use client"

import { createContext, useCallback, useContext, useEffect, useRef, type ReactNode } from "react"
import { useRouter, useSelectedLayoutSegment } from "next/navigation"
import { ConversationList } from "@/components/chats/conversation-list"
import { NewChatProvider } from "@/components/chats/new-chat"
import { cn } from "@/lib/utils"

const BackToListContext = createContext<() => void>(() => {})

export function useBackToList() {
  return useContext(BackToListContext)
}

export function ChatsSection({ children }: { children: ReactNode }) {
  const activeId = useSelectedLayoutSegment()
  const router = useRouter()
  const sawList = useRef(false)

  useEffect(() => {
    if (activeId === null) sawList.current = true
  }, [activeId])

  const backToList = useCallback(() => {
    if (sawList.current) router.back()
    else router.replace("/chats")
  }, [router])

  return (
    <BackToListContext value={backToList}>
      <NewChatProvider>
        <div className="h-full md:grid md:grid-cols-[300px_minmax(0,1fr)] lg:grid-cols-[minmax(320px,380px)_minmax(0,1fr)]">
          <div className={cn("h-full min-h-0", activeId !== null && "max-md:hidden")}>
            <ConversationList activeId={activeId} />
          </div>
          <main className={cn("h-full min-h-0 min-w-0 bg-panel", activeId === null && "max-md:hidden")}>
            {children}
          </main>
        </div>
      </NewChatProvider>
    </BackToListContext>
  )
}
