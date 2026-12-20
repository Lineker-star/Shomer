import type { NextRequest } from "next/server";
import { apiError, apiOk } from "@/lib/api";
import { userClient } from "@/lib/supabase-server";

/** Polled by the "waiting for payment" screen. RLS: only the owner can read their transaction. */
export async function GET(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return apiError(404, "NOT_FOUND");
  const db = await userClient();
  if (!db) return apiError(401, "UNAUTHENTICATED");
  const { data } = await db.from("transactions").select("status").eq("id", id).maybeSingle();
  if (!data) return apiError(404, "NOT_FOUND");
  return apiOk({ status: data.status });
}
