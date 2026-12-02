import { NextResponse } from "next/server";
import { adminOnly, apiError, badRequest } from "@/lib/api";
import { repo } from "@/lib/db";
import {
  SHEETS_APP_URL_KEY,
  normalizeSheetsAppUrl,
  pingSheetsApp,
} from "@/lib/sheets-app";

export async function GET() {
  const guard = await adminOnly();
  if (guard) return guard;

  try {
    const url = await repo.getSetting(SHEETS_APP_URL_KEY);
    return NextResponse.json({
      ok: true,
      url: url || "",
      secretConfigured: Boolean(process.env.SHEETS_WEBHOOK_SECRET),
    });
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(request: Request) {
  const guard = await adminOnly();
  if (guard) return guard;

  try {
    const payload = (await request.json().catch(() => null)) as {
      url?: unknown;
      action?: unknown;
    } | null;
    if (!payload || typeof payload !== "object") {
      return badRequest("Dữ liệu không hợp lệ.");
    }

    const rawUrl = typeof payload.url === "string" ? payload.url.trim() : "";
    const url = normalizeSheetsAppUrl(rawUrl);
    if (rawUrl && !url) {
      return badRequest(
        "URL không hợp lệ. Hãy dán đúng URL Web App kết thúc bằng /exec.",
      );
    }

    if (payload.action === "test") {
      if (!url) return badRequest("Chưa có URL Web App để kiểm tra.");
      const result = await pingSheetsApp(url);
      return NextResponse.json({ ok: result.status === "sent", ...result });
    }

    await repo.setSetting(SHEETS_APP_URL_KEY, url || "");
    return NextResponse.json({ ok: true, url: url || "" });
  } catch (error) {
    return apiError(error);
  }
}
