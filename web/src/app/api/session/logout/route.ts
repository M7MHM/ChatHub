import { cookies } from "next/headers";
import { clearSession, clientIp, noStore, postBackend, readRefreshToken, rejectCrossSite } from "@/lib/session-server";

const LOGOUT_TIMEOUT_MS = 5_000;

export async function POST(request: Request) {
  const blocked = rejectCrossSite(request);
  if (blocked) return blocked;

  const store = await cookies();
  const refreshToken = readRefreshToken(store);
  if (refreshToken) {
    await postBackend("/api/auth/logout", {
      body: { refreshToken },
      clientIp: clientIp(request),
      timeoutMs: LOGOUT_TIMEOUT_MS,
    });
  }

  clearSession(store);
  return new Response(null, { status: 204, headers: noStore });
}
