import { NextResponse } from "next/server";
import { adminOnly, apiError, badRequest } from "@/lib/api";
import { repo } from "@/lib/db";

const ACTIONS = ["check_in", "undo_check_in", "delete", "reset"] as const;
type BulkAction = (typeof ACTIONS)[number];

type Skipped = { code: string; reason: string };

export async function POST(request: Request) {
  const guard = await adminOnly();
  if (guard) return guard;

  try {
    const payload = (await request.json().catch(() => null)) as
      | { action?: unknown; ids?: unknown }
      | null;
    if (!payload || typeof payload !== "object") {
      return badRequest("Dữ liệu không hợp lệ.");
    }

    const action = payload.action as BulkAction;
    if (!ACTIONS.includes(action)) {
      return badRequest("Thao tác hàng loạt không hợp lệ.");
    }

    const ids = Array.isArray(payload.ids)
      ? [...new Set(payload.ids.filter((id): id is string => typeof id === "string" && id.length > 0))]
      : [];
    if (ids.length === 0) return badRequest("Chưa chọn vé nào.");
    if (ids.length > 500) return badRequest("Mỗi lần chỉ xử lý tối đa 500 vé.");

    let updated = 0;
    const skipped: Skipped[] = [];

    for (const id of ids) {
      const ticket = await repo.getTicketById(id);
      if (!ticket) {
        skipped.push({ code: id, reason: "Không tìm thấy vé" });
        continue;
      }

      if (action === "check_in") {
        if (ticket.checkedInAt) {
          skipped.push({ code: ticket.code, reason: "Đã check-in rồi" });
          continue;
        }
        await repo.setTicketCheckIn(id, true);
        updated += 1;
        continue;
      }

      if (action === "undo_check_in") {
        if (ticket.orderedAt) {
          skipped.push({ code: ticket.code, reason: "Vé đã đặt nước" });
          continue;
        }
        if (!ticket.checkedInAt) {
          skipped.push({ code: ticket.code, reason: "Chưa check-in" });
          continue;
        }
        await repo.setTicketCheckIn(id, false);
        updated += 1;
        continue;
      }

      if (action === "delete") {
        if (ticket.orderedAt) {
          skipped.push({ code: ticket.code, reason: "Vé đã đặt nước" });
          continue;
        }
        await repo.deleteTicket(id);
        updated += 1;
        continue;
      }

      // reset
      if (!ticket.orderedAt) {
        skipped.push({ code: ticket.code, reason: "Vé chưa đặt nước" });
        continue;
      }
      await repo.resetTicketOrder(id);
      updated += 1;
    }

    return NextResponse.json({ ok: true, action, updated, skipped });
  } catch (error) {
    return apiError(error);
  }
}
