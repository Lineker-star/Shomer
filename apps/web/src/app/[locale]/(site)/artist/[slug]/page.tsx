import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { CatalogCard } from "@/components/CatalogCard";
import { SubmitButton } from "@/components/forms";
import { toggleFollowAction } from "@/lib/actions/social";
import { getArtist, isFollowingArtist } from "@/lib/catalog";
import { getActiveProfile } from "@/lib/session";
import { pageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ locale: string; slug: string }> };
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  if (!SLUG.test(slug)) return {};
  const res = await getArtist(locale, slug);
  if (!res.ok || !res.data) return { robots: { index: false } };
  return pageMetadata({
    locale,
    path: `/artist/${slug}`,
    title: res.data.name,
    description: res.data.bio ?? undefined,
    noindex: res.data.isDemo,
  });
}

export default async function ArtistPage({ params }: Props) {
  const { locale, slug } = await params;
  setRequestLocale(locale);
  if (!SLUG.test(slug)) notFound();
  const res = await getArtist(locale, slug);
  const common = await getTranslations({ locale, namespace: "Common" });
  const t = await getTranslations({ locale, namespace: "Artist" });
  if (!res.ok) {
    return (
      <div role="alert" className="rounded-lg border border-danger bg-surface p-6">
        <h1 className="font-semibold">{common("errorTitle")}</h1>
        <p className="mt-1 text-text-2">{common("errorBody")}</p>
      </div>
    );
  }
  if (!res.data) notFound();
  const a = res.data;
  const profile = await getActiveProfile();
  const following = profile ? await isFollowingArtist(profile.id, slug) : false;
  return (
    <div className="grid gap-6">
      <header className="grid justify-items-start gap-2">
        {a.photoSrc ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={a.photoSrc}
            alt=""
            className="size-32 rounded-full border border-border object-cover sm:size-40"
          />
        ) : null}
        <p className="text-sm text-accent">{t(`kind.${a.kind}`)}</p>
        <h1 className="text-fluid-xl font-semibold">{a.name}</h1>
        {a.bio ? <p className="max-w-prose text-text-2">{a.bio}</p> : null}
        {profile && !profile.isKids ? (
          <form action={toggleFollowAction}>
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="slug" value={slug} />
            <input type="hidden" name="intent" value={following ? "unfollow" : "follow"} />
            <SubmitButton variant="secondary">{t(following ? "unfollow" : "follow")}</SubmitButton>
          </form>
        ) : null}
      </header>
      <section aria-labelledby="works" className="grid gap-3">
        <h2 id="works" className="text-fluid-lg font-semibold">
          {t("works")}
        </h2>
        {a.cards.length === 0 ? (
          <p className="text-text-2">{common("emptyBody")}</p>
        ) : (
          <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {a.cards.map((card) => (
              <li key={card.slug}>
                <CatalogCard card={card} locale={locale} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
