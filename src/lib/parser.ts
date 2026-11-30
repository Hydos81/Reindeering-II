import type { TicketImportRow } from "./types";

export type ParsedTicketSheet = { rows: TicketImportRow[]; errors: string[] };

const ALIASES: Record<string, string[]> = {
  guestName: ["tenkhach", "ten", "name", "guest", "guestname", "hoten", "khach", "khachhang"],
  phone: ["sdt", "phone", "dienthoai", "sodienthoai", "tel", "mobile"],
  email: ["email", "mail", "gmail"],
  quantity: ["soluong", "soluongve", "quantity", "qty", "sove"],
  note: ["ghichu", "note", "notes"],
};

function splitLine(line: string, delimiter: string) {
  const fields: string[] = [];
  let current = "";
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];
    if (char === '"') {
      if (quoted && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else quoted = !quoted;
    } else if (char === delimiter && !quoted) {
      fields.push(current.trim());
      current = "";
    } else current += char;
  }
  fields.push(current.trim());
  return fields;
}

function deaccent(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

function detectHeader(cells: string[]) {
  const normalized = cells.map(deaccent);
  const positions: Record<string, number> = {};
  for (const [field, aliases] of Object.entries(ALIASES)) {
    const index = normalized.findIndex((cell) => aliases.includes(cell));
    if (index >= 0) positions[field] = index;
  }
  return positions.guestName !== undefined ? positions : null;
}

function readQuantity(value: string) {
  const parsed = Number.parseInt(value.replace(/[^\d]/g, ""), 10);
  if (!Number.isFinite(parsed) || parsed < 1) return 1;
  return Math.min(50, parsed);
}

// Accepts TSV (pasted from Sheets), CSV, semicolon-separated data, with or
// without a header row. Quoted fields and doubled quotes are supported.
export function parseTicketSheet(text: string): ParsedTicketSheet {
  const errors: string[] = [];
  const rows: TicketImportRow[] = [];
  const lines = text
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .split("\n")
    .filter((line) => line.trim() && !line.trim().startsWith("#"));

  if (lines.length === 0) return { rows, errors: ["Chưa có dữ liệu để nhập."] };

  const first = lines[0];
  const delimiter = first.includes("\t") ? "\t" : first.includes(";") ? ";" : ",";
  const header = detectHeader(splitLine(first, delimiter));

  for (let index = header ? 1 : 0; index < lines.length; index += 1) {
    const cells = splitLine(lines[index], delimiter);
    if (cells.every((cell) => !cell.trim())) continue;
    const cell = (key: string, fallback: number) =>
      header?.[key] !== undefined ? cells[header[key]] || "" : cells[fallback] || "";

    const guestName = cell("guestName", 0).trim();
    const lineNumber = index + 1;

    if (!guestName) {
      errors.push(`Dòng ${lineNumber}: thiếu tên khách.`);
      continue;
    }

    rows.push({
      guestName,
      phone: cell("phone", 1).trim() || null,
      email: cell("email", 2).trim() || null,
      quantity: readQuantity(cell("quantity", 3)),
      note: cell("note", 4).trim() || null,
    });
  }

  if (rows.length === 0 && errors.length === 0) errors.push("Không tìm thấy dòng dữ liệu hợp lệ.");
  return { rows, errors };
}

export const SAMPLE_SHEET = `Tên khách\tSĐT\tEmail\tSố lượng\tGhi chú
Nguyễn Minh Anh\t0901234567\tminhanh@example.com\t2\tKhách mời
Trần Thu Hà\t0912345678\tthuha@example.com\t1\tBàn gần sân khấu`;
