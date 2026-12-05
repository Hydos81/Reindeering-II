import { NextResponse } from "next/server";
import { adminOnly, apiError, badRequest } from "@/lib/api";
import { repo } from "@/lib/db";

export async function POST(request: Request) {
  const guard = await adminOnly();
  if (guard) return guard;

  try {
    const payload = (await request.json().catch(() => null)) as
      | { quantity?: unknown }
      | null;
    if (!payload || typeof payload !== "object") {
      return badRequest("Dữ liệu không hợp lệ.");
    }

    const quantity = Math.trunc(Number(payload.quantity));
    if (!Number.isFinite(quantity) || quantity < 1 || quantity > 1000) {
      return badRequest("Số lượng vé phải từ 1 đến 1000.");
    }

    const tickets = await repo.generateTickets(quantity);
    return NextResponse.json({ ok: true, count: tickets.length, tickets });
  } catch (error) {
    if (error instanceof Error && error.message === "TICKETS_IN_USE") {
      return NextResponse.json(
        {
          error:
            "Không thể tạo lại danh sách vé vì đã có vé được check-in hoặc đặt nước.",
        },
        { status: 409 },
      );
    }
    return apiError(error);
  }
}
