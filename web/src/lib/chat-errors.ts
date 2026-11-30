import { ApiError, isRetryable } from "@/lib/api";

export type SendErrorKey =
  | "blocked"
  | "notMember"
  | "notFound"
  | "replyMissing"
  | "guestRestricted"
  | "unsupportedFile"
  | "fileTooLarge"
  | "fileContentMismatch"
  | "fileEmpty"
  | "fileTypeMismatch"
  | "fileUnavailable"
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
  "File.TypeMismatch": "fileTypeMismatch",
  "File.NotFound": "fileUnavailable",
  "File.NotOwned": "fileUnavailable",
  "File.WrongPurpose": "fileUnavailable",
  "File.AlreadyAttached": "fileUnavailable",
};

const uploadProblems: [RegExp, SendErrorKey][] = [
  [/not allowed/i, "unsupportedFile"],
  [/exceeds the maximum size/i, "fileTooLarge"],
  [/does not match its type/i, "fileContentMismatch"],
  [/is empty/i, "fileEmpty"],
];

function uploadProblem(error: ApiError): SendErrorKey | undefined {
  if (error.status === 413) return "fileTooLarge";
  const messages = Object.entries(error.errors ?? {})
    .filter(([field]) => field.toLowerCase() === "file")
    .flatMap(([, values]) => values);
  for (const message of messages) {
    const match = uploadProblems.find(([pattern]) => pattern.test(message));
    if (match) return match[1];
  }
  return undefined;
}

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
    const known = (error.code ? byCode[error.code] : undefined) ?? uploadProblem(error);
    if (known) return known;
    if (error.status === 400) return "invalid";
  }
  return isRetryable(error) ? "network" : "generic";
}
