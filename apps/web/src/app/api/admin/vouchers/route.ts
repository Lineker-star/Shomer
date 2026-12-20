import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { z } from "zod";
import { generateVoucherCode, hashVoucherCode } from "@shomer/core";
import { DEFAULT_LOCALE, isLocale } from "@shomer/i18n";
import { requireAdmin } from "@/lib/admin/ctx";
import { adminClient } from "@/lib/supabase-server";

const body = z.object({
  name: z.string().trim().min(1).max(80),
  distributor: z.string().trim().max(80).optional(),
  planId: z.uuid(),
  days: z.coerce.number().int().min(1).max(3650),
  count: z.coerce.number().int().min(1).max(1000),
  expiresAt: z.string().optional(),
});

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
