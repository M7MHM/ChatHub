import { ApiError, isRetryable } from "@/lib/api";

export type SendErrorKey = "blocked" | "notMember" | "notFound" | "guestRestricted" | "invalid" | "network" | "generic";

const byCode: Record<string, SendErrorKey> = {
  "Conversation.Blocked": "blocked",
  "Conversation.NotMember": "notMember",
  "Conversation.NotFound": "notFound",
  "Guest.Restricted": "guestRestricted",
};

export function sendErrorKey(error: unknown): SendErrorKey {
  if (error instanceof ApiError) {
    const known = error.code ? byCode[error.code] : undefined;
    if (known) return known;
    if (error.status === 400) return "invalid";
  }
  return isRetryable(error) ? "network" : "generic";
}
