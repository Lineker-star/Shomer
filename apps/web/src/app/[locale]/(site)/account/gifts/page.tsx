import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ButtonLink } from "@/components/ButtonLink";
import { TestModeBanner } from "@/components/TestModeBanner";
import { pageMetadata } from "@/lib/seo";
import { requireSession } from "@/lib/session";
import { userClient } from "@/lib/supabase-server";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Billing" });
  return pageMetadata({ locale, path: "/account/gifts", title: t("gift.title"), noindex: true });
}

export default async function GiftsPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  await requireSession(locale, `/${locale}/account/gifts`);
  const t = await getTranslations({ locale, namespace: "Billing" });
  const db = (await userClient())!;
  // RLS: only the purchaser's own gifts. Unpaid ("pending") gifts are not shown: they carry no value.
  const { data: gifts } = await db
    .from("gifts")
    .select("id,code,status,days,message,created_at,plans(name)")
    .neq("status", "pending")
    .order("created_at", { ascending: false });
  const date = new Intl.DateTimeFormat(locale, { dateStyle: "medium" });
  return (
    <div className="mx-auto grid max-w-3xl gap-6">
      <TestModeBanner locale={locale} />
      <h1 className="text-fluid-xl font-semibold">{t("gift.title")}</h1>
      <p className="text-text-2">{t("gift.intro")}</p>
      <div>
        <ButtonLink href="/pricing">{t("gift.buy")}</ButtonLink>
      </div>
      {!gifts || gifts.length === 0 ? (
        <p className="rounded-lg border border-border bg-surface p-5 text-text-2">
          {t("gift.empty")}
        </p>
      ) : (
        <ul className="grid gap-3">
          {gifts.map((g) => (
            <li key={g.id} className="grid gap-1 rounded-lg border border-border bg-surface p-4">
              <p className="font-semibold">
                {g.plans?.name} · {t("gift.days", { count: g.days })}
              </p>
              <p className="text-sm text-text-2">
                {date.format(new Date(g.created_at))} · {t(`gift.status.${g.status as "paid"}`)}
              </p>
              {g.status === "paid" ? (
                <p>
                  {t("gift.code")}:{" "}
                  <strong dir="ltr" className="select-all font-mono">
                    {g.code}
                  </strong>
                </p>
              ) : null}
              {g.status === "paid" ? (
                <p className="text-sm text-text-2">{t("gift.shareNote")}</p>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
