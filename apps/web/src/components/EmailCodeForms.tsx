import { getTranslations } from "next-intl/server";
import { Field, inputClass, Notice, SubmitButton } from "@/components/forms";
import { Turnstile } from "@/components/Turnstile";
import { Link } from "@/i18n/navigation";
import { emailCodeSendAction, emailCodeVerifyAction } from "@/lib/actions/email-login";

/** Step 1: just an email address. Works for new and returning visitors. */
export async function EmailCodeRequest({
  locale,
  next,
  intro,
}: {
  locale: string;
  next: string;
  intro: string;
}) {
  const t = await getTranslations({ locale, namespace: "Auth" });
  return (
    <form action={emailCodeSendAction} className="grid gap-3">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="next" value={next} />
      <p className="text-text-2">{intro}</p>
      <Field id="code-email" label={t("emailShort")}>
        <input
          id="code-email"
          name="email"
          type="email"
          autoComplete="email"
          inputMode="email"
          required
          autoFocus
          className={inputClass}
        />
      </Field>
      <Turnstile />
      <SubmitButton>{t("codeSend")}</SubmitButton>
    </form>
  );
}

/** Step 2: the 6-digit code from the email. */
export async function EmailCodeVerify({
  locale,
  email,
  next,
  waited,
}: {
  locale: string;
  email: string;
  next: string;
  waited: boolean;
}) {
  const t = await getTranslations({ locale, namespace: "Auth" });
  return (
    <div className="grid gap-4">
      <Notice tone="success">{waited ? t("codeWait") : t("codeSentTo", { email })}</Notice>
      <form action={emailCodeVerifyAction} className="grid gap-3">
        <input type="hidden" name="locale" value={locale} />
        <input type="hidden" name="email" value={email} />
        <input type="hidden" name="next" value={next} />
        <Field id="code-digits" label={t("codeLabel")}>
          <input
            id="code-digits"
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9 ]{6,7}"
            maxLength={7}
            required
            autoFocus
            className={`${inputClass} text-center text-2xl tracking-[0.5em]`}
          />
        </Field>
        <SubmitButton>{t("codeVerify")}</SubmitButton>
      </form>
      <form
        action={emailCodeSendAction}
        className="flex flex-wrap items-center justify-between gap-2 text-sm"
      >
        <input type="hidden" name="locale" value={locale} />
        <input type="hidden" name="email" value={email} />
        <input type="hidden" name="next" value={next} />
        <SubmitButton variant="secondary">{t("codeResend")}</SubmitButton>
        <Link href="/sign-in" className="text-primary underline underline-offset-4">
          {t("codeDifferent")}
        </Link>
      </form>
    </div>
  );
}
