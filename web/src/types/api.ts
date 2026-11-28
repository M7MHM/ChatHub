export type ConversationType = "Direct" | "Group";

export type MessageType = "Text" | "Image" | "File" | "Voice" | "System";

export interface CursorPage<T> {
  items: T[];
  nextCursor: string | null;
  hasMore: boolean;
}

export interface UserSummary {
  id: string;
  username: string | null;
  displayName: string;
  avatarUrl: string | null;
  isOnline: boolean;
  lastSeenUtc: string | null;
}

export interface LastMessagePreview {
  messageId: string;
  senderId: string;
  senderName: string;
  type: MessageType;
  text: string;
  isDeleted: boolean;
  sentAtUtc: string;
}

export interface ConversationListItem {
  id: string;
  type: ConversationType;
  title: string | null;
  imageUrl: string | null;
  otherUser: UserSummary | null;
  lastMessage: LastMessagePreview | null;
  lastMessageAtUtc: string | null;
  unreadCount: number;
  isMuted: boolean;
}

export interface MemberReadState {
  userId: string;
  lastReadMessageId: string | null;
  lastReadMessageAtUtc: string | null;
  lastDeliveredMessageId: string | null;
  lastDeliveredMessageAtUtc: string | null;
}

export interface UserTypingEvent {
  conversationId: string;
  userId: string;
}
