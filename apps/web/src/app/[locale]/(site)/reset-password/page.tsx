import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Field, FormCard, inputClass, Notice, SubmitButton } from "@/components/forms";
import { Link } from "@/i18n/navigation";
import { resetPasswordAction } from "@/lib/actions/auth";
import { authErrorKey, first } from "@/lib/auth-errors";
import { pageMetadata } from "@/lib/seo";
import { getSession } from "@/lib/session";

export const dynamic = "force-dynamic";
type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Auth" });
  return pageMetadata({ locale, path: "/reset-password", title: t("resetTitle"), noindex: true });
}

export default async function ResetPasswordPage({ params, searchParams }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const sp = await searchParams;
  const t = await getTranslations({ locale });
  const session = await getSession();
  // Reaching this page needs the recovery session created by the emailed link.
  if (!session) {
    return (
      <FormCard title={t("Auth.resetTitle")}>
        <Notice tone="error">{t("Auth.errLink")}</Notice>
        <Link href="/forgot-password" className="text-primary underline underline-offset-4">
          {t("Auth.forgotSubmit")}
        </Link>
      </FormCard>
    );
  }
  const errKey = authErrorKey(first(sp.error));
  return (
    <FormCard title={t("Auth.resetTitle")}>
      {errKey ? <Notice tone="error">{t(errKey)}</Notice> : null}
      <form action={resetPasswordAction} className="grid gap-4">
        <input type="hidden" name="locale" value={locale} />
        <Field id="password" label={t("Auth.newPassword")} hint={t("Auth.passwordHint")}>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete="new-password"
            minLength={10}
            maxLength={128}
            required
            aria-describedby="password-hint"
            className={inputClass}
          />
        </Field>
        <SubmitButton>{t("Auth.resetSubmit")}</SubmitButton>
      </form>
    </FormCard>
  );
}
