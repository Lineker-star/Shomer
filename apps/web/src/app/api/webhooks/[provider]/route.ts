import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { BillingError, handleWebhook } from "@/lib/billing";
import { rateLimit } from "@/lib/ratelimit";

/** Provider webhooks. Authenticity = the provider's signature over the raw body; nothing else is trusted. */
export async function POST(req: NextRequest, ctx: { params: Promise<{ provider: string }> }) {
  const { provider } = await ctx.params;
  if (!/^[a-z]{3,20}$/.test(provider))
    return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  if (!(await rateLimit(`wh:${provider}:${ip}`, 300, 60_000)).ok)
    return NextResponse.json({ error: "RATE_LIMITED" }, { status: 429 });
  const raw = await req.text();
  if (raw.length > 100_000) return NextResponse.json({ error: "TOO_LARGE" }, { status: 413 });
  try {
    const outcome = await handleWebhook(provider, raw, req.headers);
    return NextResponse.json({ ok: true, outcome });
  } catch (e) {
    if (e instanceof Error && e.message === "BAD_SIGNATURE")
      return NextResponse.json({ error: "BAD_SIGNATURE" }, { status: 401 });
    if (e instanceof BillingError && e.code === "PROVIDER_UNAVAILABLE")
      return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
    return NextResponse.json({ error: "FAILED" }, { status: 500 }); // the provider will retry
  }
}
