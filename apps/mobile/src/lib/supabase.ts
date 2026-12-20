import "react-native-url-polyfill/auto";
import * as SecureStore from "expo-secure-store";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "./config";

/** Session tokens live in the Android Keystore-backed secure store, never in plain storage. SecureStore values are limited
 *  in size, so the adapter chunks them. */
const CHUNK = 1800;
const storage = {
  async getItem(key: string): Promise<string | null> {
    const n = Number((await SecureStore.getItemAsync(`${key}.n`)) ?? 0);
    if (!n) return null;
    const parts: string[] = [];
    for (let i = 0; i < n; i++) parts.push((await SecureStore.getItemAsync(`${key}.${i}`)) ?? "");
    return parts.join("");
  },
  async setItem(key: string, value: string): Promise<void> {
    const n = Math.ceil(value.length / CHUNK);
    for (let i = 0; i < n; i++)
      await SecureStore.setItemAsync(`${key}.${i}`, value.slice(i * CHUNK, (i + 1) * CHUNK));
    await SecureStore.setItemAsync(`${key}.n`, String(n));
  },
  async removeItem(key: string): Promise<void> {
    const n = Number((await SecureStore.getItemAsync(`${key}.n`)) ?? 0);
    for (let i = 0; i < n; i++) await SecureStore.deleteItemAsync(`${key}.${i}`);
    await SecureStore.deleteItemAsync(`${key}.n`);
  },
};

export const supabase = createClient(
  SUPABASE_URL || "http://localhost",
  SUPABASE_ANON_KEY || "anon",
  {
    auth: { storage, autoRefreshToken: true, persistSession: true, detectSessionInUrl: false },
  },
);
