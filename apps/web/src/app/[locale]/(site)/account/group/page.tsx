import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ButtonLink } from "@/components/ButtonLink";
import { Field, inputClass, Notice, SubmitButton } from "@/components/forms";
import { createSeatAction, joinGroupAction, revokeSeatAction } from "@/lib/actions/group";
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
  return pageMetadata({ locale, path: "/account/group", title: t("group.title"), noindex: true });
}

export default async function GroupPage({ params, searchParams }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const session = await requireSession(locale, `/${locale}/account/group`);
  const sp = await searchParams;
  const t = await getTranslations({ locale, namespace: "Billing" });
  const db = (await userClient())!;
  const [{ data: seats }, { data: sub }] = await Promise.all([
    db
      .from("group_seats")
      .select("id,owner_id,member_id,invite_code,status,claimed_at")
      .order("created_at", { ascending: true }),
    db
      .from("subscriptions")
      .select("provider,plans(name,seats)")
      .in("status", ["active", "grace"])
      .order("current_period_end", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);
  const mine = (seats ?? []).filter((s) => s.owner_id === session.userId);
  const joined = (seats ?? []).find((s) => s.member_id === session.userId && s.status === "active");
  const cap = sub && sub.provider !== "group" ? (sub.plans?.seats ?? 0) : 0;
  const used = mine.filter((s) => s.status !== "revoked").length;
  const err = first(sp.err);
  const ok = first(sp.ok);
  return (
    <div className="mx-auto grid max-w-3xl gap-6">
      <h1 className="text-fluid-xl font-semibold">{t("group.title")}</h1>
      {err ? (
        <Notice tone="error">
          {t.has(`errors.${err}`) ? t(`errors.${err}`) : t("errors.generic")}
        </Notice>
      ) : null}
      {ok ? (
        <Notice tone="success">
          {t.has(`group.ok.${ok}`) ? t(`group.ok.${ok}`) : t("group.ok.seat")}
        </Notice>
      ) : null}

      {joined ? (
        <p className="rounded-lg border border-border bg-surface p-5">{t("group.member")}</p>
      ) : null}

      <section
        aria-labelledby="own"
        className="grid gap-3 rounded-lg border border-border bg-surface p-5"
      >
        <h2 id="own" className="text-fluid-base font-semibold">
          {t("group.manage")}
        </h2>
        {cap === 0 ? (
          <>
            <p className="text-text-2">{t("group.noPlan")}</p>
            <div>
              <ButtonLink href="/pricing">{t("pricing.title")}</ButtonLink>
            </div>
          </>
        ) : (
          <>
            <p>{t("group.used", { used, cap })}</p>
            <form action={createSeatAction}>
              <input type="hidden" name="locale" value={locale} />
              <SubmitButton>{t("group.invite")}</SubmitButton>
            </form>
            <ul className="grid gap-2">
              {mine
                .filter((s) => s.status !== "revoked")
                .map((s) => (
                  <li
                    key={s.id}
                    className="flex flex-wrap items-center gap-3 rounded-md border border-border p-3"
                  >
                    <span dir="ltr" className="select-all font-mono">
                      {s.invite_code}
                    </span>
                    <span className="text-sm text-text-2">
                      {s.status === "active" ? t("group.taken") : t("group.open")}
                    </span>
                    <form action={revokeSeatAction} className="ms-auto">
                      <input type="hidden" name="locale" value={locale} />
                      <input type="hidden" name="seatId" value={s.id} />
                      <SubmitButton variant="secondary">{t("group.revoke")}</SubmitButton>
                    </form>
                  </li>
                ))}
            </ul>
            <p className="text-sm text-text-2">{t("group.shareNote")}</p>
          </>
        )}
      </section>

      <section
        aria-labelledby="join"
        className="grid gap-3 rounded-lg border border-border bg-surface p-5"
      >
        <h2 id="join" className="text-fluid-base font-semibold">
          {t("group.joinTitle")}
        </h2>
        <form action={joinGroupAction} className="grid gap-3 sm:max-w-sm">
          <input type="hidden" name="locale" value={locale} />
          <Field id="code" label={t("group.joinCode")}>
            <input
              id="code"
              name="code"
              required
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              className={`${inputClass} uppercase`}
            />
          </Field>
          <SubmitButton>{t("group.join")}</SubmitButton>
        </form>
      </section>
    </div>
  );
}
