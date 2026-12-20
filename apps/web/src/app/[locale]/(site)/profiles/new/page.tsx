import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Notice } from "@/components/forms";
import { ProfileForm } from "@/components/ProfileForm";
import { first } from "@/lib/auth-errors";
import { hasPin } from "@/lib/pin-server";
import { pageMetadata } from "@/lib/seo";
import { getActiveProfile, listMyProfiles, requireSession } from "@/lib/session";

export const dynamic = "force-dynamic";
type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Profiles" });
  return pageMetadata({ locale, path: "/profiles/new", title: t("createTitle"), noindex: true });
}

const profileErrorKeys: Record<string, string> = {
  guardian: "guardianRequired",
  pin: "pinWrong",
  pinInvalid: "pinInvalid",
  pinWeak: "pinWeak",
  limit: "limitReached",
  generic: "errGeneric",
};

export default async function NewProfilePage({ params, searchParams }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const session = await requireSession(locale, `/${locale}/profiles/new`);
  const active = await getActiveProfile();
  if (active?.isKids) redirect(`/${locale}/profiles/unlock?to=${active.id}`);
  const sp = await searchParams;
  const t = await getTranslations({ locale, namespace: "Profiles" });
  const err = first(sp.error);
  const count = (await listMyProfiles()).length;
  const key = err ? (profileErrorKeys[err] ?? "errGeneric") : null;

  return (
    <div className="mx-auto grid max-w-xl gap-5">
      <h1 className="text-fluid-xl font-semibold">{t("createTitle")}</h1>
      {key ? <Notice tone="error">{key === "pinWrong" ? t("pinInvalid") : t(key)}</Notice> : null}
      {count >= 5 ? (
        <Notice tone="info">{t("limitReached")}</Notice>
      ) : (
        <ProfileForm locale={locale} needsNewPin={!(await hasPin(session.userId))} isEdit={false} />
      )}
    </div>
  );
}
