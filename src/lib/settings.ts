// Settings keys stored in the `settings` table. Kept in one place so the
// server components and admin API agree on the exact values.

export const PRE_EVENT_MODE_KEY = "pre_event_mode";

export function parsePreEventMode(value: string | null) {
  return value === "1";
}

export function serializePreEventMode(enabled: boolean) {
  return enabled ? "1" : "0";
}
