import { getTranslations, setRequestLocale } from "next-intl/server";
import { getEnv } from "@/env";
import { first, Flash, input, Label } from "@/components/admin/ui";
import { SubmitButton } from "@/components/forms";
import { verifyMfaAction } from "@/lib/admin/actions";
import { requireAdmin } from "@/lib/admin/ctx";

export const dynamic = "force-dynamic";
type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function Security({ params, searchParams }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const { db } = await requireAdmin(locale, undefined, { skipMfa: true });
  const sp = await searchParams;
  const t = await getTranslations({ locale, namespace: "Admin.security" });
  const required = getEnv().APP_ENV === "production";

  const { data: factors } = await db.auth.mfa.listFactors();
  const verified = factors?.totp.find((f) => f.status === "verified");
  const { data: aal } = await db.auth.mfa.getAuthenticatorAssuranceLevel();
  const stepUp = Boolean(verified) && aal?.currentLevel !== "aal2";

  // Not enrolled: create a pending TOTP factor (stale unverified ones are removed first) and show its QR code.
  let enrol: { id: string; qr: string; secret: string } | null = null;
  if (!verified) {
    for (const f of factors?.all ?? [])
      if (f.status === "unverified") await db.auth.mfa.unenroll({ factorId: f.id });
    const { data } = await db.auth.mfa.enroll({
      factorType: "totp",
      friendlyName: "Shomerr admin",
    });
    if (data) enrol = { id: data.id, qr: data.totp.qr_code, secret: data.totp.secret };
  }

  return (
    <div className="grid max-w-xl gap-5">
      <h1 className="text-fluid-xl font-semibold">{t("title")}</h1>
      <p className="text-text-2">{required ? t("mfaRequired") : t("mfaOptionalDev")}</p>
      {first(sp.required) ? (
        <p role="alert" className="rounded-md border border-warning bg-surface p-3 text-sm">
          {t("needVerify")}
        </p>
      ) : null}
      <Flash locale={locale} ok={first(sp.ok)} err={first(sp.err)} />
      {verified && !stepUp ? (
        <p className="rounded-md border border-success bg-surface p-3">{t("enrolled")}</p>
      ) : null}
      {stepUp && verified ? (
        <form action={verifyMfaAction} className="grid gap-3">
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="factorId" value={verified.id} />
          <div>
            <Label htmlFor="code">{t("code")}</Label>
            <input
              id="code"
              name="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="\d{6}"
              required
              className={input}
            />
          </div>
          <div>
            <SubmitButton>{t("verify")}</SubmitButton>
          </div>
        </form>
      ) : null}
      {enrol ? (
        <section aria-labelledby="enrol" className="grid gap-3">
          <h2 id="enrol" className="text-fluid-base font-semibold">
            {t("enrol")}
          </h2>
          <p className="text-sm text-text-2">{t("scan")}</p>
          {/* Supabase returns the QR as an SVG data URI generated for this one-time secret. */}
          <img src={enrol.qr} alt="" width={176} height={176} className="rounded-md bg-white p-2" />
          <p className="text-sm">
            {t("secret")}: <code className="break-all">{enrol.secret}</code>
          </p>
          <form action={verifyMfaAction} className="grid gap-3">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="factorId" value={enrol.id} />
            <div>
              <Label htmlFor="code">{t("code")}</Label>
              <input
                id="code"
                name="code"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="\d{6}"
                required
                className={input}
              />
            </div>
            <div>
              <SubmitButton>{t("verify")}</SubmitButton>
            </div>
          </form>
        </section>
      ) : null}
    </div>
  );
}
