import { NextResponse } from "next/server";
import { adminOnly, apiError, badRequest } from "@/lib/api";
import { repo } from "@/lib/db";
import { formatOrderNo } from "@/lib/format";

const ACTIONS = ["done", "delivered"] as const;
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
      ? [
          ...new Set(
            payload.ids.filter(
              (id): id is string => typeof id === "string" && id.length > 0,
            ),
          ),
        ]
      : [];
    if (ids.length === 0) return badRequest("Chưa chọn đơn nào.");
    if (ids.length > 500) return badRequest("Mỗi lần chỉ xử lý tối đa 500 đơn.");

    let updated = 0;
    const skipped: Skipped[] = [];

    for (const id of ids) {
      const order = await repo.getOrder(id);
      if (!order) {
        skipped.push({ code: id, reason: "Không tìm thấy đơn" });
        continue;
      }
      const code = formatOrderNo(order.orderNo);

      if (action === "done") {
        if (order.status === "delivered") {
          skipped.push({ code, reason: "Đã giao" });
          continue;
        }
        if (order.status === "done") {
          skipped.push({ code, reason: "Đã xong món" });
          continue;
        }
        await repo.updateOrderStatus(id, "done");
        updated += 1;
        continue;
      }

      // action === "delivered"
      if (order.status === "delivered") {
        skipped.push({ code, reason: "Đã giao" });
        continue;
      }
      if (order.status === "new") {
        skipped.push({ code, reason: "Chưa xong món" });
        continue;
      }
      await repo.updateOrderStatus(id, "delivered");
      updated += 1;
    }

    return NextResponse.json({ ok: true, action, updated, skipped });
  } catch (error) {
    return apiError(error);
  }
}
