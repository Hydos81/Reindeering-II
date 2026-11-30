import { NextResponse } from "next/server";
import { adminOnly, apiError } from "@/lib/api";
import { baseUrlFromRequest } from "@/lib/auth";
import { pushConfigured, sendTestPush } from "@/lib/push";

export async function POST(request: Request) {
  const guard = await adminOnly();
  if (guard) return guard;

  try {
    if (!pushConfigured()) {
      return NextResponse.json(
        { error: "Chưa cấu hình khoá VAPID cho thông báo đẩy." },
        { status: 400 },
      );
    }
    const result = await sendTestPush(baseUrlFromRequest(request));
    if (result.sent === 0) {
      if (result.failed === 0) {
        return NextResponse.json(
          {
            error:
              "Chưa có thiết bị nào đăng ký nhận thông báo. Hãy bật thông báo trên thiết bị này trước.",
          },
          { status: 400 },
        );
      }
      return NextResponse.json(
        {
          error: `Gửi thông báo thử thất bại tới ${result.failed} thiết bị đã đăng ký${result.removed ? ` (đã dọn ${result.removed} đăng ký hết hạn)` : ""}.`,
          ...result,
        },
        { status: 502 },
      );
    }
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    return apiError(error);
  }
}
