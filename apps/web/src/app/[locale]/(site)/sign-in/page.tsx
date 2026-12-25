import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Field, FormCard, inputClass, Notice, SubmitButton } from "@/components/forms";
import { EmailCodeRequest, EmailCodeVerify } from "@/components/EmailCodeForms";
import { Turnstile } from "@/components/Turnstile";
import { Link } from "@/i18n/navigation";
import {
  googleSignInAction,
  phoneSendAction,
  phoneVerifyAction,
  signInAction,
} from "@/lib/actions/auth";
import { authProviders } from "@/lib/auth-providers";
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
  return pageMetadata({ locale, path: "/sign-in", title: t("signInTitle"), noindex: true });
}

export default async function SignInPage({ params, searchParams }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const sp = await searchParams;
  const t = await getTranslations({ locale });
  const errKey = authErrorKey(first(sp.error));
  const next = first(sp.next) ?? "";
  const providers = await authProviders();
  const smsTo = first(sp.sms);
  const codeEmail = first(sp.code);
  const mode = first(sp.mode);

  if (codeEmail && mode !== "password") {
    return (
      <FormCard title={t("Auth.codeTitle")}>
        {errKey ? <Notice tone="error">{t(errKey)}</Notice> : null}
        <EmailCodeVerify
          locale={locale}
          email={codeEmail}
          next={next}
          waited={Boolean(first(sp.wait))}
        />
      </FormCard>
    );
  }
  const passwordMode = mode === "password";

  return (
    <FormCard title={t("Auth.signInTitle")}>
      {errKey ? <Notice tone="error">{t(errKey)}</Notice> : null}
      {first(sp.magic) ? <Notice tone="success">{t("Auth.magicSent")}</Notice> : null}
      {passwordMode ? null : (
        <EmailCodeRequest locale={locale} next={next} intro={t("Auth.codeIntro")} />
      )}
      {passwordMode ? null : (
        <p className="border-t border-border pt-3 text-sm">
          <Link href="/sign-in?mode=password" className="text-primary underline underline-offset-4">
            {t("Auth.usePassword")}
          </Link>
        </p>
      )}
      {passwordMode ? (
        <>
          <form action={signInAction} className="grid gap-4">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="next" value={next} />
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
            <Field id="password" label={t("Auth.password")}>
              <input
                id="password"
                name="password"
                type="password"
                autoComplete="current-password"
                required
                className={inputClass}
              />
            </Field>
            <Turnstile />
            <SubmitButton>{t("Auth.signInSubmit")}</SubmitButton>
          </form>
        </>
      ) : null}
      {providers.google ? (
        <form action={googleSignInAction} className="border-t border-border pt-4">
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="next" value={next} />
          <SubmitButton variant="secondary">{t("Auth.google")}</SubmitButton>
        </form>
      ) : null}
      {providers.phone ? (
        smsTo ? (
          <form action={phoneVerifyAction} className="grid gap-3 border-t border-border pt-4">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="next" value={next} />
            <input type="hidden" name="phone" value={smsTo} />
            <Field id="sms-code" label={t("Auth.smsCode", { phone: smsTo })}>
              <input
                id="sms-code"
                name="token"
                inputMode="numeric"
                autoComplete="one-time-code"
                required
                className={inputClass}
              />
            </Field>
            <SubmitButton>{t("Auth.smsVerify")}</SubmitButton>
          </form>
        ) : (
          <form action={phoneSendAction} className="grid gap-3 border-t border-border pt-4">
            <input type="hidden" name="locale" value={locale} />
            <Field id="phone" label={t("Auth.phone")} hint={t("Auth.phoneHint")}>
              <input
                id="phone"
                name="phone"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                required
                aria-describedby="phone-hint"
                className={inputClass}
              />
            </Field>
            <Turnstile />
            <SubmitButton variant="secondary">{t("Auth.smsSend")}</SubmitButton>
          </form>
        )
      ) : null}
      <p className="flex flex-wrap justify-between gap-2 text-sm">
        <Link href="/forgot-password" className="text-primary underline underline-offset-4">
          {t("Auth.forgot")}
        </Link>
        <span>
          {t("Auth.noAccount")}{" "}
          <Link href="/sign-up" className="text-primary underline underline-offset-4">
            {t("Auth.signUpTitle")}
          </Link>
        </span>
      </p>
    </FormCard>
  );
}
