import { NextResponse } from "next/server";
import { adminOnly, apiError, badRequest } from "@/lib/api";
import { repo } from "@/lib/db";

export async function POST(request: Request) {
  const guard = await adminOnly();
  if (guard) return guard;

  try {
    const payload = (await request.json().catch(() => null)) as { endpoint?: unknown } | null;
    const endpoint = typeof payload?.endpoint === "string" ? payload.endpoint.trim() : "";
    if (!endpoint) return badRequest("Thiếu thông tin thiết bị.");

    await repo.deletePushSubscription(endpoint);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return apiError(error);
  }
}
