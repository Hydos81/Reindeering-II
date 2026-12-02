import "server-only";

// URL của Apps Script Web App dùng để đẩy vé bán offline từ web về Google Sheet.
// URL được lưu trong bảng settings để có thể đổi ngay trên trang quản trị.
export const SHEETS_APP_URL_KEY = "sheets_app_url";

const SHEETS_APP_URL_RE =
  /^https:\/\/script\.google\.com\/(?:a\/[^/]+\/)?macros\/s\/[A-Za-z0-9_-]+\/exec(?:\?[^\s]*)?$/;

export type SheetSyncResult = {
  status: "sent" | "skipped" | "error";
  message?: string;
  row?: number;
  duplicate?: boolean;
};

export type OfflineTicketInput = {
  name: string;
  phone?: string | null;
  email: string;
  quantity: number;
  codes: string[];
  note?: string | null;
};

export function normalizeSheetsAppUrl(value: unknown): string | null {
  const url = typeof value === "string" ? value.trim() : "";
  if (!url) return null;
  return SHEETS_APP_URL_RE.test(url) ? url : null;
}

function secret() {
  return process.env.SHEETS_WEBHOOK_SECRET || "";
}

type AppsScriptResponse = {
  ok?: boolean;
  error?: string;
  row?: number;
  duplicate?: boolean;
  status?: string;
};

async function readJson(text: string): Promise<AppsScriptResponse | null> {
  try {
    return JSON.parse(text) as AppsScriptResponse;
  } catch {
    return null;
  }
}

export async function pingSheetsApp(url: string): Promise<SheetSyncResult> {
  try {
    const response = await fetch(url, {
      method: "GET",
      cache: "no-store",
      redirect: "follow",
      signal: AbortSignal.timeout(20_000),
    });
    const data = await readJson(await response.text());
    if (!response.ok || !data?.ok) {
      return { status: "error", message: "Web App không trả về phản hồi hợp lệ." };
    }
    return { status: "sent", message: "Kết nối Web App thành công." };
  } catch (error) {
    return {
      status: "error",
      message: error instanceof Error ? error.message : "Không kết nối được Web App.",
    };
  }
}

export async function pushOfflineTicket(
  url: string,
  input: OfflineTicketInput,
): Promise<SheetSyncResult> {
  const sharedSecret = secret();
  if (!sharedSecret) {
    return {
      status: "error",
      message: "Máy chủ chưa cấu hình SHEETS_WEBHOOK_SECRET nên không thể gửi email.",
    };
  }

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        secret: sharedSecret,
        name: input.name,
        phone: input.phone || "",
        email: input.email,
        qty: input.quantity,
        codes: input.codes,
        note: input.note || "",
      }),
      cache: "no-store",
      redirect: "follow",
      signal: AbortSignal.timeout(30_000),
    });

    const data = await readJson(await response.text());
    if (!response.ok || !data) {
      return { status: "error", message: "Apps Script không trả về phản hồi hợp lệ." };
    }
    if (!data.ok) {
      return { status: "error", message: data.error || "Apps Script báo lỗi." };
    }
    return {
      status: "sent",
      row: data.row,
      duplicate: Boolean(data.duplicate),
      message: data.status,
    };
  } catch (error) {
    return {
      status: "error",
      message: error instanceof Error ? error.message : "Không gọi được Apps Script.",
    };
  }
}
