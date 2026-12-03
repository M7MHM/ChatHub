import { rejectCrossSite, startSession } from "@/lib/session-server";

export async function POST(request: Request) {
  const blocked = rejectCrossSite(request);
  if (blocked) return blocked;

  return startSession(request, "/api/auth/guest");
}
