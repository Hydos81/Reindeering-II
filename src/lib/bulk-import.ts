import { parseTicketSheet } from "./parser";
import type { BulkTicketResult, TicketImportRow } from "./types";

export type ImportPayload = { text?: string; rows?: unknown[] };

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function readQuantity(value: unknown) {
  const parsed = Math.trunc(Number(value));
  if (!Number.isFinite(parsed) || parsed < 1) return 1;
  return Math.min(50, parsed);
}

// Shared by the admin "paste" dialog and the Sheets webhook. Returns every
// valid row plus human-readable errors; callers decide how strict to be.
export function prepareTicketImport(payload: ImportPayload) {
  const errors: string[] = [];
  const rows: TicketImportRow[] = [];

  const add = (row: TicketImportRow, label: string) => {
    const guestName = row.guestName?.trim() || "";
    if (!guestName) {
      errors.push(`${label}: thiếu tên khách.`);
      return;
    }
    const email = row.email?.trim() || null;
    if (email && !EMAIL_RE.test(email)) {
      errors.push(`${label}: email "${email}" không hợp lệ.`);
      return;
    }
    rows.push({
      sourceKey: row.sourceKey?.trim() || null,
      guestName,
      phone: row.phone?.trim() || null,
      email,
      quantity: readQuantity(row.quantity),
      note: row.note?.trim() || null,
    });
  };

  if (typeof payload.text === "string" && payload.text.trim()) {
    const parsed = parseTicketSheet(payload.text);
    errors.push(...parsed.errors);
    parsed.rows.forEach((row) => add(row, `Dòng ${rows.length + 1}`));
  } else if (Array.isArray(payload.rows)) {
    payload.rows.forEach((raw, index) => {
      if (!raw || typeof raw !== "object") {
        errors.push(`Dòng ${index + 1}: dữ liệu không hợp lệ.`);
        return;
      }
      const item = raw as Record<string, unknown>;
      add(
        {
          sourceKey: item.sourceKey === undefined ? null : String(item.sourceKey),
          guestName: String(item.guestName ?? ""),
          phone: String(item.phone ?? "").trim() || null,
          email: String(item.email ?? "").trim() || null,
          quantity: readQuantity(item.quantity),
          note: String(item.note ?? "").trim() || null,
        },
        `Dòng ${index + 1}`,
      );
    });
  }

  const totalTickets = rows.reduce((sum, row) => sum + (row.quantity || 1), 0);
  if (totalTickets > 2000) {
    return { ok: false as const, error: "Mỗi lần chỉ nhập tối đa 2.000 vé.", rows: [], errors };
  }
  return { ok: true as const, rows, errors };
}

export type PreparedImport = ReturnType<typeof prepareTicketImport>;
export type TicketImportResult = BulkTicketResult;
