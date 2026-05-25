"use client";

import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL || undefined;
const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || undefined;

if (!url || !anon) {
  // Don't throw — let the UI show a clean "configure your env vars" message.
  // eslint-disable-next-line no-console
  console.warn(
    "[wage-calculator] Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY. " +
      "Copy .env.local.example to .env.local and fill them in."
  );
}

export const supabase = createClient(url ?? "http://localhost:54321", anon ?? "missing-anon-key", {
  auth: { persistSession: false },
});

export const isSupabaseConfigured = Boolean(url && anon);
