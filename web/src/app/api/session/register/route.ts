import { rejectCrossSite, startSession } from "@/lib/session-server";

export async function POST(request: Request) {
  const blocked = rejectCrossSite(request);
  if (blocked) return blocked;

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  return startSession(request, "/api/auth/register", {
    body: {
      displayName: body?.displayName,
      username: body?.username,
      email: body?.email,
      phoneNumber: body?.phoneNumber,
      password: body?.password,
    },
  });
}
