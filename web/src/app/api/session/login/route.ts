import { rejectCrossSite, startSession } from "@/lib/session-server";

export async function POST(request: Request) {
  const blocked = rejectCrossSite(request);
  if (blocked) return blocked;

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  return startSession(request, "/api/auth/login", {
    body: { identifier: body?.identifier, password: body?.password },
  });
}
