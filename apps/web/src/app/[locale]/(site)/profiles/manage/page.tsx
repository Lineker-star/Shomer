import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Avatar } from "@/components/Avatar";
import { ButtonLink } from "@/components/ButtonLink";
import { Notice, SubmitButton } from "@/components/forms";
import { deleteProfileAction } from "@/lib/actions/profiles";
import { first } from "@/lib/auth-errors";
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
  return pageMetadata({ locale, path: "/profiles/manage", title: t("manage"), noindex: true });
}

export default async function ManageProfilesPage({ params, searchParams }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  await requireSession(locale, `/${locale}/profiles/manage`);
  const active = await getActiveProfile();
  if (active?.isKids) redirect(`/${locale}/profiles/unlock?to=${active.id}`);
  const sp = await searchParams;
  const t = await getTranslations({ locale, namespace: "Profiles" });
  const profiles = await listMyProfiles();

  return (
    <div className="mx-auto grid max-w-2xl gap-6">
      <h1 className="text-fluid-xl font-semibold">{t("manage")}</h1>
      {first(sp.saved) ? <Notice tone="success">{t("saved")}</Notice> : null}
      {first(sp.error) === "last" ? <Notice tone="error">{t("lastProfile")}</Notice> : null}
      <ul className="grid gap-3">
        {profiles.map((p) => (
          <li
            key={p.id}
            className="flex flex-wrap items-center gap-4 rounded-lg border border-border bg-surface p-3"
          >
            <Avatar avatar={p.avatar} name={p.name} />
            <div className="min-w-0 flex-1">
              <p className="font-medium">{p.name}</p>
              {p.isKids ? <p className="text-sm text-text-2">{t("kidsBadge")}</p> : null}
            </div>
            <ButtonLink href={`/profiles/${p.id}`} variant="secondary">
              {t("edit")}
            </ButtonLink>
            {profiles.length > 1 ? (
              <form action={deleteProfileAction}>
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="id" value={p.id} />
                <SubmitButton variant="secondary">{t("delete")}</SubmitButton>
              </form>
            ) : null}
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-3">
        {profiles.length < 5 ? (
          <ButtonLink href="/profiles/new">{t("add")}</ButtonLink>
        ) : (
          <p>{t("limitReached")}</p>
        )}
        <ButtonLink href="/profiles" variant="secondary">
          {t("done")}
        </ButtonLink>
      </div>
    </div>
  );
}
