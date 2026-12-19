import type { OrderStatus } from "./types";

export function cn(...classes: Array<string | false | null | undefined>) {
  return classes.filter(Boolean).join(" ");
}

export function normalizeCode(code: string) {
  return code.trim().toUpperCase().replace(/\s+/g, "");
}

/**
 * Chuẩn hoá mã vé khách nhập (hoặc giá trị từ sheet check-in) về mã vé của web.
 * Chấp nhận các dạng:
 *   "GIAO THỜI 103", "GIAO THỜI - 103", "giao thoi 103" → "RDR-103"
 *   "GIAO THỜI 01" → "RDR-1", "RDR-001" → "RDR-1", "103" → "RDR-103"
 * Mã không khớp quy ước RDR/GIAO THỜI được giữ nguyên dạng normalizeCode.
 */
export function normalizeTicketCode(raw: unknown): string {
  if (typeof raw !== "string" && typeof raw !== "number") return "";
  const text = String(raw).trim();
  if (!text) return "";

  const folded = text
    .replace(/[đĐ]/g, "d")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/\s+/g, " ")
    .trim();

  const match = folded.match(/^(?:GIAO\s*THOI|RDR)\s*[-–—_.:]?\s*0*(\d{1,6})$/);
  const digits = match?.[1] ?? folded.match(/^0*(\d{1,6})$/)?.[1];
  if (digits !== undefined) {
    return formatTicketNo(Number(digits));
  }

  return normalizeCode(text);
}

export function isValidCode(code: string) {
  return /^[A-Z0-9][A-Z0-9._-]{2,31}$/.test(normalizeCode(code));
}

export function formatDateTime(value: string | null | undefined) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    hour: "2-digit",
    minute: "2-digit",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(date);
}

export function formatTime(value: string | null | undefined) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function formatOrderNo(value: number) {
  return `#${Math.max(0, Math.trunc(value))}`;
}

export function formatTicketNo(value: number) {
  return `RDR-${Math.max(0, Math.trunc(value))}`;
}

// Ascending ticket order for admin lists. Falls back to the code itself when
// legacy rows share the same (or a missing) ticket number.
export function compareTicketNo(
  a: { ticketNo: number; code: string },
  b: { ticketNo: number; code: string },
) {
  const byNumber = (a.ticketNo || 0) - (b.ticketNo || 0);
  if (byNumber !== 0) return byNumber;
  return a.code.localeCompare(b.code, "vi", { numeric: true });
}

export const STATUS_LABEL: Record<OrderStatus, string> = {
  new: "Chưa làm món",
  done: "Đã xong món",
  delivered: "Đã giao món",
};

export const STATUS_STYLES: Record<OrderStatus, string> = {
  new: "bg-amber-50 text-amber-700 ring-amber-200",
  done: "bg-sky-50 text-sky-700 ring-sky-200",
  delivered: "bg-emerald-50 text-emerald-700 ring-emerald-200",
};

export const STATUS_DOT: Record<OrderStatus, string> = {
  new: "bg-amber-500",
  done: "bg-sky-500",
  delivered: "bg-emerald-500",
};

export const INVALID_REASON_LABEL: Record<string, string> = {
  NOT_FOUND: "Mã vé không tồn tại",
  NOT_CHECKED_IN: "Mã vé chưa được check-in",
  ALREADY_ORDERED: "Mã vé đã được đặt nước",
  RESERVED: "Mã vé đang được người khác đặt",
};
