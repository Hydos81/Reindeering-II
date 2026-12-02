import { NextResponse } from "next/server";
import { adminOnly, apiError, badRequest } from "@/lib/api";
import { repo } from "@/lib/db";
import {
  SHEETS_APP_URL_KEY,
  pushOfflineTicket,
  type SheetSyncResult,
} from "@/lib/sheets-app";
import type { TicketListFilter } from "@/lib/types";

// Apps Script có thể mất vài giây để ghi Sheet và gửi email.
export const maxDuration = 60;

const SUPPORTED_FILTERS: readonly TicketListFilter[] = [
  "all",
  "checked_in",
  "not_checked_in",
  "ordered",
  "not_ordered",
];

function readFilter(value: string | null): TicketListFilter {
  return SUPPORTED_FILTERS.includes(value as TicketListFilter)
    ? (value as TicketListFilter)
    : "all";
}

function readPositiveNumber(value: string | null, fallback: number) {
  if (!value || value.trim() === "") return fallback;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export async function GET(request: Request) {
  const guard = await adminOnly();
  if (guard) return guard;

  try {
    const query = new URL(request.url).searchParams;
    const listing = await repo.listTickets({
      search: query.get("search") || "",
      filter: readFilter(query.get("filter")),
      page: readPositiveNumber(query.get("page"), 1),
      pageSize: readPositiveNumber(query.get("pageSize"), 50),
    });
    return NextResponse.json({ ok: true, ...listing });
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(request: Request) {
  const guard = await adminOnly();
  if (guard) return guard;

  try {
    const payload = (await request.json().catch(() => null)) as Record<
      string,
      unknown
    > | null;
    if (!payload || typeof payload !== "object") {
      return badRequest("Dữ liệu không hợp lệ.");
    }

    const field = (key: string) =>
      typeof payload[key] === "string" ? (payload[key] as string).trim() : "";
    const guestName = field("guestName");
    const email = field("email");
    const quantity = Math.min(50, Math.max(1, Math.trunc(Number(payload.quantity) || 1)));

    if (!guestName) return badRequest("Vui lòng nhập tên khách.");
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return badRequest("Email không hợp lệ.");
    }

    const tickets = await repo.createTickets({
      guestName,
      phone: field("phone") || null,
      email: email || null,
      note: field("note") || null,
      quantity,
    });

    // Vé tạo tay trên web là bán offline: đẩy về Google Sheet để Apps Script
    // ghi nhận và gửi email xác nhận không kèm phí ship/địa chỉ.
    let sheetSync: SheetSyncResult = {
      status: "skipped",
      message: "Vé không có email nên không gửi xác nhận.",
    };
    const sheetsAppUrl = email ? await repo.getSetting(SHEETS_APP_URL_KEY) : null;
    if (email && sheetsAppUrl) {
      sheetSync = await pushOfflineTicket(sheetsAppUrl, {
        name: guestName,
        phone: field("phone") || null,
        email,
        quantity,
        codes: tickets.map((ticket) => ticket.code),
        note: field("note") || null,
      });
    } else if (email) {
      sheetSync = {
        status: "skipped",
        message: "Chưa cấu hình URL Apps Script Web App trong trang Kết nối.",
      };
    }

    return NextResponse.json({ ok: true, tickets, sheetSync });
  } catch (error) {
    return apiError(error);
  }
}
