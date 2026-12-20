import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { formatMoney } from "@shomer/core";
import { ButtonLink } from "@/components/ButtonLink";
import { Field, inputClass, Notice, SubmitButton } from "@/components/forms";
import { TestModeBanner } from "@/components/TestModeBanner";
import { Turnstile } from "@/components/Turnstile";
import { cancelSubscriptionAction, redeemVoucherAction } from "@/lib/actions/billing";
import { first } from "@/lib/auth-errors";
import { pageMetadata } from "@/lib/seo";
import { requireSession } from "@/lib/session";
import { userClient } from "@/lib/supabase-server";

export const dynamic = "force-dynamic";
type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Billing" });
  return pageMetadata({
    locale,
    path: "/account/billing",
    title: t("billing.title"),
    noindex: true,
  });
}

export default async function BillingPage({ params, searchParams }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  await requireSession(locale, `/${locale}/account/billing`);
  const sp = await searchParams;
  const t = await getTranslations({ locale, namespace: "Billing" });
  const db = (await userClient())!;
  const date = new Intl.DateTimeFormat(locale, { dateStyle: "medium" });

  const [{ data: sub }, { data: txs }, { data: rentals }, { data: purchases }] = await Promise.all([
    db
      .from("subscriptions")
      .select("id,status,current_period_end,cancel_at_period_end,plans(name)")
      .in("status", ["active", "grace"])
      .order("current_period_end", { ascending: false })
      .limit(1)
      .maybeSingle(),
    db
      .from("transactions")
      .select("id,kind,status,amount_minor,currency,created_at,metadata")
      .order("created_at", { ascending: false })
      .limit(50),
    db
      .from("rentals")
      .select("id,expires_at,first_played_at,titles(original_title)")
      .order("created_at", { ascending: false }),
    db
      .from("purchases")
      .select("id,titles(original_title)")
      .order("created_at", { ascending: false }),
  ]);
  const err = first(sp.err);
  const okMsg = first(sp.ok);

  return (
    <div className="mx-auto grid max-w-3xl gap-8">
      <TestModeBanner locale={locale} />
      <h1 className="text-fluid-xl font-semibold">{t("billing.title")}</h1>
      {err ? (
        <Notice tone="error">
          {t.has(`errors.${err}`) ? t(`errors.${err}`) : t("errors.generic")}
        </Notice>
      ) : null}
      {okMsg ? (
        <Notice tone="success">
          {okMsg === "voucher"
            ? t("billing.voucher")
            : okMsg === "gift"
              ? t("billing.giftRedeemed")
              : okMsg === "cancelled"
                ? t("billing.cancelled")
                : t("billing.resumed")}
        </Notice>
      ) : null}

      <section
        aria-labelledby="plan"
        className="grid gap-3 rounded-lg border border-border bg-surface p-5"
      >
        <h2 id="plan" className="text-fluid-base font-semibold">
          {t("billing.plan")}
        </h2>
        {sub ? (
          <>
            <p>
              <strong>{sub.plans?.name}</strong> ·{" "}
              {t(`billing.status.${sub.status as "active" | "grace"}`)}
            </p>
            <p className="text-text-2">
              {sub.status === "grace"
                ? t("billing.graceUntil", {
                    date: date.format(
                      new Date(new Date(sub.current_period_end).getTime() + 3 * 86_400_000),
                    ),
                  })
                : sub.cancel_at_period_end
                  ? t("billing.endsOn", { date: date.format(new Date(sub.current_period_end)) })
                  : t("billing.renews", { date: date.format(new Date(sub.current_period_end)) })}
            </p>
            <div className="flex flex-wrap gap-3">
              <ButtonLink href="/pricing">{t("billing.renewNow")}</ButtonLink>
              <form action={cancelSubscriptionAction}>
                <input type="hidden" name="locale" value={locale} />
                {sub.cancel_at_period_end ? <input type="hidden" name="resume" value="1" /> : null}
                <SubmitButton variant="secondary">
                  {sub.cancel_at_period_end ? t("billing.resume") : t("billing.cancel")}
                </SubmitButton>
              </form>
            </div>
          </>
        ) : (
          <>
            <p className="text-text-2">{t("billing.none")}</p>
            <div>
              <ButtonLink href="/pricing">{t("pricing.title")}</ButtonLink>
            </div>
          </>
        )}
      </section>

      <nav aria-label={t("billing.more")} className="flex flex-wrap gap-3">
        <ButtonLink variant="secondary" href="/account/gifts">
          {t("gift.title")}
        </ButtonLink>
        <ButtonLink variant="secondary" href="/account/group">
          {t("group.title")}
        </ButtonLink>
      </nav>

      <section
        aria-labelledby="voucher"
        className="grid gap-3 rounded-lg border border-border bg-surface p-5"
      >
        <h2 id="voucher" className="text-fluid-base font-semibold">
          {t("billing.voucherTitle")}
        </h2>
        <form action={redeemVoucherAction} className="grid gap-3 sm:max-w-sm">
          <input type="hidden" name="locale" value={locale} />
          <Field id="code" label={t("billing.voucherCode")} hint={t("billing.voucherHint")}>
            <input
              id="code"
              name="code"
              required
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              aria-describedby="code-hint"
              className={`${inputClass} uppercase`}
            />
          </Field>
          <Turnstile />
          <SubmitButton>{t("billing.redeem")}</SubmitButton>
        </form>
      </section>

      <section aria-labelledby="owned" className="grid gap-3">
        <h2 id="owned" className="text-fluid-base font-semibold">
          {t("billing.rentals")} / {t("billing.purchases")}
        </h2>
        {(rentals?.length ?? 0) + (purchases?.length ?? 0) === 0 ? (
          <p className="text-text-2">{t("billing.none2")}</p>
        ) : (
          <ul className="grid gap-2">
            {rentals?.map((r) => (
              <li key={r.id} className="rounded-md border border-border bg-surface p-3">
                {r.titles?.original_title} —{" "}
                {r.first_played_at
                  ? t("billing.rentalUntil", { date: date.format(new Date(r.expires_at)) })
                  : t("billing.rentalNotStarted")}
              </li>
            ))}
            {purchases?.map((p) => (
              <li key={p.id} className="rounded-md border border-border bg-surface p-3">
                {p.titles?.original_title}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="history" className="grid gap-3">
        <h2 id="history" className="text-fluid-base font-semibold">
          {t("billing.history")}
        </h2>
        {!txs || txs.length === 0 ? (
          <p className="text-text-2">{t("billing.empty")}</p>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full min-w-[30rem] text-start">
              <caption className="sr-only">{t("billing.history")}</caption>
              <thead className="bg-surface-2">
                <tr>
                  {(["date", "description", "amount", "state"] as const).map((c) => (
                    <th key={c} scope="col" className="p-3 text-start text-sm font-semibold">
                      {t(`billing.${c}`)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {txs.map((x) => (
                  <tr key={x.id}>
                    <td className="p-3 text-sm">{date.format(new Date(x.created_at))}</td>
                    <td className="p-3 text-sm">
                      {t(
                        `billing.kinds.${x.kind as "subscription" | "rental" | "purchase" | "voucher" | "refund"}`,
                      )}
                    </td>
                    <td className="p-3 text-sm">
                      {formatMoney(x.amount_minor, x.currency, locale)}
                    </td>
                    <td className="p-3 text-sm">{t(`billing.states.${x.status}`)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
