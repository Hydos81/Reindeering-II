import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { GuestOrder } from "@/components/guest/GuestOrder";
import { isAdminAuthenticated } from "@/lib/auth";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Đặt nước theo vé",
  description: "Nhập mã vé, chọn món nước và nhận tại chỗ ngồi của bạn.",
};

export default async function HomePage() {
  // Khi mở app từ shortcut trên màn hình chính (PWA), iOS luôn mở start_url "/".
  // Nếu thiết bị đã đăng nhập admin, đưa thẳng vào trang quản trị.
  if (await isAdminAuthenticated()) redirect("/admin");

  return <GuestOrder />;
}
