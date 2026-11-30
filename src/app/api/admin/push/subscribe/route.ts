import { NextResponse } from "next/server";
import { adminOnly, apiError, badRequest } from "@/lib/api";
import { repo } from "@/lib/db";

type SubscribePayload = {
  endpoint?: unknown;
  keys?: { p256dh?: unknown; auth?: unknown } | null;
};

export async function POST(request: Request) {
  const guard = await adminOnly();
  if (guard) return guard;

  try {
    const payload = (await request.json().catch(() => null)) as SubscribePayload | null;
    const endpoint = typeof payload?.endpoint === "string" ? payload.endpoint.trim() : "";
    const p256dh = typeof payload?.keys?.p256dh === "string" ? payload.keys.p256dh.trim() : "";
    const auth = typeof payload?.keys?.auth === "string" ? payload.keys.auth.trim() : "";
    if (!endpoint || !p256dh || !auth) {
      return badRequest("Thiết bị chưa sẵn sàng nhận thông báo.");
    }

    await repo.savePushSubscription({
      endpoint,
      p256dh,
      auth,
      userAgent: request.headers.get("user-agent"),
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return apiError(error);
  }
}
