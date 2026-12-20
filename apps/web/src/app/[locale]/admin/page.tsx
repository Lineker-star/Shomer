import { getTranslations, setRequestLocale } from "next-intl/server";
import { requireAdmin } from "@/lib/admin/ctx";

export const dynamic = "force-dynamic";

export default async function Dashboard({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const { db } = await requireAdmin(locale);
  const t = await getTranslations({ locale, namespace: "Admin.dashboard" });
  const count = async (q: PromiseLike<{ count: number | null }>) => (await q).count ?? 0;
  const head = { count: "exact", head: true } as const;
  const in30 = new Date(Date.now() + 30 * 86_400_000).toISOString();
  const [published, drafts, inReview, kids, rights, expiring] = await Promise.all([
    count(db.from("titles").select("id", head).eq("status", "published").is("deleted_at", null)),
    count(db.from("titles").select("id", head).eq("status", "draft").is("deleted_at", null)),
    count(db.from("titles").select("id", head).eq("status", "in_review").is("deleted_at", null)),
    count(
      db
        .from("titles")
        .select("id", head)
        .eq("kids_review_status", "pending")
        .is("deleted_at", null),
    ),
    count(db.from("rights_records").select("id", head).eq("status", "pending")),
    count(
      db
        .from("rights_records")
        .select("id", head)
        .eq("status", "approved")
        .not("ends_at", "is", null)
        .lt("ends_at", in30)
        .gt("ends_at", new Date().toISOString()),
    ),
  ]);
  const stats = [
    [t("published"), published],
    [t("drafts"), drafts],
    [t("inReview"), inReview],
    [t("pendingKids"), kids],
    [t("pendingRights"), rights],
    [t("expiringRights"), expiring],
  ] as const;
  return (
    <div className="grid gap-6">
      <h1 className="text-fluid-xl font-semibold">{t("title")}</h1>
      <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {stats.map(([label, n]) => (
          <div key={label} className="rounded-lg border border-border bg-surface p-4">
            <dt className="text-sm text-text-2">{label}</dt>
            <dd className="mt-1 text-fluid-lg font-semibold">{n}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
