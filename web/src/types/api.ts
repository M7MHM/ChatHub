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

export interface MeResponse {
  id: string;
  username: string;
  displayName: string;
  email: string | null;
  emailVerified: boolean;
  emailNotificationsEnabled: boolean;
  phoneNumber: string | null;
  avatarUrl: string | null;
  bio: string | null;
  isOnline: boolean;
  lastSeenUtc: string | null;
  showLastSeen: boolean;
  usernameChangeAvailableAtUtc: string | null;
  isGuest: boolean;
  guestExpiresAtUtc: string | null;
  createdAtUtc: string;
}

export interface UserProfileResponse {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  bio: string | null;
  isOnline: boolean;
  lastSeenUtc: string | null;
  isBlockedByMe: boolean;
}

export interface UsernameResponse {
  username: string;
  nextChangeAtUtc: string | null;
}

export interface UsernameAvailabilityResponse {
  username: string;
  available: boolean;
  reason: "invalid" | "reserved" | "taken" | null;
}

export interface BlockedUserResponse {
  user: UserSummary;
  blockedAtUtc: string;
}

export interface AuthResponse {
  accessToken: string;
  accessTokenExpiresAtUtc: string;
  refreshToken: string;
  refreshTokenExpiresAtUtc: string;
  user: UserSummary;
}

export interface Session {
  accessToken: string;
  accessTokenExpiresAtUtc: string;
  user: UserSummary;
}

export interface ProblemDetails {
  type?: string;
  title?: string;
  status?: number;
  detail?: string;
  code?: string;
  errors?: Record<string, string[]>;
}

export interface LastMessagePreview {
  messageId: string;
  senderId: string;
  senderName: string;
  type: MessageType;
  text: string;
  isDeleted: boolean;
  sentAtUtc: string;
  fileName?: string | null;
  caption?: string | null;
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

export type GroupRole = "Member" | "Admin" | "Owner";

export interface AttachmentResponse {
  fileId: string;
  fileName: string;
  contentType: string;
  sizeBytes: number;
  url: string;
}

export interface ReplyPreview {
  messageId: string;
  senderName: string;
  text: string | null;
  type: MessageType;
  isDeleted: boolean;
}

export interface MessageResponse {
  id: string;
  conversationId: string;
  sender: UserSummary;
  type: MessageType;
  content: string | null;
  attachment: AttachmentResponse | null;
  replyTo: ReplyPreview | null;
  isEdited: boolean;
  isDeleted: boolean;
  createdAtUtc: string;
  editedAtUtc: string | null;
}

export interface FileResponse {
  id: string;
  fileName: string;
  contentType: string;
  sizeBytes: number;
  url: string;
}

export interface MessageDeletedEvent {
  conversationId: string;
  messageId: string;
}

export interface MessagesReadEvent {
  conversationId: string;
  userId: string;
  messageId: string;
  readAtUtc: string;
}

export interface MessagesDeliveredEvent {
  conversationId: string;
  userId: string;
  messageId: string;
}

export interface UserTypingEvent {
  conversationId: string;
  userId: string;
}

export interface PresenceChangedEvent {
  userId: string;
  isOnline: boolean;
  lastSeenUtc: string | null;
}

export interface ConversationUpdatedEvent {
  conversationId: string;
  title: string | null;
  imageUrl: string | null;
}

export interface ConversationMemberResponse {
  user: UserSummary;
  role: GroupRole;
  joinedAtUtc: string;
}

export interface MemberAddedEvent {
  conversationId: string;
  member: UserSummary;
  role: GroupRole;
}

export interface MemberRemovedEvent {
  conversationId: string;
  userId: string;
  reason: "Kicked" | "Left";
}

export interface MemberRoleChangedEvent {
  conversationId: string;
  userId: string;
  role: GroupRole;
}

export interface CreateDirectConversationResponse {
  conversationId: string;
  created: boolean;
}

export interface CreateGroupResponse {
  conversationId: string;
  memberIds: string[];
}

export interface ConversationDetailsResponse {
  id: string;
  type: ConversationType;
  title: string | null;
  imageUrl: string | null;
  otherUser: UserSummary | null;
  createdAtUtc: string;
  myRole: GroupRole;
  isMuted: boolean;
  members: ConversationMemberResponse[];
}
