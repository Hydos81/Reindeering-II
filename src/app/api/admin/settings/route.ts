import { NextResponse } from "next/server";
import { adminOnly, apiError, badRequest } from "@/lib/api";
import { repo } from "@/lib/db";
import { PRE_EVENT_MODE_KEY, parsePreEventMode, serializePreEventMode } from "@/lib/settings";

export async function GET() {
  const guard = await adminOnly();
  if (guard) return guard;

  try {
    const value = await repo.getSetting(PRE_EVENT_MODE_KEY);
    return NextResponse.json({ ok: true, preEventMode: parsePreEventMode(value) });
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(request: Request) {
  const guard = await adminOnly();
  if (guard) return guard;

  try {
    const payload = (await request.json().catch(() => null)) as
      | { preEventMode?: unknown }
      | null;
    if (!payload || typeof payload.preEventMode !== "boolean") {
      return badRequest("Dữ liệu không hợp lệ.");
    }

    await repo.setSetting(
      PRE_EVENT_MODE_KEY,
      serializePreEventMode(payload.preEventMode),
    );
    return NextResponse.json({ ok: true, preEventMode: payload.preEventMode });
  } catch (error) {
    return apiError(error);
  }
}
