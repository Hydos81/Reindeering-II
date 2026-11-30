import type { Stats } from "./types";

export type OverviewData = {
  ok: true;
  stats: Stats;
  event: { name: string; venue: string };
  integrations: {
    push: {
      configured: boolean;
      publicKey: string | null;
      devices: number;
    };
    sheets: { url: string; secretConfigured: boolean };
    storage: { supabaseConfigured: boolean; bucket: string | null };
  };
};
