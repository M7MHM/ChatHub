import { ApiError } from "@/lib/api";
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

export type RegisterField = "displayName" | "username" | "contact" | "password";

export type RegisterErrorKey =
  | "nameInvalid"
  | "usernameTaken"
  | "usernameInvalid"
  | "usernameReserved"
  | "emailInvalid"
  | "phoneInvalid"
  | "contactRequired"
  | "contactInUse"
  | "weak";

export interface RegisterProblems {
  fields: Partial<Record<RegisterField, RegisterErrorKey>>;
  general: AuthErrorKey | null;
}

const registerFields: Record<string, (messages: string[]) => [RegisterField, RegisterErrorKey]> = {
  displayname: () => ["displayName", "nameInvalid"],
  username: (messages) => [
    "username",
    messages.some((message) => /reserved/i.test(message)) ? "usernameReserved" : "usernameInvalid",
  ],
  email: () => ["contact", "emailInvalid"],
  phonenumber: () => ["contact", "phoneInvalid"],
  contact: () => ["contact", "contactRequired"],
  password: () => ["password", "weak"],
};

export function registerProblems(error: unknown): RegisterProblems {
  if (error instanceof SessionError) {
    if (error.code === "Auth.ContactInUse") return { fields: { contact: "contactInUse" }, general: null };
    if (error.code === "User.UsernameTaken") return { fields: { username: "usernameTaken" }, general: null };
    if (error.status === 400 && error.problem?.errors) {
      const fields: RegisterProblems["fields"] = {};
      for (const [name, messages] of Object.entries(error.problem.errors)) {
        const map = registerFields[name.toLowerCase()];
        if (!map) continue;
        const [field, key] = map(messages);
        fields[field] ??= key;
      }
      if (Object.keys(fields).length > 0) return { fields, general: null };
    }
  }
  return { fields: {}, general: authErrorKey(error) };
}

function publicErrorKey(error: unknown): "tooManyAttempts" | "unavailable" | "generic" {
  if (error instanceof TypeError) return "unavailable";
  if (error instanceof ApiError) {
    if (error.status === 429) return "tooManyAttempts";
    if (error.status >= 500) return "unavailable";
  }
  return "generic";
}

export type ForgotErrorKey = "emailInvalid" | "tooManyAttempts" | "unavailable" | "generic";

export function forgotErrorKey(error: unknown): ForgotErrorKey {
  if (error instanceof ApiError && error.status === 400) return "emailInvalid";
  return publicErrorKey(error);
}

export type ResetLinkProblem = "invalid" | "expired" | "used";
export type ResetErrorKey = ResetLinkProblem | "weak" | "tooManyAttempts" | "unavailable" | "generic";

const resetCodes: Record<string, ResetLinkProblem> = {
  "Auth.InvalidResetToken": "invalid",
  "Auth.ResetTokenExpired": "expired",
  "Auth.ResetTokenUsed": "used",
};

export function resetErrorKey(error: unknown): ResetErrorKey {
  if (error instanceof ApiError) {
    const known = error.code ? resetCodes[error.code] : undefined;
    if (known) return known;
    if (error.status === 400) {
      const fields = Object.keys(error.errors ?? {}).map((field) => field.toLowerCase());
      if (fields.includes("newpassword")) return "weak";
      if (fields.includes("token")) return "invalid";
    }
  }
  return publicErrorKey(error);
}

export function isLinkProblem(key: ResetErrorKey): key is ResetLinkProblem {
  return key === "invalid" || key === "expired" || key === "used";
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
