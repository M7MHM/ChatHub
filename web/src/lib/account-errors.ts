import { ApiError, isRetryable } from "@/lib/api";
import { groupErrorKey } from "@/lib/chat-errors";
import { SessionError } from "@/lib/session";

export type ProfileErrorKey =
  | "displayNameInvalid"
  | "bioTooLong"
  | "unsupportedFile"
  | "fileTooLarge"
  | "fileContentMismatch"
  | "fileEmpty"
  | "fileUnavailable"
  | "network"
  | "generic";

export type UsernameErrorKey = "taken" | "invalid" | "reserved" | "tooSoon" | "restricted" | "network" | "generic";

export type PasswordErrorKey =
  | "wrongCurrent"
  | "weak"
  | "same"
  | "restricted"
  | "tooManyAttempts"
  | "unavailable"
  | "generic";

const fieldErrors = (error: ApiError | SessionError, field: string) => {
  const errors = error instanceof ApiError ? error.errors : error.problem?.errors;
  return Object.entries(errors ?? {})
    .filter(([name]) => name.toLowerCase() === field.toLowerCase())
    .flatMap(([, messages]) => messages);
};

export function profileErrorKey(error: unknown): ProfileErrorKey {
  if (error instanceof ApiError && error.status === 400) {
    if (fieldErrors(error, "DisplayName").length > 0) return "displayNameInvalid";
    if (fieldErrors(error, "Bio").length > 0) return "bioTooLong";
  }
  if (error instanceof ApiError && error.status === 422) {
    if (/display name/i.test(error.detail ?? "")) return "displayNameInvalid";
    if (/bio/i.test(error.detail ?? "")) return "bioTooLong";
  }
  const key = groupErrorKey(error);
  switch (key) {
    case "unsupportedFile":
    case "fileTooLarge":
    case "fileContentMismatch":
    case "fileEmpty":
    case "fileUnavailable":
    case "network":
      return key;
    default:
      return "generic";
  }
}

const usernameCodes: Record<string, UsernameErrorKey> = {
  "User.UsernameTaken": "taken",
  "User.UsernameInvalid": "invalid",
  "User.UsernameReserved": "reserved",
  "User.UsernameChangeTooSoon": "tooSoon",
  "Guest.Restricted": "restricted",
};

export function usernameErrorKey(error: unknown): UsernameErrorKey {
  if (error instanceof ApiError) {
    const known = error.code ? usernameCodes[error.code] : undefined;
    if (known) return known;
    if (error.status === 400) return "invalid";
  }
  return isRetryable(error) ? "network" : "generic";
}

export function passwordErrorKey(error: unknown): PasswordErrorKey {
  if (!(error instanceof SessionError)) return error instanceof TypeError ? "unavailable" : "generic";
  if (error.code === "Auth.InvalidCurrentPassword") return "wrongCurrent";
  if (error.code === "Guest.Restricted") return "restricted";
  if (error.status === 429) return "tooManyAttempts";
  if (error.status >= 502 && error.status <= 504) return "unavailable";
  if (error.status === 400) {
    const messages = fieldErrors(error, "NewPassword");
    if (messages.some((message) => /different/i.test(message))) return "same";
    if (messages.length > 0) return "weak";
    if (fieldErrors(error, "CurrentPassword").length > 0) return "wrongCurrent";
  }
  return "generic";
}

export type VerificationErrorKey = "alreadyVerified" | "noEmail" | "throttled" | "restricted" | "network" | "generic";

const verificationCodes: Record<string, VerificationErrorKey> = {
  "Auth.EmailAlreadyVerified": "alreadyVerified",
  "Auth.NoEmailToVerify": "noEmail",
  "Auth.VerificationThrottled": "throttled",
  "Guest.Restricted": "restricted",
};

export function verificationErrorKey(error: unknown): VerificationErrorKey {
  if (error instanceof ApiError) {
    const known = error.code ? verificationCodes[error.code] : undefined;
    if (known) return known;
    if (error.status === 429) return "throttled";
  }
  return isRetryable(error) ? "network" : "generic";
}

export function retryableKey(error: unknown): "network" | "generic" {
  return isRetryable(error) ? "network" : "generic";
}
