import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { formatMoney } from "@shomer/core";
import { ButtonLink } from "@/components/ButtonLink";
import { SubmitButton } from "@/components/forms";
import { PaymentStatus } from "@/components/PaymentStatus";
import { TestModeBanner } from "@/components/TestModeBanner";
import { simulatePaymentAction } from "@/lib/actions/billing";
import { pageMetadata } from "@/lib/seo";
import { requireSession } from "@/lib/session";
import { userClient } from "@/lib/supabase-server";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ locale: string; id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Billing" });
  return pageMetadata({
    locale,
    path: "/checkout/pending",
    title: t("pending.title"),
    noindex: true,
  });
}

export default async function PendingPage({ params }: Props) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  await requireSession(locale, `/${locale}/checkout/pending/${id}`);
  const t = await getTranslations({ locale, namespace: "Billing" });
  const tt = await getTranslations({ locale });
  const db = (await userClient())!;
  const { data: tx } = await db
    .from("transactions")
    .select("id,status,kind,provider,amount_minor,currency,metadata")
    .eq("id", id)
    .maybeSingle();
  if (!tx) notFound();
  const meta = tx.metadata as { title_id?: string } | null;

  return (
    <div className="mx-auto grid w-full max-w-lg gap-5">
      <TestModeBanner locale={locale} />
      <h1 className="text-fluid-xl font-semibold">{t("pending.title")}</h1>
      <p className="text-text-2">{formatMoney(tx.amount_minor, tx.currency, locale)}</p>

      <PaymentStatus
        id={tx.id}
        initial={tx.status}
        labels={{
          waiting: t("pending.waiting"),
          approve: t("pending.approve"),
          offline: t("pending.offline"),
        }}
      />

      {tx.status === "succeeded" ? (
        <div role="status" className="grid gap-3 rounded-lg border border-success bg-surface p-5">
          <p className="font-semibold">{t("pending.succeeded")}</p>
          <p>{t("pending.successBody")}</p>
          <div className="flex flex-wrap gap-3">
            <ButtonLink href="/account/billing">{t("pending.goBilling")}</ButtonLink>
            <ButtonLink href="/explore" variant="secondary">
              {tt("Home.ctaBrowse")}
            </ButtonLink>
          </div>
        </div>
      ) : null}
      {["failed", "cancelled", "expired", "refunded"].includes(tx.status) ? (
        <div role="alert" className="grid gap-3 rounded-lg border border-danger bg-surface p-5">
          <p className="font-semibold">
            {tx.status === "failed"
              ? t("pending.failed")
              : t(`pending.${tx.status as "expired" | "cancelled" | "refunded"}`)}
          </p>
          {tx.status === "failed" ? <p>{t("pending.failedBody")}</p> : null}
          <div>
            <ButtonLink href={meta?.title_id ? "/explore" : "/pricing"}>
              {t("pending.tryAgain")}
            </ButtonLink>
          </div>
        </div>
      ) : null}

      {tx.provider === "mock" && tx.status === "pending" ? (
        <section
          aria-labelledby="sim"
          className="grid gap-3 rounded-lg border-2 border-warning bg-surface p-5"
        >
          <h2 id="sim" className="font-semibold">
            {t("pending.simulateTitle")}
          </h2>
          <p className="text-sm">{t("pending.simulateNote")}</p>
          <div className="flex flex-wrap gap-3">
            {(["succeeded", "failed"] as const).map((o) => (
              <form key={o} action={simulatePaymentAction}>
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="txId" value={tx.id} />
                <input type="hidden" name="outcome" value={o} />
                <SubmitButton variant="secondary">
                  {t(o === "succeeded" ? "pending.simulateOk" : "pending.simulateFail")}
                </SubmitButton>
              </form>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
