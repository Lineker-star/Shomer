import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { requirePartner } from "@/lib/partner";
import { rateLimit } from "@/lib/ratelimit";

const csv = (v: string | number) => {
  const s = String(v);
  // Neutralise spreadsheet formulas in titles.
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

/** Aggregated statistics of the signed-in partner's own titles as CSV. Never contains viewer identities. */
export async function GET(req: NextRequest) {
  const days = [7, 30, 90, 365].includes(Number(req.nextUrl.searchParams.get("days")))
    ? Number(req.nextUrl.searchParams.get("days"))
    : 30;
  const { db, partner, session } = await requirePartner("en");
  if (!(await rateLimit(`pstats:${session.userId}`, 60, 60 * 60_000)).ok)
    return NextResponse.json({ error: "RATE_LIMITED" }, { status: 429 });
  const { data, error } = await db.rpc("partner_stats_titles", {
    p_partner: partner.id,
    p_days: days,
  });
  if (error) return NextResponse.json({ error: "FAILED" }, { status: 500 });
  const lines = [
    "slug,title,status,views,hours_watched,unique_viewers",
    ...(data ?? []).map((r) =>
      [
        r.slug,
        r.title,
        r.status,
        Number(r.views),
        (Number(r.watch_seconds) / 3600).toFixed(2),
        Number(r.viewers),
      ]
        .map(csv)
        .join(","),
    ),
  ];
  return new NextResponse(lines.join("\r\n") + "\r\n", {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="shomer-stats-${days}d.csv"`,
      "cache-control": "private, no-store",
    },
  });
}
