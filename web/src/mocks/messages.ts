import { currentUserId, getMockData } from "@/mocks/conversations";
import type {
  ConversationDetailsResponse,
  ConversationListItem,
  CursorPage,
  GroupRole,
  LastMessagePreview,
  MemberReadState,
  MessageResponse,
  UserSummary,
} from "@/types/api";

export interface MockThread {
  details: ConversationDetailsResponse;
  page: CursorPage<MessageResponse>;
  readState: MemberReadState[];
}

const ids = {
  sara: "c1a0f3e2-1b2c-4d5e-8f90-1a2b3c4d5e01",
  design: "c1a0f3e2-1b2c-4d5e-8f90-1a2b3c4d5e02",
  omar: "c1a0f3e2-1b2c-4d5e-8f90-1a2b3c4d5e03",
  lina: "c1a0f3e2-1b2c-4d5e-8f90-1a2b3c4d5e05",
};

export const currentUser: UserSummary = {
  id: currentUserId,
  username: "demo",
  displayName: "Demo User",
  avatarUrl: null,
  isOnline: true,
  lastSeenUtc: null,
};

function build(): Record<string, MockThread> {
  const { page, fetchedAt: now } = getMockData();
  const item = (id: string) => page.items.find((entry) => entry.id === id) as ConversationListItem;
  const sara = item(ids.sara).otherUser as UserSummary;
  const omar = item(ids.omar).otherUser as UserSummary;
  const lina = item(ids.lina).otherUser as UserSummary;
  const me = currentUser;

  const minutesAgo = (minutes: number) => new Date(now.getTime() - minutes * 60_000);
  const yesterdayAt = (hours: number, minutes: number) => {
    const date = new Date(now);
    date.setDate(date.getDate() - 1);
    date.setHours(hours, minutes, 0, 0);
    return date;
  };
  const longAgo = new Date(now.getTime() - 30 * 86_400_000);

  let n = 100;
  const message = (
    conversationId: string,
    sender: UserSummary,
    at: Date,
    content: string | null,
    extra: Partial<MessageResponse> = {},
  ): MessageResponse => ({
    id: `00000000-0000-4000-8000-${(n++).toString().padStart(12, "0")}`,
    conversationId,
    sender: { ...sender, isOnline: false, lastSeenUtc: null },
    type: "Text",
    content,
    attachment: null,
    replyTo: null,
    isEdited: false,
    isDeleted: false,
    createdAtUtc: at.toISOString(),
    editedAtUtc: null,
    ...extra,
  });

  const lastOf = (conversationId: string, sender: UserSummary): MessageResponse => {
    const last = item(conversationId).lastMessage as LastMessagePreview;
    return { ...message(conversationId, sender, new Date(last.sentAtUtc), last.text), id: last.messageId };
  };

  const state = (
    userId: string,
    read: MessageResponse | null,
    delivered: MessageResponse | null = read,
  ): MemberReadState => ({
    userId,
    lastReadMessageId: read?.id ?? null,
    lastReadMessageAtUtc: read?.createdAtUtc ?? null,
    lastDeliveredMessageId: delivered?.id ?? null,
    lastDeliveredMessageAtUtc: delivered?.createdAtUtc ?? null,
  });

  const member = (user: UserSummary, role: GroupRole) => ({ user, role, joinedAtUtc: longAgo.toISOString() });

  const details = (
    id: string,
    other: UserSummary | null,
    members: ConversationDetailsResponse["members"],
  ): ConversationDetailsResponse => ({
    id,
    type: other ? "Direct" : "Group",
    title: item(id).title,
    imageUrl: null,
    otherUser: other,
    createdAtUtc: longAgo.toISOString(),
    myRole: members.find((entry) => entry.user.id === me.id)?.role ?? "Member",
    isMuted: false,
    members,
  });

  const thread = (
    info: ConversationDetailsResponse,
    chronological: MessageResponse[],
    readState: MemberReadState[],
  ): MockThread => ({
    details: info,
    page: { items: [...chronological].reverse(), nextCursor: null, hasMore: false },
    readState,
  });

  const s1 = message(ids.sara, sara, yesterdayAt(21, 10), "Are you free tomorrow to go over the onboarding screens?");
  const s2 = message(ids.sara, me, yesterdayAt(21, 12), "Yes, after lunch works for me");
  const s3 = message(ids.sara, me, yesterdayAt(21, 13), "Send me the latest file when you get a chance");
  const s4 = message(ids.sara, sara, yesterdayAt(21, 30), "Will do 👍");
  const s5 = message(ids.sara, me, minutesAgo(50), "Morning! Did you get a chance to look at the RTL layout?");
  const s6 = message(ids.sara, sara, minutesAgo(48), "Not yet, checking it now");
  const s7 = message(ids.sara, sara, minutesAgo(20), "النسخة العربية تبدو رائعة، الاتجاه صحيح في كل الشاشات");
  const s8 = lastOf(ids.sara, sara);

  const o1 = message(ids.omar, omar, minutesAgo(70), "Are we still on for tonight?");
  const o2 = message(ids.omar, omar, minutesAgo(69), "The place near the office");
  const o3 = message(ids.omar, me, minutesAgo(52), "Yes! What time works for you?");
  const o4 = message(ids.omar, omar, minutesAgo(47), "6 works?");
  const o5 = lastOf(ids.omar, me);

  const d1 = message(ids.design, lina, yesterdayAt(16, 0), "Uploaded the new color tokens");
  const d2 = message(
    ids.design,
    lina,
    yesterdayAt(16, 1),
    "https://design.example.com/chathub/tokens/v3/final-final-really-final-version-with-dark-mode-and-rtl-support-2026-11",
  );
  const d3 = message(ids.design, sara, yesterdayAt(16, 20), "Looks great in dark mode", {
    isEdited: true,
    editedAtUtc: yesterdayAt(16, 24).toISOString(),
  });
  const d4 = message(ids.design, me, yesterdayAt(16, 40), "Merged them into the web app");
  const d5 = message(ids.design, omar, minutesAgo(40), null, { isDeleted: true });
  const d6 = message(ids.design, omar, minutesAgo(30), "Should we use the same purple for links?");
  const d7 = message(ids.design, me, minutesAgo(25), "Yes, brand-text is meant for that");
  const d8 = lastOf(ids.design, omar);

  return {
    [ids.sara]: thread(
      details(ids.sara, sara, [member(me, "Member"), member(sara, "Member")]),
      [s1, s2, s3, s4, s5, s6, s7, s8],
      [state(me.id, s8), state(sara.id, s5)],
    ),
    [ids.omar]: thread(
      details(ids.omar, omar, [member(me, "Member"), member(omar, "Member")]),
      [o1, o2, o3, o4, o5],
      [state(me.id, o5), state(omar.id, o4, o5)],
    ),
    [ids.design]: thread(
      details(ids.design, null, [
        member(omar, "Owner"),
        member(me, "Admin"),
        member(sara, "Member"),
        member(lina, "Member"),
      ]),
      [d1, d2, d3, d4, d5, d6, d7, d8],
      [state(omar.id, d8), state(me.id, d8), state(sara.id, d4, d7), state(lina.id, d4, d7)],
    ),
  };
}

let threads: Record<string, MockThread> | undefined;

export function getMockThread(conversationId: string): MockThread | null {
  threads ??= build();
  return threads[conversationId] ?? null;
}
