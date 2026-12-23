import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { getMyRoles, requireAdmin } from "@/lib/admin/ctx";
import { rateLimit } from "@/lib/ratelimit";
import { getSession } from "@/lib/session";

const csv = (v: unknown) => {
  const s = v == null ? "" : String(v);
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};
const rows = (head: string[], data: unknown[][]) =>
  [head.join(","), ...data.map((r) => r.map(csv).join(","))].join("\r\n") + "\r\n";

/** Staff CSV exports. Each kind needs the same role as its admin module; row-level security still applies. */
export async function GET(req: NextRequest) {
  const kind = req.nextUrl.searchParams.get("kind");
  const roles = (await getMyRoles()) as string[];
  const who = (await getSession())?.userId;
  if (who && !(await rateLimit(`export:${who}`, 30, 60 * 60_000)).ok)
    return NextResponse.json({ error: "RATE_LIMITED" }, { status: 429 });
  const has = (...r: string[]) => r.some((x) => roles.includes(x));
  let body = "";
  if (
    kind === "titles" &&
    has("super_admin", "content_admin", "rights_manager", "kids_reviewer", "translator")
  ) {
    const { db } = await requireAdmin("en");
    const { data } = await db
      .from("titles")
      .select(
        "slug,type,original_title,original_locale,year,age_rating,status,is_free,is_kids_safe,published_at,updated_at",
      )
      .is("deleted_at", null)
      .order("slug")
      .limit(20000);
    body = rows(
      [
        "slug",
        "type",
        "title",
        "locale",
        "year",
        "age_rating",
        "status",
        "free",
        "kids_safe",
        "published_at",
        "updated_at",
      ],
      (data ?? []).map((r) => [
        r.slug,
        r.type,
        r.original_title,
        r.original_locale,
        r.year,
        r.age_rating,
        r.status,
        r.is_free,
        r.is_kids_safe,
        r.published_at,
        r.updated_at,
      ]),
    );
  } else if (kind === "revenue" && has("super_admin", "finance", "analyst")) {
    const { db } = await requireAdmin("en");
    const days = Math.min(365, Math.max(1, Number(req.nextUrl.searchParams.get("days")) || 30));
    const { data } = await db.rpc("admin_report", { p_days: days });
    const r = data as {
      revenue_by_day: { day: string; currency: string; amount_minor: number; count: number }[];
    } | null;
    body = rows(
      ["day", "currency", "amount_minor", "payments"],
      (r?.revenue_by_day ?? []).map((x) => [x.day, x.currency, x.amount_minor, x.count]),
    );
  } else if (kind === "transactions" && has("super_admin", "finance")) {
    const { db } = await requireAdmin("en");
    const { data } = await db
      .from("transactions")
      .select("id,created_at,status,provider,currency,amount_minor,kind")
      .order("created_at", { ascending: false })
      .limit(20000);
    body = rows(
      ["id", "created_at", "status", "provider", "currency", "amount_minor", "kind"],
      (data ?? []).map((r) => [
        r.id,
        r.created_at,
        r.status,
        r.provider,
        r.currency,
        r.amount_minor,
        r.kind,
      ]),
    );
  } else if (kind === "tickets" && has("super_admin", "support_agent")) {
    const { db } = await requireAdmin("en");
    const { data } = await db
      .from("support_tickets")
      .select("id,created_at,updated_at,status,subject")
      .order("created_at", { ascending: false })
      .limit(20000);
    body = rows(
      ["id", "created_at", "updated_at", "status", "subject"],
      (data ?? []).map((r) => [r.id, r.created_at, r.updated_at, r.status, r.subject]),
    );
  } else return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });
  return new NextResponse(body, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="shomerr-${kind}.csv"`,
      "cache-control": "private, no-store",
    },
  });
}
