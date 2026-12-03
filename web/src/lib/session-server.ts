import { isIP } from "node:net";
import { cookies } from "next/headers";
import { ACCESS_COOKIE, REFRESH_COOKIE, USER_COOKIE } from "@/lib/session-cookies";
import type { AuthResponse, ProblemDetails, Session, UserSummary } from "@/types/api";

const REFRESH_MARGIN_MS = 60_000;

type CookieStore = Awaited<ReturnType<typeof cookies>>;

export const noStore = { "Cache-Control": "no-store" };

function cookieOptions(maxAge: number) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    path: "/",
    secure: process.env.NODE_ENV === "production",
    maxAge,
  };
}

function secondsUntil(isoUtc: string): number {
  return Math.max(0, Math.floor((Date.parse(isoUtc) - Date.now()) / 1000));
}

function tokenExpiry(token: string): number | null {
  try {
    const payload = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString("utf8"));
    return typeof payload.exp === "number" ? payload.exp * 1000 : null;
  } catch {
    return null;
  }
}

function readUser(store: CookieStore): UserSummary | null {
  const value = store.get(USER_COOKIE)?.value;
  if (!value) return null;
  try {
    return JSON.parse(value) as UserSummary;
  } catch {
    return null;
  }
}

export function problem(status: number, code: string, title: string): Response {
  const body: ProblemDetails = { title, status, code };
  return Response.json(body, {
    status,
    headers: { ...noStore, "Content-Type": "application/problem+json" },
  });
}

export function rejectCrossSite(request: Request): Response | null {
  const site = request.headers.get("sec-fetch-site");
  if (!site || site === "same-origin" || site === "none") return null;
  return problem(403, "Session.CrossSite", "Cross-site session requests are not allowed.");
}

export function clientIp(request: Request): string | null {
  const first = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return first && isIP(first) ? first : null;
}

export interface BackendCall {
  body?: unknown;
  accessToken?: string;
  clientIp?: string | null;
  timeoutMs?: number;
}

export async function postBackend(
  path: string,
  { body, accessToken, clientIp, timeoutMs }: BackendCall = {},
): Promise<Response | null> {
  const base = process.env.BACKEND_URL;
  if (!base) throw new Error("BACKEND_URL is not set.");

  const headers: Record<string, string> = {};
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
  if (clientIp) headers["X-Forwarded-For"] = clientIp;

  try {
    return await fetch(new URL(path, base), {
      method: "POST",
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: timeoutMs === undefined ? undefined : AbortSignal.timeout(timeoutMs),
    });
  } catch {
    return null;
  }
}

export function backendUnavailable(): Response {
  return problem(502, "Session.BackendUnavailable", "The server could not be reached.");
}

export async function passThrough(response: Response, status = response.status): Promise<Response> {
  const headers = new Headers(noStore);
  for (const name of ["content-type", "retry-after"]) {
    const value = response.headers.get(name);
    if (value) headers.set(name, value);
  }
  return new Response(await response.text(), { status, headers });
}

export async function readAuth(response: Response): Promise<AuthResponse | null> {
  try {
    const auth = (await response.json()) as AuthResponse;
    return auth.accessToken && auth.refreshToken && auth.user ? auth : null;
  } catch {
    return null;
  }
}

export function saveSession(store: CookieStore, auth: AuthResponse): void {
  const refreshMaxAge = secondsUntil(auth.refreshTokenExpiresAtUtc);
  store.set(ACCESS_COOKIE, auth.accessToken, cookieOptions(secondsUntil(auth.accessTokenExpiresAtUtc)));
  store.set(REFRESH_COOKIE, auth.refreshToken, cookieOptions(refreshMaxAge));
  store.set(USER_COOKIE, JSON.stringify(auth.user), cookieOptions(refreshMaxAge));
}

export function clearSession(store: CookieStore): void {
  for (const name of [ACCESS_COOKIE, REFRESH_COOKIE, USER_COOKIE]) {
    if (store.has(name)) store.set(name, "", cookieOptions(0));
  }
}

export function readRefreshToken(store: CookieStore): string | null {
  return store.get(REFRESH_COOKIE)?.value || null;
}

export function readFreshSession(store: CookieStore): Session | null {
  const accessToken = store.get(ACCESS_COOKIE)?.value;
  const user = readUser(store);
  if (!accessToken || !user) return null;

  const expiresAt = tokenExpiry(accessToken);
  if (expiresAt === null || expiresAt - Date.now() <= REFRESH_MARGIN_MS) return null;

  return { accessToken, accessTokenExpiresAtUtc: new Date(expiresAt).toISOString(), user };
}

export function sessionResponse(session: Session | AuthResponse): Response {
  const body: Session = {
    accessToken: session.accessToken,
    accessTokenExpiresAtUtc: session.accessTokenExpiresAtUtc,
    user: session.user,
  };
  return Response.json(body, { headers: noStore });
}

export async function startSession(
  request: Request,
  backendPath: string,
  { body, accessToken }: Pick<BackendCall, "body" | "accessToken"> = {},
): Promise<Response> {
  const response = await postBackend(backendPath, { body, accessToken, clientIp: clientIp(request) });
  if (!response) return backendUnavailable();
  if (!response.ok) return passThrough(response);

  const auth = await readAuth(response);
  if (!auth) return backendUnavailable();

  saveSession(await cookies(), auth);
  return sessionResponse(auth);
}
