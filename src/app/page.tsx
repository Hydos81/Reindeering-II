import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { GuestOrder } from "@/components/guest/GuestOrder";
import { PreEventMenu } from "@/components/guest/PreEventMenu";
import { isAdminAuthenticated } from "@/lib/auth";
import { repo } from "@/lib/db";
import { PRE_EVENT_MODE_KEY, parsePreEventMode } from "@/lib/settings";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Đặt nước theo vé",
  description: "Nhập mã vé, chọn món nước và nhận tại chỗ ngồi của bạn.",
};

type HomePageProps = {
  searchParams: Promise<{ view?: string | string[] }>;
};

export default async function HomePage({ searchParams }: HomePageProps) {
  // Khi mở app từ shortcut trên màn hình chính (PWA), iOS luôn mở start_url "/".
  // Nếu thiết bị đã đăng nhập admin, đưa thẳng vào trang quản trị.
  // Thêm ?view=homepage để xem trang khách mà không bị chuyển hướng.
  const view = (await searchParams).view;
  const preview = (Array.isArray(view) ? view[0] : view) === "homepage";
  if (!preview && (await isAdminAuthenticated())) redirect("/admin");

  // Trước sự kiện: chỉ hiển thị thực đơn để khách tham khảo, chưa mở đặt nước.
  const preEventMode = parsePreEventMode(await repo.getSetting(PRE_EVENT_MODE_KEY));
  if (preEventMode) {
    const categories = await repo.listCategoriesWithItems(false);
    return <PreEventMenu categories={categories} />;
  }

  return <GuestOrder />;
}
