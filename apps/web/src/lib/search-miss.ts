import "server-only";
import { rateLimit } from "./ratelimit";
import { adminClient } from "./supabase-server";

/** Records an anonymous "no results" query for the content team. Throttled globally; failures are ignored. */
export async function logSearchMiss(query: string, locale: string): Promise<void> {
  try {
    const db = adminClient();
    if (!db) return;
    if (!(await rateLimit("searchmiss:all", 120, 60_000)).ok) return;
    await db
      .from("search_misses")
      .insert({ query: query.trim().toLowerCase().slice(0, 100), locale: locale.slice(0, 12) });
  } catch {
    /* logging must never break search */
  }
}
