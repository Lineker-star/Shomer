import { NextResponse } from "next/server";
import { publicClient } from "@/lib/supabase";

export const dynamic = "force-dynamic";

/** Uptime probe: reports only ok/degraded per dependency, never details or versions (SPEC 16). */
export async function GET() {
  let db = false;
  try {
    const client = publicClient();
    if (!client) throw new Error("not configured");
    const { error } = await client.from("titles").select("id", { head: true }).limit(1);
    db = !error;
  } catch {
    db = false;
  }
  return NextResponse.json(
    { status: db ? "ok" : "degraded", db: db ? "ok" : "down" },
    { status: db ? 200 : 503, headers: { "Cache-Control": "no-store" } },
  );
}
