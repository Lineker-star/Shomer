import type { Metadata } from "next";
import { TimezoneField } from "@/components/TimezoneField";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { cookies } from "next/headers";
import { ButtonLink } from "@/components/ButtonLink";
import { Link } from "@/i18n/navigation";
import { Field, inputClass, Notice, SubmitButton } from "@/components/forms";
import { SectionTabs } from "@/components/SectionTabs";
import { PushToggle } from "@/components/PushToggle";
import { resetRecommendationsAction } from "@/lib/actions/social";
import {
  cancelDeletionAction,
  changePasswordAction,
  clearBlocksAction,
  requestDeletionAction,
  revokeDeviceAction,
  savePrefsAction,
  signOutOthersAction,
} from "@/lib/actions/account";
import { PREF_CATEGORIES } from "@/lib/constants";
import { first } from "@/lib/auth-errors";
import { isActivePartner } from "@/lib/partner";
import { pageMetadata } from "@/lib/seo";
import { DEVICE_COOKIE, getActiveProfile, requireSession } from "@/lib/session";
import { userClient } from "@/lib/supabase-server";

export const dynamic = "force-dynamic";
type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Account" });
  return pageMetadata({ locale, path: "/account", title: t("title"), noindex: true });
}

export default async function AccountPage({ params, searchParams }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const session = await requireSession(locale, `/${locale}/account`);
  const sp = await searchParams;
  const t = await getTranslations({ locale, namespace: "Account" });
  const tabsT = await getTranslations({ locale, namespace: "Tabs" });
  const tPartner = await getTranslations({ locale, namespace: "Partner" });
  const partnerActive = await isActivePartner();
  const db = (await userClient())!;
  const active = await getActiveProfile();
  const kids = active?.isKids ?? false;
  const thisDevice = (await cookies()).get(DEVICE_COOKIE)?.value;
  const fmt = new Intl.DateTimeFormat(locale, { dateStyle: "medium" });

  const tSafety = await getTranslations({ locale, namespace: "Safety" });
  const { data: blockCount } = await db.rpc("my_block_count");
  const [{ data: devices }, { data: prefs }] = await Promise.all([
    db
      .from("devices")
      .select("id,name,platform,last_seen_at")
      .order("last_seen_at", { ascending: false }),
    db
      .from("notification_prefs")
      .select("category,in_app,email,push,quiet_hours_start,quiet_hours_end"),
  ]);
  const quiet = prefs?.find((p) => p.quiet_hours_start != null);
  const { data: tzRow } = await db
    .from("profiles")
    .select("timezone")
    .eq("id", session.userId)
    .maybeSingle();
  const tzStored = tzRow?.timezone ?? null;
  const pref = (c: string) => prefs?.find((p) => p.category === c);
  const deletionDate = session.deletionRequestedAt
    ? fmt.format(new Date(new Date(session.deletionRequestedAt).getTime() + 30 * 86_400_000))
    : null;

  return (
    <div data-tabscope className="mx-auto grid max-w-2xl gap-8">
      <h1 className="text-fluid-xl font-semibold">{t("title")}</h1>
      <SectionTabs
        label={tabsT("label")}
        tabs={[
          { id: "profile", label: tabsT("profile") },
          { id: "alerts", label: tabsT("alerts") },
          { id: "security", label: tabsT("security") },
          { id: "plan", label: tabsT("plan") },
        ]}
      />
      {kids ? null : (
        <div>
          <ButtonLink href="/account/billing" variant="secondary">
            {t("billingLink")}
          </ButtonLink>{" "}
          <ButtonLink href="/account/support" variant="secondary">
            {t("supportLink")}
          </ButtonLink>
        </div>
      )}
      {first(sp.password) ? <Notice tone="success">{t("passwordDone")}</Notice> : null}
      {first(sp.others) ? <Notice tone="success">{t("signedOutOthers")}</Notice> : null}
      {first(sp.recs) ? <Notice tone="success">{t("recsReset")}</Notice> : null}
      {first(sp.prefs) ? <Notice tone="success">{t("prefsSaved")}</Notice> : null}
      {first(sp.cancelled) ? <Notice tone="success">{t("deleteCancelled")}</Notice> : null}
      {first(sp.error) ? (
        <Notice tone="error">
          {(await getTranslations({ locale, namespace: "Auth" }))("errWeakPassword")}
        </Notice>
      ) : null}

      <section data-tabpane="profile" aria-labelledby="acc-email" className="grid gap-2">
        <h2 id="acc-email" className="text-fluid-lg font-semibold">
          {t("email")}
        </h2>
        <p>{session.email}</p>
        <div>
          <ButtonLink href="/profiles/manage" variant="secondary">
            {t("profilesLink")}
          </ButtonLink>
          {kids ? null : (
            <ButtonLink href="/playlists" variant="secondary">
              {t("playlistsLink")}
            </ButtonLink>
          )}
          {partnerActive ? (
            <ButtonLink href="/partner" variant="secondary">
              {tPartner("accountLink")}
            </ButtonLink>
          ) : null}
        </div>
      </section>

      {!kids && process.env.WEB_PUSH_VAPID_PUBLIC_KEY ? (
        <section
          data-tabpane="alerts"
          aria-labelledby="acc-push"
          className="grid max-w-prose gap-2"
        >
          <h2 id="acc-push" className="text-fluid-lg font-semibold">
            {t("pushTitle")}
          </h2>
          <PushToggle
            publicKey={process.env.WEB_PUSH_VAPID_PUBLIC_KEY}
            labels={{
              explain: t("pushExplain"),
              enable: t("pushEnable"),
              disable: t("pushDisable"),
              test: t("pushTest"),
              enabled: t("pushEnabled"),
              denied: t("pushDenied"),
              unsupported: t("pushUnsupported"),
              failed: t("pushFailed"),
            }}
          />
        </section>
      ) : null}

      {active ? (
        <section
          data-tabpane="alerts"
          aria-labelledby="acc-recs"
          className="grid max-w-prose gap-2"
        >
          <h2 id="acc-recs" className="text-fluid-lg font-semibold">
            {t("recsTitle")}
          </h2>
          <p className="text-text-2">{t("recsBody")}</p>
          <Link href="/history" className="text-primary underline underline-offset-4">
            {t("viewHistory")}
          </Link>
          <form action={resetRecommendationsAction}>
            <input type="hidden" name="locale" value={locale} />
            <SubmitButton variant="secondary">{t("recsReset")}</SubmitButton>
          </form>
        </section>
      ) : null}

      <section data-tabpane="security" aria-labelledby="acc-pw" className="grid gap-3">
        <h2 id="acc-pw" className="text-fluid-lg font-semibold">
          {t("passwordTitle")}
        </h2>
        <form action={changePasswordAction} className="grid max-w-sm gap-3">
          <input type="hidden" name="locale" value={locale} />
          <Field
            id="pw"
            label={(await getTranslations({ locale, namespace: "Auth" }))("newPassword")}
          >
            <input
              id="pw"
              name="password"
              type="password"
              autoComplete="new-password"
              minLength={10}
              maxLength={128}
              required
              className={inputClass}
            />
          </Field>
          <div>
            <SubmitButton>{t("passwordSubmit")}</SubmitButton>
          </div>
        </form>
      </section>

      {blockCount ? (
        <section data-tabpane="security" aria-labelledby="acc-blocks" className="grid gap-2">
          <h2 id="acc-blocks" className="text-fluid-lg font-semibold">
            {tSafety("blockedTitle")}
          </h2>
          <p className="text-text-2">{tSafety("blockedCount", { count: blockCount })}</p>
          <form action={clearBlocksAction}>
            <input type="hidden" name="locale" value={locale} />
            <SubmitButton variant="secondary">{tSafety("unblockAll")}</SubmitButton>
          </form>
        </section>
      ) : null}

      <section data-tabpane="security" aria-labelledby="acc-dev" className="grid gap-3">
        <h2 id="acc-dev" className="text-fluid-lg font-semibold">
          {t("devicesTitle")}
        </h2>
        {!devices || devices.length === 0 ? (
          <p className="text-text-2">{t("devicesEmpty")}</p>
        ) : (
          <ul className="grid gap-2">
            {devices.map((d) => (
              <li
                key={d.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-surface p-3"
              >
                <div>
                  <p className="font-medium">
                    {d.name ?? d.platform}
                    {d.id === thisDevice ? (
                      <span className="ms-2 text-sm text-text-2">({t("thisDevice")})</span>
                    ) : null}
                  </p>
                  <p className="text-sm text-text-2">
                    {t("lastSeen", { date: fmt.format(new Date(d.last_seen_at)) })}
                  </p>
                </div>
                {d.id !== thisDevice ? (
                  <form action={revokeDeviceAction}>
                    <input type="hidden" name="locale" value={locale} />
                    <input type="hidden" name="id" value={d.id} />
                    <SubmitButton variant="secondary">{t("revoke")}</SubmitButton>
                  </form>
                ) : null}
              </li>
            ))}
          </ul>
        )}
        <form action={signOutOthersAction}>
          <input type="hidden" name="locale" value={locale} />
          <SubmitButton variant="secondary">{t("signOutOthers")}</SubmitButton>
        </form>
      </section>

      <section data-tabpane="alerts" aria-labelledby="acc-notif" className="grid gap-3">
        <h2 id="acc-notif" className="text-fluid-lg font-semibold">
          {t("notificationsTitle")}
        </h2>
        <form action={savePrefsAction} className="grid gap-3">
          <input type="hidden" name="locale" value={locale} />
          {PREF_CATEGORIES.map((c) => (
            <fieldset
              key={c}
              className="flex flex-wrap items-center gap-x-6 gap-y-1 rounded-lg border border-border bg-surface p-3"
            >
              <legend className="px-1 text-sm font-medium">{t(`categories.${c}`)}</legend>
              <label className="flex min-h-11 items-center gap-2">
                <input
                  type="checkbox"
                  name={`${c}.inApp`}
                  defaultChecked={pref(c)?.in_app ?? true}
                  disabled={c === "account" || c === "billing"}
                  className="size-5"
                />
                {t("inApp")}
              </label>
              <label className="flex min-h-11 items-center gap-2">
                <input
                  type="checkbox"
                  name={`${c}.email`}
                  defaultChecked={pref(c)?.email ?? true}
                  className="size-5"
                />
                {t("byEmail")}
              </label>
              <label className="flex min-h-11 items-center gap-2">
                <input
                  type="checkbox"
                  name={`${c}.push`}
                  defaultChecked={pref(c)?.push ?? false}
                  className="size-5"
                />
                {t("byPush")}
              </label>
            </fieldset>
          ))}
          <fieldset className="grid gap-2 rounded-lg border border-border bg-surface p-3">
            <legend className="px-1 text-sm font-medium">{t("quietTitle")}</legend>
            <p className="text-sm text-text-2">{t("quietHelp")}</p>
            <TimezoneField initial={tzStored} />
            <div className="flex flex-wrap gap-4">
              {(["quietStart", "quietEnd"] as const).map((k) => (
                <label key={k} className="grid gap-1 text-sm">
                  {t(k === "quietStart" ? "quietFrom" : "quietTo")}
                  <select
                    name={k}
                    defaultValue={
                      (k === "quietStart" ? quiet?.quiet_hours_start : quiet?.quiet_hours_end) ?? ""
                    }
                    className="min-h-11 rounded-lg border border-border bg-surface px-3"
                  >
                    <option value="">{t("quietOff")}</option>
                    {Array.from({ length: 24 }, (_, h) => (
                      <option key={h} value={h}>
                        {String(h).padStart(2, "0")}:00
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
          </fieldset>
          <div>
            <SubmitButton>{t("savePrefs")}</SubmitButton>
          </div>
        </form>
      </section>

      <section data-tabpane="plan" aria-labelledby="acc-sub" className="grid gap-2">
        <h2 id="acc-sub" className="text-fluid-lg font-semibold">
          {t("subscriptionTitle")}
        </h2>
        <p className="text-text-2">{t("subscriptionBody")}</p>
      </section>

      {!kids ? (
        <>
          <section data-tabpane="plan" aria-labelledby="acc-data" className="grid gap-2">
            <h2 id="acc-data" className="text-fluid-lg font-semibold">
              {t("exportTitle")}
            </h2>
            <p className="text-text-2">{t("exportBody")}</p>
            <form action="/api/me/export" method="post">
              <SubmitButton variant="secondary">{t("exportButton")}</SubmitButton>
            </form>
          </section>

          <section data-tabpane="plan" aria-labelledby="acc-del" className="grid gap-2">
            <h2 id="acc-del" className="text-fluid-lg font-semibold">
              {t("deleteTitle")}
            </h2>
            <p className="text-text-2">{t("deleteBody")}</p>
            {deletionDate ? (
              <>
                <Notice tone="info">{t("deleteRequested", { date: deletionDate })}</Notice>
                <form action={cancelDeletionAction}>
                  <input type="hidden" name="locale" value={locale} />
                  <SubmitButton>{t("deleteCancel")}</SubmitButton>
                </form>
              </>
            ) : (
              <form action={requestDeletionAction}>
                <input type="hidden" name="locale" value={locale} />
                <SubmitButton variant="danger">{t("deleteButton")}</SubmitButton>
              </form>
            )}
          </section>
        </>
      ) : null}
    </div>
  );
}
