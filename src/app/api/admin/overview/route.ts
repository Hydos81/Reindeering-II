import { NextResponse } from "next/server";
import { adminOnly, apiError } from "@/lib/api";
import { EVENT_NAME, EVENT_VENUE } from "@/lib/config";
import { isSupabaseEnabled, repo } from "@/lib/db";
import { pushConfigured } from "@/lib/push";

export async function GET() {
  const guard = await adminOnly();
  if (guard) return guard;

  try {
    const [stats, subscriptions] = await Promise.all([
      repo.getStats(),
      repo.listPushSubscriptions().catch(() => []),
    ]);

    return NextResponse.json({
      ok: true,
      stats,
      event: {
        name: EVENT_NAME,
        venue: EVENT_VENUE,
      },
      integrations: {
        push: {
          configured: pushConfigured(),
          publicKey: process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim() || null,
          devices: subscriptions.length,
        },
        storage: {
          supabaseConfigured: isSupabaseEnabled,
          bucket:
            process.env.SUPABASE_STORAGE_BUCKET ||
            (process.env.NEXT_PUBLIC_SUPABASE_URL ? "menu-images" : null),
        },
      },
    });
  } catch (error) {
    return apiError(error);
  }
}
