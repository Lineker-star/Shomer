import type { MetadataRoute } from "next";
import { LOCALE_CODES } from "@shomer/i18n";
import { LEGAL_SLUGS } from "@/lib/browse";
import { listCollectionAndArtistSlugs, listPublishedSlugs, showDemoContent } from "@/lib/catalog";
import { siteUrl } from "@/lib/seo";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = siteUrl();
  const alternates = (path: string) => ({
    languages: Object.fromEntries(LOCALE_CODES.map((l) => [l, `${base}/${l}${path}`])),
  });
  const entry = (path: string, lastModified?: string | null): MetadataRoute.Sitemap =>
    LOCALE_CODES.map((l) => ({
      url: `${base}/${l}${path}`,
      lastModified: lastModified ? new Date(lastModified) : undefined,
      alternates: alternates(path),
    }));

  const staticPaths = ["", "/explore", ...LEGAL_SLUGS.map((s) => `/${s}`)];
  // Demo titles are noindex, so they are kept out of the sitemap too.
  const titles = showDemoContent() ? [] : await listPublishedSlugs();
  const extra = showDemoContent()
    ? { collections: [], artists: [] }
    : await listCollectionAndArtistSlugs();
  return [
    ...staticPaths.flatMap((p) => entry(p)),
    ...titles.flatMap((t) => entry(`/title/${t.slug}`, t.updatedAt)),
    ...extra.collections.flatMap((slug) => entry(`/collection/${slug}`)),
    ...extra.artists.flatMap((slug) => entry(`/artist/${slug}`)),
  ];
}
