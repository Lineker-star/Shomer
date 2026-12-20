import "server-only";
import { publicClient } from "./supabase";

/** Which optional sign-in methods the owner has switched on (public app_config flags, off by default). */
export async function authProviders(): Promise<{ google: boolean; phone: boolean }> {
  const db = publicClient();
  if (!db) return { google: false, phone: false };
  const { data } = await db
    .from("app_config")
    .select("key,value")
    .in("key", ["auth.google_enabled", "auth.phone_enabled"]);
  const on = (k: string) => data?.find((r) => r.key === k)?.value === true;
  return { google: on("auth.google_enabled"), phone: on("auth.phone_enabled") };
}
