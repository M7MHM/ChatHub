import type {
  ConversationListItem,
  CursorPage,
  LastMessagePreview,
  MessageType,
  UserSummary,
  UserTypingEvent,
} from "@/types/api";

export const currentUserId = "0b4f8c2e-6a51-4c1e-9f0d-3a7e5b9c1d20";

const me = { id: currentUserId, displayName: "Demo User" };

const user = (
  id: string,
  username: string,
  displayName: string,
  isOnline: boolean,
  lastSeenUtc: string | null = null,
): UserSummary => ({ id, username, displayName, avatarUrl: null, isOnline, lastSeenUtc });

const guid = (n: number) => `00000000-0000-4000-8000-${n.toString().padStart(12, "0")}`;

export interface MockData {
  page: CursorPage<ConversationListItem>;
  typing: UserTypingEvent[];
  fetchedAt: Date;
}

function build(now: Date): MockData {
  const minutesAgo = (minutes: number) => new Date(now.getTime() - minutes * 60_000);
  const daysAgo = (days: number, hours: number, minutes: number) => {
    const date = new Date(now);
    date.setDate(date.getDate() - days);
    date.setHours(hours, minutes, 0, 0);
    return date;
  };

  const sara = user("5e2a9d17-8c3b-4f6a-a1e2-7b9c0d4e6f81", "sara.ali", "Sara Ali", true);
  const omar = user("6f3b0e28-9d4c-4a7b-b2f3-8c0d1e5f7a92", "omar.hassan", "Omar Hassan", true);
  const mona = user("7a4c1f39-ae5d-4b8c-83a4-9d1e2f6a8b03", "mona", "منى", false, minutesAgo(90).toISOString());
  const lina = user("8b5d2a4a-bf6e-4c9d-94b5-ae2f3a7b9c14", "lina.m", "Lina Mostafa", false, minutesAgo(120).toISOString());
  const bot = user("9c6e3b5b-c07f-4dae-a5c6-bf3a4b8cad25", "chathub_bot", "ChatHub Bot", true);
  const youssef = user("ad7f4c6c-d18a-4ebf-b6d7-c04b5c9dbe36", "youssef", "Youssef Adel", false, daysAgo(2, 22, 10).toISOString());
  const nour = user("be8a5d7d-e29b-4fc0-87e8-d15c6daecf47", "nour.ibrahim", "Nour Ibrahim", false, daysAgo(4, 8, 45).toISOString());

  const message = (
    n: number,
    sender: { id: string; displayName: string },
    type: MessageType,
    text: string,
    sentAt: Date,
    isDeleted = false,
  ): LastMessagePreview => ({
    messageId: guid(n),
    senderId: sender.id,
    senderName: sender.displayName,
    type,
    text,
    isDeleted,
    sentAtUtc: sentAt.toISOString(),
  });

  const direct = (
    id: string,
    other: UserSummary,
    lastMessage: LastMessagePreview,
    extra: Partial<ConversationListItem> = {},
  ): ConversationListItem => ({
    id,
    type: "Direct",
    title: other.displayName,
    imageUrl: other.avatarUrl,
    otherUser: other,
    lastMessage,
    lastMessageAtUtc: lastMessage.sentAtUtc,
    unreadCount: 0,
    isMuted: false,
    ...extra,
  });

  const group = (
    id: string,
    title: string,
    lastMessage: LastMessagePreview,
    extra: Partial<ConversationListItem> = {},
  ): ConversationListItem => ({
    id,
    type: "Group",
    title,
    imageUrl: null,
    otherUser: null,
    lastMessage,
    lastMessageAtUtc: lastMessage.sentAtUtc,
    unreadCount: 0,
    isMuted: false,
    ...extra,
  });

  const items: ConversationListItem[] = [
    direct("c1a0f3e2-1b2c-4d5e-8f90-1a2b3c4d5e01", sara,
      message(1, sara, "Text", "Did you see the new designs?", minutesAgo(3)), { unreadCount: 1 }),
    group("c1a0f3e2-1b2c-4d5e-8f90-1a2b3c4d5e02", "Design Team",
      message(2, omar, "Text", "Pushed the new icons, take a look when you can", minutesAgo(12)), { unreadCount: 5 }),
    direct("c1a0f3e2-1b2c-4d5e-8f90-1a2b3c4d5e03", omar,
      message(3, me, "Text", "Sounds good, see you at 6", minutesAgo(45))),
    group("c1a0f3e2-1b2c-4d5e-8f90-1a2b3c4d5e04", "العائلة",
      message(4, mona, "Image", "[Image]", minutesAgo(130)), { unreadCount: 12, isMuted: true }),
    direct("c1a0f3e2-1b2c-4d5e-8f90-1a2b3c4d5e05", lina,
      message(5, me, "Text", "سأرسل لك الملف الليلة", daysAgo(1, 18, 30))),
    group("c1a0f3e2-1b2c-4d5e-8f90-1a2b3c4d5e06", "Weekend Trip",
      message(6, me, "Voice", "[Voice]", daysAgo(3, 20, 15))),
    direct("c1a0f3e2-1b2c-4d5e-8f90-1a2b3c4d5e07", bot,
      message(7, bot, "Text", "Welcome to ChatHub! Say hi to start your first conversation.", daysAgo(5, 9, 5))),
    direct("c1a0f3e2-1b2c-4d5e-8f90-1a2b3c4d5e08", youssef,
      message(8, youssef, "Text", "This message was deleted", daysAgo(12, 14, 40), true)),
    direct("c1a0f3e2-1b2c-4d5e-8f90-1a2b3c4d5e09", nour,
      message(9, nour, "File", "[File]", daysAgo(20, 11, 0))),
  ];

  return {
    page: { items, nextCursor: null, hasMore: false },
    typing: [{ conversationId: items[0].id, userId: sara.id }],
    fetchedAt: now,
  };
}

let data: MockData | undefined;

export function getMockData(): MockData {
  data ??= build(new Date());
  return data;
}
