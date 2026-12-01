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

export type GroupErrorKey =
  | "blocked"
  | "guestRestricted"
  | "userNotFound"
  | "notMember"
  | "notFound"
  | "self"
  | "alreadyMember"
  | "ownerMustTransfer"
  | "notAllowed"
  | "titleInvalid"
  | "unsupportedFile"
  | "fileTooLarge"
  | "fileContentMismatch"
  | "fileEmpty"
  | "fileUnavailable"
  | "network"
  | "generic";

const groupByCode: Record<string, GroupErrorKey> = {
  "Conversation.Blocked": "blocked",
  "Conversation.NotMember": "notMember",
  "Conversation.NotFound": "notFound",
  "Conversation.CannotChatWithSelf": "self",
  "Guest.Restricted": "guestRestricted",
  "User.NotFound": "userNotFound",
  "File.NotFound": "fileUnavailable",
  "File.NotOwned": "fileUnavailable",
  "File.WrongPurpose": "fileUnavailable",
  "File.AlreadyAttached": "fileUnavailable",
  "File.TypeMismatch": "unsupportedFile",
};

const ruleProblems: [RegExp, GroupErrorKey][] = [
  [/already a member/i, "alreadyMember"],
  [/transfer ownership before leaving/i, "ownerMustTransfer"],
  [/not an active member/i, "notMember"],
];

export function groupErrorKey(error: unknown): GroupErrorKey {
  if (error instanceof ApiError) {
    const known = error.code ? groupByCode[error.code] : undefined;
    if (known) return known;
    const upload = uploadProblem(error);
    if (upload === "unsupportedFile" || upload === "fileTooLarge" || upload === "fileContentMismatch" || upload === "fileEmpty")
      return upload;
    if (error.status === 422) return ruleProblems.find(([pattern]) => pattern.test(error.detail ?? ""))?.[1] ?? "notAllowed";
    if (error.status === 400 && Object.keys(error.errors ?? {}).some((field) => field.toLowerCase() === "title"))
      return "titleInvalid";
  }
  return isRetryable(error) ? "network" : "generic";
}

export function sendErrorKey(error: unknown): SendErrorKey {
  if (error instanceof ApiError) {
    const known = (error.code ? byCode[error.code] : undefined) ?? uploadProblem(error);
    if (known) return known;
    if (error.status === 400) return "invalid";
  }
  return isRetryable(error) ? "network" : "generic";
}
