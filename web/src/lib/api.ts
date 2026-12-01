import { SessionError, getAccessToken, logout, refreshAccessToken } from "@/lib/session";
import type { ProblemDetails } from "@/types/api";

const API_URL = process.env.NEXT_PUBLIC_API_URL?.replace(/\/+$/, "");

export const SESSION_EXPIRED = "Session.Expired";

export class ApiError extends Error {
  readonly status: number;
  readonly code: string | null;
  readonly title: string | null;
  readonly detail: string | null;
  readonly errors: Record<string, string[]> | null;

  constructor(status: number, problem: ProblemDetails | null) {
    super(problem?.detail ?? problem?.title ?? `Request failed with status ${status}.`);
    this.name = "ApiError";
    this.status = status;
    this.code = problem?.code ?? null;
    this.title = problem?.title ?? null;
    this.detail = problem?.detail ?? null;
    this.errors = problem?.errors ?? null;
  }
}

type QueryValue = string | number | boolean | null | undefined;

export interface ApiOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  query?: Record<string, QueryValue>;
  body?: unknown;
  signal?: AbortSignal;
}

function buildUrl(path: string, query: ApiOptions["query"]): string {
  if (!API_URL) throw new Error("NEXT_PUBLIC_API_URL is not set.");
  const url = new URL(`${API_URL}${path}`);
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== null && value !== undefined) url.searchParams.set(key, String(value));
  }
  return url.toString();
}

function send(url: string, options: ApiOptions, token: string): Promise<Response> {
  const hasBody = options.body !== undefined;
  return fetch(url, {
    method: options.method ?? "GET",
    headers: {
      Accept: "application/json",
      Authorization: `Bearer ${token}`,
      ...(hasBody ? { "Content-Type": "application/json" } : {}),
    },
    body: hasBody ? JSON.stringify(options.body) : undefined,
    signal: options.signal,
  });
}

const sessionExpired = () => new ApiError(401, { status: 401, code: SESSION_EXPIRED, title: "The session has expired." });

export async function api<T>(path: string, options: ApiOptions = {}): Promise<T> {
  const url = buildUrl(path, options.query);

  let token = await getAccessToken();
  if (!token) throw sessionExpired();

  let response = await send(url, options, token);
  if (response.status === 401) {
    token = await refreshAccessToken(token);
    if (!token) throw sessionExpired();
    response = await send(url, options, token);
    if (response.status === 401) {
      await logout().catch(() => undefined);
      throw sessionExpired();
    }
  }

  if (!response.ok) {
    const problem = (await response.json().catch(() => null)) as ProblemDetails | null;
    throw new ApiError(response.status, problem);
  }
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

export async function publicApi<T>(path: string, options: ApiOptions = {}): Promise<T> {
  const hasBody = options.body !== undefined;
  const response = await fetch(buildUrl(path, options.query), {
    method: options.method ?? "GET",
    headers: { Accept: "application/json", ...(hasBody ? { "Content-Type": "application/json" } : {}) },
    body: hasBody ? JSON.stringify(options.body) : undefined,
    signal: options.signal,
  });
  if (!response.ok) {
    const problem = (await response.json().catch(() => null)) as ProblemDetails | null;
    throw new ApiError(response.status, problem);
  }
  if (response.status === 204) return undefined as T;
  return (await response.json().catch(() => undefined)) as T;
}

export interface UploadOptions {
  query?: ApiOptions["query"];
  signal?: AbortSignal;
  onProgress?: (fraction: number) => void;
}

interface UploadResult {
  status: number;
  body: string;
}

function abortError(): DOMException {
  return new DOMException("The upload was cancelled.", "AbortError");
}

function sendForm(url: string, body: FormData, token: string, options: UploadOptions): Promise<UploadResult> {
  return new Promise((resolve, reject) => {
    if (options.signal?.aborted) {
      reject(abortError());
      return;
    }
    const request = new XMLHttpRequest();
    const onAbort = () => request.abort();
    const done = () => options.signal?.removeEventListener("abort", onAbort);

    request.open("POST", url);
    request.setRequestHeader("Accept", "application/json");
    request.setRequestHeader("Authorization", `Bearer ${token}`);
    request.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) options.onProgress?.(event.loaded / event.total);
    };
    request.onload = () => {
      done();
      resolve({ status: request.status, body: request.responseText });
    };
    request.onerror = () => {
      done();
      reject(new TypeError("The upload failed."));
    };
    request.onabort = () => {
      done();
      reject(abortError());
    };
    options.signal?.addEventListener("abort", onAbort, { once: true });
    request.send(body);
  });
}

function parseProblem(body: string): ProblemDetails | null {
  try {
    return JSON.parse(body) as ProblemDetails;
  } catch {
    return null;
  }
}

export async function apiUpload<T>(path: string, body: FormData, options: UploadOptions = {}): Promise<T> {
  const url = buildUrl(path, options.query);

  let token = await getAccessToken();
  if (!token) throw sessionExpired();

  let result = await sendForm(url, body, token, options);
  if (result.status === 401) {
    token = await refreshAccessToken(token);
    if (!token) throw sessionExpired();
    result = await sendForm(url, body, token, options);
    if (result.status === 401) {
      await logout().catch(() => undefined);
      throw sessionExpired();
    }
  }

  if (result.status < 200 || result.status >= 300) throw new ApiError(result.status, parseProblem(result.body));
  return JSON.parse(result.body) as T;
}

export function isRetryable(error: unknown): boolean {
  if (error instanceof TypeError) return true;
  return (error instanceof ApiError || error instanceof SessionError) && error.status >= 500;
}

export function fileUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  if (/^(https?:|data:|blob:)/i.test(path)) return path;
  return path.startsWith("/") && API_URL ? `${API_URL}${path}` : null;
}
