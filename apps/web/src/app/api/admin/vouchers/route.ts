import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { z } from "zod";
import { generateVoucherCode, hashVoucherCode } from "@shomer/core";
import { DEFAULT_LOCALE, isLocale } from "@shomer/i18n";
import { getEnv } from "@/env";
import { requireAdmin } from "@/lib/admin/ctx";
import { adminClient } from "@/lib/supabase-server";

const body = z.object({
  name: z.string().trim().min(1).max(80),
  distributor: z.string().trim().max(80).optional(),
  planId: z.uuid(),
  days: z.coerce.number().int().min(1).max(3650),
  count: z.coerce.number().int().min(1).max(1000),
  expiresAt: z.string().optional(),
  format: z.enum(["csv", "print"]).default("csv"),
});

const ESC: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };
const esc = (v: string) => v.replace(/[&<>"]/g, (c) => ESC[c]!);

/** Printable cards (3 per row, never split across pages). Codes live only in this response, like the CSV. */
function printable(
  codes: string[],
  o: { name: string; days: number; url: string; expires: string | null; lang: string },
) {
  const cards = codes
    .map(
      (c) =>
        `<article><h2>Shomerr</h2><p class="c" dir="ltr">${esc(c)}</p><p>${o.days} days</p><p class="u" dir="ltr">${esc(o.url)}</p>${o.expires ? `<p class="u">${esc(o.expires)}</p>` : ""}</article>`,
    )
    .join("");
  const css =
    "body{font-family:system-ui,sans-serif;margin:12mm}main{display:grid;grid-template-columns:repeat(3,1fr);gap:6mm}article{border:1px dashed #555;border-radius:3mm;padding:5mm;break-inside:avoid;text-align:center}h2{margin:0 0 3mm;font-size:14pt}.c{font:bold 15pt ui-monospace,monospace;letter-spacing:.05em;margin:2mm 0}.u{font-size:8pt;color:#444;word-break:break-all}p{margin:1mm 0}@media print{body{margin:0}}";
  return `<!doctype html><html lang="${esc(o.lang)}"><head><meta charset="utf-8"><meta name="robots" content="noindex"><title>${esc(o.name)}</title><style>${css}</style></head><body><main>${cards}</main></body></html>`;
}

/** Generates a batch of single-use codes. The plaintext codes exist only in this CSV response; the database keeps hashes. */
export async function POST(req: NextRequest) {
  const origin = req.headers.get("origin");
  if (!origin || new URL(origin).host !== req.headers.get("host")) {
    return NextResponse.json({ error: "BAD_ORIGIN" }, { status: 403 });
  }
  const fd = await req.formData();
  const l = String(fd.get("locale") ?? "");
  const locale = isLocale(l) ? l : DEFAULT_LOCALE;
  const ctx = await requireAdmin(locale, ["super_admin", "finance"]);
  const parsed = body.safeParse(Object.fromEntries(fd));
  const svc = adminClient();
  const back = (q: string) =>
    NextResponse.redirect(new URL(`/${locale}/admin/vouchers?${q}`, req.url), 303);
  if (!parsed.success || !svc) return back("err=invalid");
  const d = parsed.data;

  const { data: batch, error } = await svc
    .from("voucher_batches")
    .insert({
      name: d.name,
      distributor: d.distributor || null,
      plan_id: d.planId,
      duration_days: d.days,
      expires_at: d.expiresAt ? new Date(`${d.expiresAt}T23:59:59Z`).toISOString() : null,
      created_by: ctx.session.userId,
    })
    .select("id")
    .single();
  if (error || !batch) return back("err=invalid");

  const codes = new Set<string>();
  while (codes.size < d.count) codes.add(generateVoucherCode());
  const rows = await Promise.all(
    [...codes].map(async (code) => ({
      batch_id: batch.id,
      code_hash: await hashVoucherCode(code),
    })),
  );
  const ins = await svc.from("vouchers").insert(rows);
  if (ins.error) {
    await svc.from("voucher_batches").delete().eq("id", batch.id);
    return back("err=generic");
  }
  await svc.from("admin_audit_logs").insert({
    actor_id: ctx.session.userId,
    action: "voucher_batch.created",
    entity_type: "voucher_batch",
    entity_id: batch.id,
    details: { name: d.name, count: d.count, days: d.days },
  });

  if (d.format === "print") {
    const html = printable([...codes], {
      name: d.name,
      days: d.days,
      url: `${getEnv().NEXT_PUBLIC_APP_URL}/${locale}/account/billing`,
      expires: d.expiresAt ?? null,
      lang: locale,
    });
    return new NextResponse(html, {
      headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
    });
  }
  const safeName = /^[=+\-@\t\r]/.test(d.name) ? `'${d.name}` : d.name; // no spreadsheet formula injection
  const csv = [
    "code,batch,days",
    ...[...codes].map((c) => `${c},"${safeName.replace(/"/g, '""')}",${d.days}`),
  ].join("\n");
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="vouchers-${batch.id.slice(0, 8)}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
