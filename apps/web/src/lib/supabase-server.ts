import "server-only";
import { cookies, headers } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@shomer/db";
import { getEnv } from "@/env";

/**
 * Native apps authenticate with `Authorization: Bearer <supabase access token>` (no cookies, so no CSRF surface).
 * Returns the token only when the header is well formed; the token itself is verified by Supabase Auth on use.
 */
export async function bearerToken(): Promise<string | null> {
  const m = /^Bearer ([A-Za-z0-9._-]{20,4096})$/.exec((await headers()).get("authorization") ?? "");
  return m ? m[1]! : null;
}

/** Per-request Supabase client acting as the signed-in user (cookie session). RLS applies. */
export async function userClient(): Promise<SupabaseClient<Database> | null> {
  const env = getEnv();
  if (!env.NEXT_PUBLIC_SUPABASE_URL || !env.NEXT_PUBLIC_SUPABASE_ANON_KEY) return null;
  const token = await bearerToken();
  if (token)
    return createClient<Database>(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
  const store = await cookies();
  return createServerClient<Database>(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    {
      cookies: {
        getAll: () => store.getAll(),
        setAll: (list) => {
          try {
            for (const { name, value, options } of list) store.set(name, value, options);
          } catch {
            // Called from a Server Component: the middleware refreshes the session instead.
          }
        },
      },
    },
  );
}

let admin: SupabaseClient<Database> | undefined;

/**
 * Service-role client. SERVER ONLY, bypasses RLS: use exclusively for operations that clients must never
 * perform themselves (PIN hash, device registration, data export, deletion). Always scope by the
 * authenticated user id obtained from `userClient().auth.getUser()`.
 */
export function adminClient(): SupabaseClient<Database> | null {
  const env = getEnv();
  if (!env.NEXT_PUBLIC_SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) return null;
  admin ??= createClient<Database>(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return admin;
}
