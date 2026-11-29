import { SessionError } from "@/lib/session";

export type AuthErrorKey =
  | "invalidCredentials"
  | "tooManyAttempts"
  | "guestCapacity"
  | "guestDisabled"
  | "unavailable"
  | "generic";

const byCode: Record<string, AuthErrorKey> = {
  "Auth.InvalidCredentials": "invalidCredentials",
  "Guest.CapacityReached": "guestCapacity",
  "Guest.Disabled": "guestDisabled",
  "Session.BackendUnavailable": "unavailable",
};

export function authErrorKey(error: unknown): AuthErrorKey {
  if (!(error instanceof SessionError)) return error instanceof TypeError ? "unavailable" : "generic";

  const known = error.code ? byCode[error.code] : undefined;
  if (known) return known;
  if (error.status === 429) return "tooManyAttempts";
  if (error.status >= 502 && error.status <= 504) return "unavailable";
  return "generic";
}

export const DEFAULT_AFTER_LOGIN = "/chats";

export function safeNextPath(value: string | null, origin: string): string {
  if (!value?.startsWith("/")) return DEFAULT_AFTER_LOGIN;

  try {
    const url = new URL(value, origin);
    return url.origin === origin ? `${url.pathname}${url.search}${url.hash}` : DEFAULT_AFTER_LOGIN;
  } catch {
    return DEFAULT_AFTER_LOGIN;
  }
}
