import type { ProblemDetails, Session } from "@/types/api";

const LOCK_NAME = "chathub-session";
const REFRESH_MARGIN_MS = 60_000;

export class SessionError extends Error {
  readonly status: number;
  readonly code: string | null;
  readonly problem: ProblemDetails | null;

  constructor(status: number, problem: ProblemDetails | null) {
    super(problem?.detail ?? problem?.title ?? `Request failed with status ${status}.`);
    this.name = "SessionError";
    this.status = status;
    this.code = problem?.code ?? null;
    this.problem = problem;
  }
}

const LOGOUT_TIMEOUT_MS = 6_000;

let current: Session | null = null;
let expiresAt = 0;
let generation = 0;
let localQueue: Promise<unknown> = Promise.resolve();
const listeners = new Set<() => void>();

const channel =
  typeof window !== "undefined" && "BroadcastChannel" in window ? new BroadcastChannel(LOCK_NAME) : null;
channel?.addEventListener("message", (event: MessageEvent<Session | null>) => setSession(event.data));

function setSession(next: Session | null, broadcast = false): void {
  if (broadcast) channel?.postMessage(next);
  if (next === current) return;
  current = next;
  expiresAt = next ? Date.parse(next.accessTokenExpiresAtUtc) : 0;
  for (const listener of listeners) listener();
}

function freshToken(): string | null {
  return current && expiresAt - Date.now() > REFRESH_MARGIN_MS ? current.accessToken : null;
}

async function withLock<T>(task: () => Promise<T>): Promise<T> {
  if (navigator.locks) return await navigator.locks.request(LOCK_NAME, task);

  const run = localQueue.then(task, task);
  localQueue = run.catch(() => undefined);
  return run;
}

async function toError(response: Response): Promise<SessionError> {
  const problem = (await response.json().catch(() => null)) as ProblemDetails | null;
  return new SessionError(response.status, problem);
}

async function fetchSession(rejectedToken?: string): Promise<Session | null> {
  const startedAt = generation;
  const response = await fetch("/api/session", {
    cache: "no-store",
    headers: rejectedToken ? { "X-Rejected-Token": rejectedToken } : undefined,
  });
  if (startedAt !== generation) return null;
  if (response.status === 401) {
    setSession(null);
    return null;
  }
  if (!response.ok) throw await toError(response);

  const session = (await response.json()) as Session;
  setSession(session);
  return session;
}

async function start(path: string, body?: unknown, accessToken?: string): Promise<Session> {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
  const response = await fetch(path, {
    method: "POST",
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok) throw await toError(response);

  const session = (await response.json()) as Session;
  setSession(session, true);
  return session;
}

export function getSession(): Session | null {
  return current;
}

export function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export async function getAccessToken(): Promise<string | null> {
  const token = freshToken();
  if (token) return token;

  return withLock(async () => freshToken() ?? (await fetchSession())?.accessToken ?? null);
}

export function refreshAccessToken(rejectedToken: string): Promise<string | null> {
  return withLock(async () => {
    const token = freshToken();
    if (token && token !== rejectedToken) return token;
    return (await fetchSession(rejectedToken))?.accessToken ?? null;
  });
}

export function login(identifier: string, password: string): Promise<Session> {
  return withLock(() => start("/api/session/login", { identifier, password }));
}

export interface RegisterInput {
  displayName: string;
  username: string;
  email: string | null;
  phoneNumber: string | null;
  password: string;
}

export function register(input: RegisterInput): Promise<Session> {
  return withLock(() => start("/api/session/register", input));
}

export function continueAsGuest(): Promise<Session> {
  return withLock(() => start("/api/session/guest"));
}

export function changePassword(currentPassword: string, newPassword: string): Promise<Session> {
  return withLock(async () => {
    const token = freshToken() ?? (await fetchSession())?.accessToken;
    if (!token) throw new SessionError(401, { status: 401, code: "Session.None", title: "There is no active session." });
    return start("/api/session/change-password", { currentPassword, newPassword }, token);
  });
}

export async function logout(): Promise<void> {
  generation += 1;
  setSession(null, true);
  await fetch("/api/session/logout", { method: "POST", signal: AbortSignal.timeout(LOGOUT_TIMEOUT_MS) }).catch(
    () => undefined,
  );
}
