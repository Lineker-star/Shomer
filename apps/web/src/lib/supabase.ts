import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@shomer/db";
import { getEnv } from "@/env";

let client: SupabaseClient<Database> | undefined;

/**
 * Anonymous, cookie-less Supabase client for PUBLIC catalogue reads. Row Level Security decides what is visible
 * (published titles only). It carries no user session, so it can never return private data.
 */
export function publicClient(): SupabaseClient<Database> | null {
  const env = getEnv();
  if (!env.NEXT_PUBLIC_SUPABASE_URL || !env.NEXT_PUBLIC_SUPABASE_ANON_KEY) return null;
  client ??= createClient<Database>(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    {
      auth: { persistSession: false, autoRefreshToken: false },
    },
  );
  return client;
}
