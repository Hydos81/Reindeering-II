import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { GuestOrder } from "@/components/guest/GuestOrder";
import { PreEventMenu } from "@/components/guest/PreEventMenu";
import { isAdminAuthenticated } from "@/lib/auth";
import { EVENT_NAME } from "@/lib/config";
import { repo } from "@/lib/db";
import { PRE_EVENT_MODE_KEY, parsePreEventMode } from "@/lib/settings";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const preEventMode = parsePreEventMode(await repo.getSetting(PRE_EVENT_MODE_KEY));

  return {
    title: {
      absolute: preEventMode ? "Menu sự kiện Reindeering II" : EVENT_NAME,
    },
    description: preEventMode
      ? "Thực đơn sự kiện Reindeering II — xem trước các món nước sẽ phục vụ."
      : "Nhập mã vé, chọn món nước và nhận tại chỗ ngồi của bạn.",
  };
}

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
