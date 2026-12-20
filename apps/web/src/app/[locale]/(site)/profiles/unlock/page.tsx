import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Field, FormCard, inputClass, Notice, SubmitButton } from "@/components/forms";
import { unlockAction } from "@/lib/actions/profiles";
import { first } from "@/lib/auth-errors";
import { pageMetadata } from "@/lib/seo";
import { listMyProfiles, requireSession } from "@/lib/session";

export const dynamic = "force-dynamic";
type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Profiles" });
  return pageMetadata({ locale, path: "/profiles/unlock", title: t("unlockTitle"), noindex: true });
}

export default async function UnlockPage({ params, searchParams }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  await requireSession(locale, `/${locale}/profiles`);
  const sp = await searchParams;
  const to = first(sp.to) ?? "";
  const target = (await listMyProfiles()).find((p) => p.id === to);
  if (!target) notFound();
  const t = await getTranslations({ locale, namespace: "Profiles" });
  const err = first(sp.error);

  return (
    <FormCard title={t("unlockTitle")}>
      {err === "wrong" ? (
        <Notice tone="error">{t("pinWrong", { count: Number(first(sp.left) ?? 0) })}</Notice>
      ) : null}
      {err === "locked" ? (
        <Notice tone="error">{t("pinLocked", { minutes: Number(first(sp.minutes) ?? 15) })}</Notice>
      ) : null}
      {err === "invalid" ? <Notice tone="error">{t("pinInvalid")}</Notice> : null}
      <form action={unlockAction} className="grid gap-4">
        <input type="hidden" name="locale" value={locale} />
        <input type="hidden" name="to" value={to} />
        <Field id="pin" label={t("unlockTitle")} hint={t("unlockBody")}>
          <input
            id="pin"
            name="pin"
            type="password"
            inputMode="numeric"
            autoComplete="off"
            pattern="\d{4,6}"
            minLength={4}
            maxLength={6}
            required
            aria-describedby="pin-hint"
            className={inputClass}
          />
        </Field>
        <SubmitButton>{t("unlockSubmit")}</SubmitButton>
      </form>
    </FormCard>
  );
}
