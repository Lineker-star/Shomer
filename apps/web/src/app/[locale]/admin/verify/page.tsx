import { getTranslations, setRequestLocale } from "next-intl/server";
import { first, input, Label } from "@/components/admin/ui";
import { SubmitButton } from "@/components/forms";
import { requireAdmin } from "@/lib/admin/ctx";
import { maskEmail } from "@/lib/admin/email-2fa";
import { sendAdminCodeAction, verifyAdminCodeAction } from "@/lib/admin/email-2fa-actions";

export const dynamic = "force-dynamic";
type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function VerifyAdmin({ params, searchParams }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const { session } = await requireAdmin(locale, undefined, { skipMfa: true, skipEmail2fa: true });
  const sp = await searchParams;
  const t = await getTranslations({ locale, namespace: "Admin.verify" });
  const err = first(sp.err);
  const ok = first(sp.ok);

  return (
    <div className="mx-auto grid max-w-md gap-5">
      <h1 className="text-fluid-xl font-semibold">{t("title")}</h1>
      <p className="text-text-2">{t("body", { email: maskEmail(session.email) })}</p>
      {ok ? (
        <p role="status" className="rounded-md border border-success bg-surface p-3 text-sm">
          {t("sent")}
        </p>
      ) : null}
      {err ? (
        <p role="alert" className="rounded-md border border-danger bg-surface p-3 text-sm">
          {t.has(`err.${err}`) ? t(`err.${err}`) : t("err.failed")}
        </p>
      ) : null}
      <form action={sendAdminCodeAction}>
        <input type="hidden" name="locale" value={locale} />
        <SubmitButton variant="secondary">{ok ? t("resend") : t("send")}</SubmitButton>
      </form>
      <form action={verifyAdminCodeAction} className="grid gap-3">
        <input type="hidden" name="locale" value={locale} />
        <div>
          <Label htmlFor="code">{t("code")}</Label>
          <input
            id="code"
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="\d{6}"
            maxLength={6}
            required
            className={input}
          />
        </div>
        <SubmitButton>{t("verify")}</SubmitButton>
      </form>
    </div>
  );
}
