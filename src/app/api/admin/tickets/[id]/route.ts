import { NextResponse } from "next/server";
import { adminOnly, apiError, badRequest } from "@/lib/api";
import { repo } from "@/lib/db";

type TicketUpdatePayload = {
  action?: unknown;
  checkedIn?: unknown;
};

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const guard = await adminOnly();
  if (guard) return guard;

  try {
    const { id } = await params;
    const payload = (await request.json().catch(() => null)) as
      | TicketUpdatePayload
      | null;
    if (!payload || typeof payload !== "object") {
      return badRequest("Dữ liệu không hợp lệ.");
    }

    if (payload.action === "check_in") {
      if (typeof payload.checkedIn !== "boolean") {
        return badRequest("Thiếu trạng thái check-in.");
      }
      const ticket = await repo.setTicketCheckIn(id, payload.checkedIn);
      if (!ticket) {
        return NextResponse.json({ error: "Không tìm thấy vé." }, { status: 404 });
      }
      return NextResponse.json({ ok: true, ticket });
    }

    if (payload.action === "reset") {
      const result = await repo.resetTicketOrder(id);
      return NextResponse.json({ ok: true, ...result });
    }

    return badRequest("Thao tác không hợp lệ.");
  } catch (error) {
    return apiError(error);
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const guard = await adminOnly();
  if (guard) return guard;

  try {
    const { id } = await params;
    const ticket = await repo.getTicketById(id);
    if (!ticket) {
      return NextResponse.json({ error: "Không tìm thấy vé." }, { status: 404 });
    }
    if (ticket.orderedAt) {
      return NextResponse.json(
        {
          error:
            "Vé đã đặt nước. Hãy hoàn tác đơn nước trước khi xoá vé để tránh đơn bị mồ côi.",
        },
        { status: 409 },
      );
    }
    await repo.deleteTicket(id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return apiError(error);
  }
}
