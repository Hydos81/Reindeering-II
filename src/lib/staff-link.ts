import "server-only";
import { createStaffToken } from "./auth";

// Signed link to the staff order card. Used by the admin UI (copy button) and
// by push notifications.
export function staffOrderUrl(baseUrl: string, orderId: string, action?: "done" | "delivered") {
  const signed = createStaffToken(orderId);
  const url = `${baseUrl}/staff/order/${orderId}?t=${encodeURIComponent(signed)}`;
  return action ? `${url}&action=${action}` : url;
}
