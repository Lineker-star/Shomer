/** Public, non-secret configuration baked into the bundle. The service-role key must never appear here. */
export const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL ?? "";
export const SUPABASE_ANON_KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? "";
/** Base URL of the Shomerr web app (playback + account APIs). */
export const API_URL = (process.env.EXPO_PUBLIC_API_URL ?? "").replace(/\/$/, "");
/** Store builds hide every purchase UI (SPEC 7.x). */
export const STORE_BUILD = process.env.EXPO_PUBLIC_STORE_BUILD === "true";
export const configured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY && API_URL);
