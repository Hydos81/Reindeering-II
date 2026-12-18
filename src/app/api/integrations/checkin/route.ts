import { NextResponse } from "next/server";
import { apiError, badRequest, tooMany } from "@/lib/api";
import { safeCompare, sheetsSecret } from "@/lib/auth";
import { repo } from "@/lib/db";
import { normalizeCode } from "@/lib/format";
import { clientIp, rateLimit } from "@/lib/rate-limit";

const MAX_CODES = 1000;

/**
 * Chuẩn hoá giá trị từ sheet check-in (cột "VỊ TRÍ GHẾ" dạng
 * "GIAO THỜI - 01" hoặc mã web "RDR-1"/"RDR-001") về mã vé của web: "RDR-1".
 */
function toWebTicketCode(raw: unknown): { code: string; raw: string } {
  if (typeof raw !== "string" && typeof raw !== "number") {
    return { code: "", raw: String(raw ?? "") };
  }
  const text = String(raw).trim();
  if (!text) return { code: "", raw: "" };

  const folded = text
    .replace(/[đĐ]/g, "d")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/\s+/g, " ");

  const match = folded
    .replace(/\s+/g, " ")
    .trim()
    .match(/^(?:GIAO\s*THOI|RDR)\s*[-–—_.:]?\s*0*(\d{1,6})$/);
  const numeric = match ? null : folded.match(/^0*(\d{1,6})$/);
  const digits = match?.[1] ?? numeric?.[1];
  if (digits !== undefined) {
    const number = Math.trunc(Number(digits));
    if (Number.isFinite(number) && number >= 0) {
      return { code: `RDR-${number}`, raw: text };
    }
  }

  return { code: normalizeCode(text), raw: text };
}

type FailedRow = { code: string; error: string };

/**
 * Nhận danh sách mã vé đã check-in từ Google Apps Script (sheet 2.DATA_CHECKIN)
 * và tick check-in trên web. Idempotent: mã đã check-in sẽ nằm ở alreadyCheckedIn.
 *
 * Header bắt buộc: x-sheets-secret: <SHEETS_WEBHOOK_SECRET>
 * Body: { "codes": ["RDR-1", "GIAO THỜI - 02", ...] }
 */
export async function POST(request: Request) {
  try {
    const gate = rateLimit(`sheet-checkin:${clientIp(request)}`, 60, 60_000);
    if (!gate.ok) return tooMany(gate.retryAfter);

    const payload = (await request.json().catch(() => null)) as
      | { codes?: unknown; secret?: unknown }
      | null;

    const supplied =
      request.headers.get("x-sheets-secret") ||
      (typeof payload?.secret === "string" ? payload.secret : "");
    if (!supplied || !safeCompare(sheetsSecret(), supplied)) {
      return NextResponse.json({ error: "Sai mã bí mật." }, { status: 401 });
    }
    if (!payload || typeof payload !== "object") {
      return badRequest("Dữ liệu không hợp lệ.");
    }
    if (!Array.isArray(payload.codes)) {
      return badRequest("Trường codes phải là một mảng mã vé.");
    }
    if (payload.codes.length > MAX_CODES) {
      return badRequest(`Mỗi lần chỉ đồng bộ tối đa ${MAX_CODES} mã vé.`);
    }

    const ordered: string[] = [];
    const ignored: string[] = [];
    const seen = new Set<string>();
    for (const entry of payload.codes) {
      const { code, raw } = toWebTicketCode(entry);
      if (!code || code.length < 3) {
        ignored.push(raw || String(entry ?? ""));
        continue;
      }
      if (seen.has(code)) continue;
      seen.add(code);
      ordered.push(code);
    }

    const checkedIn: string[] = [];
    const alreadyCheckedIn: string[] = [];
    const notFound: string[] = [];
    const failed: FailedRow[] = [];

    if (ordered.length > 0) {
      const tickets = await repo.getTicketsByCodes(ordered);
      const byCode = new Map(tickets.map((ticket) => [ticket.code, ticket]));

      for (const code of ordered) {
        const ticket = byCode.get(code);
        if (!ticket) {
          notFound.push(code);
          continue;
        }
        if (ticket.checkedInAt) {
          alreadyCheckedIn.push(code);
          continue;
        }
        try {
          const updated = await repo.setTicketCheckIn(ticket.id, true);
          if (!updated) {
            failed.push({ code, error: "Không tìm thấy vé." });
          } else {
            checkedIn.push(code);
          }
        } catch (error) {
          failed.push({
            code,
            error: error instanceof Error ? error.message : "UNKNOWN",
          });
        }
      }
    }

    return NextResponse.json({
      ok: true,
      received: ordered.length,
      checkedIn,
      alreadyCheckedIn,
      notFound,
      failed,
      ignored,
    });
  } catch (error) {
    return apiError(error);
  }
}
