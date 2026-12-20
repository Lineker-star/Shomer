import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Notice } from "@/components/forms";
import { ProfileForm } from "@/components/ProfileForm";
import { first } from "@/lib/auth-errors";
import { hasPin } from "@/lib/pin-server";
import { pageMetadata } from "@/lib/seo";
import { getActiveProfile, listMyProfiles, requireSession } from "@/lib/session";

export const dynamic = "force-dynamic";
type Props = {
  params: Promise<{ locale: string; id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, id } = await params;
  const t = await getTranslations({ locale, namespace: "Profiles" });
  return pageMetadata({ locale, path: `/profiles/${id}`, title: t("editTitle"), noindex: true });
}

const ERR: Record<string, string> = {
  guardian: "guardianRequired",
  pin: "pinWrong",
  pinInvalid: "pinInvalid",
  pinWeak: "pinWeak",
  generic: "errGeneric",
};

export default async function EditProfilePage({ params, searchParams }: Props) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  const session = await requireSession(locale, `/${locale}/profiles/${id}`);
  const active = await getActiveProfile();
  if (active?.isKids) redirect(`/${locale}/profiles/unlock?to=${active.id}`);
  const profile = (await listMyProfiles()).find((p) => p.id === id);
  if (!profile) notFound();
  const sp = await searchParams;
  const t = await getTranslations({ locale, namespace: "Profiles" });
  const err = first(sp.error);
  const key = err ? (ERR[err] ?? "errGeneric") : null;

  return (
    <div className="mx-auto grid max-w-xl gap-5">
      <h1 className="text-fluid-xl font-semibold">{t("editTitle")}</h1>
      {key ? <Notice tone="error">{key === "pinWrong" ? t("pinInvalid") : t(key)}</Notice> : null}
      <ProfileForm
        locale={locale}
        profile={profile}
        needsNewPin={!(await hasPin(session.userId))}
        isEdit
      />
    </div>
  );
}
