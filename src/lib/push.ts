import "server-only";
import { sendNotification, setVapidDetails } from "web-push";
import { repo } from "./db";
import { formatOrderNo } from "./format";
import { staffOrderUrl } from "./staff-link";
import type { Order } from "./types";

let vapidReady = false;

function vapidKeys() {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim() || "";
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim() || "";
  const subject = process.env.VAPID_SUBJECT?.trim() || "mailto:admin@reindeering.com";
  return { publicKey, privateKey, subject };
}

export function pushConfigured() {
  const { publicKey, privateKey } = vapidKeys();
  return Boolean(publicKey && privateKey);
}

function ensureVapid() {
  if (vapidReady) return true;
  const { publicKey, privateKey, subject } = vapidKeys();
  if (!publicKey || !privateKey) return false;
  try {
    setVapidDetails(subject, publicKey, privateKey);
    vapidReady = true;
    return true;
  } catch (error) {
    console.error("[push] setVapidDetails failed", error);
    return false;
  }
}

type SendResult =
  | { ok: true }
  | { ok: false; gone: boolean; statusCode?: number; message?: string };

export async function pushSendNotification(
  endpoint: string,
  p256dh: string,
  auth: string,
  payload: string,
): Promise<SendResult> {
  if (!ensureVapid()) {
    return { ok: false, gone: false, message: "VAPID chưa cấu hình" };
  }
  try {
    await sendNotification({ endpoint, keys: { p256dh, auth } }, payload);
    return { ok: true };
  } catch (error) {
    const statusCode = (error as { statusCode?: number })?.statusCode;
    const gone = statusCode === 404 || statusCode === 410;
    if (!gone) {
      console.error("[push] send notification error", statusCode, error);
    }
    return {
      ok: false,
      gone,
      statusCode,
      message: (error as { message?: string })?.message,
    };
  }
}

// Sends to every registered admin device. Subscriptions the push service says
// are gone (404/410) are deleted so the table stays clean.
export async function sendPush(payload: { title: string; body: string; url: string; tag?: string }) {
  if (!pushConfigured()) {
    console.warn("[push] Bỏ qua: chưa cấu hình VAPID.");
    return { sent: 0, removed: 0, failed: 0 };
  }

  const subscriptions = await repo.listPushSubscriptions();
  if (subscriptions.length === 0) {
    console.warn("[push] Bỏ qua: chưa có thiết bị nào đăng ký nhận thông báo.");
    return { sent: 0, removed: 0, failed: 0 };
  }

  const body = JSON.stringify(payload);
  const results = await Promise.allSettled(
    subscriptions.map(async (subscription) => {
      const result = await pushSendNotification(
        subscription.endpoint,
        subscription.p256dh,
        subscription.auth,
        body,
      );
      return { endpoint: subscription.endpoint, result };
    }),
  );

  let sent = 0;
  let failed = 0;
  const stale: string[] = [];
  for (const result of results) {
    if (result.status === "rejected") {
      failed += 1;
      continue;
    }
    if (result.value.result.ok) {
      sent += 1;
    } else {
      failed += 1;
      if (result.value.result.gone) stale.push(result.value.endpoint);
    }
  }
  for (const endpoint of stale) {
    await repo.deletePushSubscription(endpoint).catch(() => undefined);
  }
  return { sent, removed: stale.length, failed };
}

export async function sendNewOrderPush(order: Order, baseUrl: string) {
  const drinkCount = order.items.reduce((sum, item) => sum + item.quantity, 0);
  const result = await sendPush({
    title: `Đơn nước mới ${formatOrderNo(order.orderNo)}`,
    body: `${order.guestName} · ${order.seat} · ${drinkCount} món`,
    url: staffOrderUrl(baseUrl, order.id),
    tag: `order-${order.id}`,
  });
  console.info(
    `[push] Đơn ${formatOrderNo(order.orderNo)}: gửi ${result.sent}, lỗi ${result.failed}, xoá ${result.removed}.`,
  );
  return result;
}

export async function sendTestPush(baseUrl: string) {
  return sendPush({
    title: "Thông báo thử",
    body: "Thiết bị này sẽ nhận thông báo mỗi khi có đơn nước mới.",
    url: `${baseUrl}/admin/orders`,
    tag: "push-test",
  });
}
