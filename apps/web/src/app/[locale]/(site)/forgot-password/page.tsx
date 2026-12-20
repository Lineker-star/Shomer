import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Field, FormCard, inputClass, Notice, SubmitButton } from "@/components/forms";
import { Turnstile } from "@/components/Turnstile";
import { forgotPasswordAction } from "@/lib/actions/auth";
import { authErrorKey, first } from "@/lib/auth-errors";
import { pageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";
type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Auth" });
  return pageMetadata({ locale, path: "/forgot-password", title: t("forgotTitle"), noindex: true });
}

export default async function ForgotPasswordPage({ params, searchParams }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const sp = await searchParams;
  const t = await getTranslations({ locale });
  const errKey = authErrorKey(first(sp.error));
  return (
    <FormCard title={t("Auth.forgotTitle")}>
      {first(sp.sent) ? <Notice tone="success">{t("Auth.forgotSent")}</Notice> : null}
      {errKey ? <Notice tone="error">{t(errKey)}</Notice> : null}
      <form action={forgotPasswordAction} className="grid gap-4">
        <input type="hidden" name="locale" value={locale} />
        <Field id="email" label={t("Auth.email")}>
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            required
            className={inputClass}
          />
        </Field>
        <Turnstile />
        <SubmitButton>{t("Auth.forgotSubmit")}</SubmitButton>
      </form>
    </FormCard>
  );
}
