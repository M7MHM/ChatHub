import { ChatsSection } from "@/components/chats/chats-section";

export default function ChatsLayout({ children }: LayoutProps<"/chats">) {
  return <ChatsSection>{children}</ChatsSection>;
}
