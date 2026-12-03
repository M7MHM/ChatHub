import { cookies } from "next/headers";
import {
  backendUnavailable,
  clearSession,
  clientIp,
  passThrough,
  postBackend,
  problem,
  readAuth,
  readFreshSession,
  readRefreshToken,
  rejectCrossSite,
  saveSession,
  sessionResponse,
} from "@/lib/session-server";

export async function GET(request: Request) {
  const blocked = rejectCrossSite(request);
  if (blocked) return blocked;

  const store = await cookies();
  const fresh = readFreshSession(store);
  if (fresh && fresh.accessToken !== request.headers.get("x-rejected-token")) return sessionResponse(fresh);

  const refreshToken = readRefreshToken(store);
  if (!refreshToken) {
    clearSession(store);
    return problem(401, "Session.None", "There is no active session.");
  }

  const response = await postBackend("/api/auth/refresh", { body: { refreshToken }, clientIp: clientIp(request) });
  if (!response) return backendUnavailable();
  if (response.status === 429 || response.status >= 500) return passThrough(response);
  if (!response.ok) {
    clearSession(store);
    return passThrough(response, 401);
  }

  const auth = await readAuth(response);
  if (!auth) {
    clearSession(store);
    return backendUnavailable();
  }

  saveSession(store, auth);
  return sessionResponse(auth);
}
