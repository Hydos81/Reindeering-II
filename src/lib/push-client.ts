"use client";

const SW_PATH = "/sw.js";

export type PushSupport = "unsupported" | "insecure" | "ready";

export function pushSupport(): PushSupport {
  if (typeof window === "undefined") return "unsupported";
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
    return "unsupported";
  }
  // Push requires a secure context; localhost is treated as secure.
  if (!window.isSecureContext) return "insecure";
  return "ready";
}

export function pushPermission(): NotificationPermission | "unsupported" {
  if (pushSupport() !== "ready") return "unsupported";
  return Notification.permission;
}

function urlBase64ToUint8Array(base64String: string) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = window.atob(base64);
  const output = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) output[i] = raw.charCodeAt(i);
  return output;
}

async function activeRegistration() {
  const registration = await navigator.serviceWorker.register(SW_PATH, { scope: "/" });
  await navigator.serviceWorker.ready;
  return registration;
}

async function saveSubscription(subscription: PushSubscription) {
  const json = subscription.toJSON();
  const response = await fetch("/api/admin/push/subscribe", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      endpoint: subscription.endpoint,
      keys: { p256dh: json.keys?.p256dh, auth: json.keys?.auth },
    }),
  });
  if (!response.ok) throw new Error("Không lưu được đăng ký thông báo.");
}

// Must be called from a user gesture (button click), especially on iOS.
export async function subscribeToPush(publicKey: string) {
  if (pushSupport() !== "ready") return { ok: false as const, reason: "unsupported" as const };

  const permission = await Notification.requestPermission();
  if (permission !== "granted") {
    return { ok: false as const, reason: permission };
  }

  const registration = await activeRegistration();
  let subscription = await registration.pushManager.getSubscription();
  if (!subscription) {
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey),
    });
  }
  await saveSubscription(subscription);
  return { ok: true as const };
}

// Re-sends an existing subscription to the server (e.g. after a deploy or a
// database reset) without prompting the user again.
export async function syncPushSubscription(publicKey: string) {
  if (pushSupport() !== "ready" || Notification.permission !== "granted") return false;
  try {
    const registration = await activeRegistration();
    let subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey),
      });
    }
    await saveSubscription(subscription);
    return true;
  } catch (error) {
    console.error("[push] Không đồng bộ được thiết bị", error);
    return false;
  }
}

export async function unsubscribeFromPush() {
  if (pushSupport() !== "ready") return;
  try {
    const registration = await navigator.serviceWorker.getRegistration();
    const subscription = await registration?.pushManager.getSubscription();
    if (!subscription) return;
    await fetch("/api/admin/push/unsubscribe", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ endpoint: subscription.endpoint }),
    }).catch(() => null);
    await subscription.unsubscribe();
  } catch (error) {
    console.error("[push] Không huỷ đăng ký được thiết bị", error);
  }
}

export async function isSubscribedToPush() {
  if (pushSupport() !== "ready") return false;
  const registration = await navigator.serviceWorker.getRegistration();
  const subscription = await registration?.pushManager.getSubscription();
  return Boolean(subscription);
}
