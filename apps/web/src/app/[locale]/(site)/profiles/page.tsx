import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Avatar } from "@/components/Avatar";
import { ButtonLink } from "@/components/ButtonLink";
import { selectProfileAction } from "@/lib/actions/profiles";
import { pageMetadata } from "@/lib/seo";
import { getActiveProfile, listMyProfiles, requireSession } from "@/lib/session";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Profiles" });
  return pageMetadata({ locale, path: "/profiles", title: t("pickerTitle"), noindex: true });
}

export default async function ProfilesPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  await requireSession(locale, `/${locale}/profiles`);
  const t = await getTranslations({ locale, namespace: "Profiles" });
  const [profiles, active] = await Promise.all([listMyProfiles(), getActiveProfile()]);
  if (profiles.length === 0) redirect(`/${locale}/profiles/new`);

  return (
    <div className="grid gap-8">
      <h1 className="text-center text-fluid-xl font-semibold">{t("pickerTitle")}</h1>
      <ul className="mx-auto flex flex-wrap justify-center gap-6">
        {profiles.map((p) => (
          <li key={p.id}>
            <form action={selectProfileAction}>
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="profileId" value={p.id} />
              <button
                type="submit"
                aria-current={active?.id === p.id ? "true" : undefined}
                className="grid min-h-11 w-32 justify-items-center gap-2 rounded-lg p-3 hover:bg-surface-2"
              >
                <Avatar avatar={p.avatar} name={p.name} size={80} />
                <span className="font-medium">{p.name}</span>
                {p.isKids ? (
                  <span className="rounded-full bg-kids-bg px-2 text-xs">{t("kidsBadge")}</span>
                ) : null}
                {active?.id === p.id ? (
                  <span className="text-xs text-text-2">{t("active")}</span>
                ) : null}
              </button>
            </form>
          </li>
        ))}
      </ul>
      {!active?.isKids ? (
        <div className="flex flex-wrap justify-center gap-3">
          {profiles.length < 5 ? <ButtonLink href="/profiles/new">{t("add")}</ButtonLink> : null}
          <ButtonLink href="/profiles/manage" variant="secondary">
            {t("manage")}
          </ButtonLink>
        </div>
      ) : null}
    </div>
  );
}
