import type { ConversationListItem } from "@/types/api";

export function totalUnread(items: ConversationListItem[]): number {
  return items.reduce((total, item) => (item.isMuted ? total : total + item.unreadCount), 0);
}
