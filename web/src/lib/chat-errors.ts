import { ApiError, isRetryable } from "@/lib/api";

export type SendErrorKey =
  | "blocked"
  | "notMember"
  | "notFound"
  | "replyMissing"
  | "guestRestricted"
  | "invalid"
  | "network"
  | "generic";

export type ActionErrorReason = "network" | "gone" | "notMember" | "other";

const byCode: Record<string, SendErrorKey> = {
  "Conversation.Blocked": "blocked",
  "Conversation.NotMember": "notMember",
  "Conversation.NotFound": "notFound",
  "Message.ReplyTargetNotFound": "replyMissing",
  "Guest.Restricted": "guestRestricted",
};

const actionReasons: Record<string, ActionErrorReason> = {
  "Message.NotFound": "gone",
  "Conversation.NotFound": "gone",
  "Conversation.NotMember": "notMember",
};

export function actionErrorReason(error: unknown): ActionErrorReason {
  if (error instanceof ApiError && error.code && actionReasons[error.code]) return actionReasons[error.code];
  return isRetryable(error) ? "network" : "other";
}

export function sendErrorKey(error: unknown): SendErrorKey {
  if (error instanceof ApiError) {
    const known = error.code ? byCode[error.code] : undefined;
    if (known) return known;
    if (error.status === 400) return "invalid";
  }
  return isRetryable(error) ? "network" : "generic";
}
