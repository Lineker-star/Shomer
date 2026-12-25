import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Field, FormCard, inputClass, Notice, SubmitButton } from "@/components/forms";
import { EmailCodeRequest } from "@/components/EmailCodeForms";
import { Turnstile } from "@/components/Turnstile";
import { Link } from "@/i18n/navigation";
import { signUpAction } from "@/lib/actions/auth";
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
  return pageMetadata({ locale, path: "/sign-up", title: t("signUpTitle"), noindex: true });
}

export default async function SignUpPage({ params, searchParams }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const sp = await searchParams;
  const t = await getTranslations({ locale });

  if (first(sp.sent)) {
    return (
      <FormCard title={t("Auth.checkEmailTitle")}>
        <Notice tone="success">{t("Auth.checkEmailBody")}</Notice>
      </FormCard>
    );
  }
  const errKey = authErrorKey(first(sp.error));
  if (first(sp.mode) !== "password") {
    return (
      <FormCard title={t("Auth.signUpTitle")}>
        {errKey ? <Notice tone="error">{t(errKey)}</Notice> : null}
        <EmailCodeRequest locale={locale} next="" intro={t("Auth.signUpIntro")} />
        <p className="text-sm text-text-2">{t("Auth.legalNote")}</p>
        <p className="flex flex-wrap justify-between gap-2 text-sm">
          <span>
            {t("Auth.haveAccount")}{" "}
            <Link href="/sign-in" className="text-primary underline underline-offset-4">
              {t("Auth.signInTitle")}
            </Link>
          </span>
        </p>
      </FormCard>
    );
  }
  return (
    <FormCard title={t("Auth.signUpTitle")}>
      {errKey ? <Notice tone="error">{t(errKey)}</Notice> : null}
      <form action={signUpAction} className="grid gap-4">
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
        <Field id="password" label={t("Auth.password")} hint={t("Auth.passwordHint")}>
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
        <Turnstile />
        <SubmitButton>{t("Auth.signUpSubmit")}</SubmitButton>
      </form>
      <p className="text-sm text-text-2">{t("Auth.legalNote")}</p>
      <p className="text-sm">
        {t("Auth.haveAccount")}{" "}
        <Link href="/sign-in" className="text-primary underline underline-offset-4">
          {t("Auth.signInTitle")}
        </Link>
      </p>
    </FormCard>
  );
}
