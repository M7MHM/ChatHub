import { problem, rejectCrossSite, startSession } from "@/lib/session-server";

export async function POST(request: Request) {
  const blocked = rejectCrossSite(request);
  if (blocked) return blocked;

  const accessToken = request.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!accessToken) return problem(401, "Session.None", "There is no active session.");

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  return startSession(request, "/api/auth/change-password", {
    body: { currentPassword: body?.currentPassword, newPassword: body?.newPassword },
    accessToken,
  });
}
