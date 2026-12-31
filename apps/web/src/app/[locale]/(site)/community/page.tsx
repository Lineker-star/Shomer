import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Avatar } from "@/components/Avatar";
import { CatalogRail } from "@/components/CatalogRail";
import { Notice, SubmitButton } from "@/components/forms";
import { SafetyMenu, SafetyNotice } from "@/components/SafetyMenu";
import { Link } from "@/i18n/navigation";
import { deleteWallAction, likeWallAction, postWallAction } from "@/lib/actions/community";
import { getMyRoles } from "@/lib/admin/ctx";
import { exploreTitles, getPopularInCountry, getPopularThisWeek } from "@/lib/catalog";
import { pageMetadata } from "@/lib/seo";
import { getActiveProfile, getSession } from "@/lib/session";
import { publicClient } from "@/lib/supabase";
import { userClient } from "@/lib/supabase-server";

export const dynamic = "force-dynamic";
const KINDS = ["testimony", "prayer", "recommendation", "question"] as const;
const ICON: Record<(typeof KINDS)[number], string> = {
  testimony: "✨",
  prayer: "🙏",
  recommendation: "🎬",
  question: "❓",
};
type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Wall" });
  return pageMetadata({ locale, path: "/community", title: t("title"), noindex: false });
}

export default async function CommunityPage({ params, searchParams }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const profile = await getActiveProfile();
  if (profile?.isKids) redirect(`/${locale}/explore?type=kids`);
  const sp = await searchParams;
  const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const kindParam = first(sp.kind);
  const kind = (KINDS as readonly string[]).includes(kindParam ?? "") ? kindParam! : null;
  const status = first(sp.c);
  const t = await getTranslations({ locale, namespace: "Wall" });
  const session = await getSession();
  const isStaff = session
    ? (await getMyRoles()).some((r) => r === "super_admin" || r === "content_admin")
    : false;

  // Local: what viewers in the visitor's own country open most (falls back to what is popular everywhere).
  const country = (await headers()).get("x-vercel-ip-country");
  const local = await getPopularInCountry(locale, country);
  const popular = local.length >= 3 ? local : await getPopularThisWeek(locale);
  const popularTitle =
    local.length >= 3 && country
      ? t("popularIn", {
          country:
            new Intl.DisplayNames([locale], { type: "region" }).of(country.toUpperCase()) ??
            country,
        })
      : undefined;

  const db = session ? await userClient() : publicClient();
  const [{ data: posts, error }, { data: recent }, titles] = await Promise.all([
    db?.rpc("community_feed", {
      p_kind: kind ?? undefined,
      p_profile: profile?.id ?? undefined,
      p_limit: 30,
    }) ?? Promise.resolve({ data: null, error: { message: "unconfigured" } }),
    db?.rpc("community_recent_comments", { p_limit: 6 }) ?? Promise.resolve({ data: null }),
    session ? exploreTitles(locale, { sort: "newest", limit: 60 }) : Promise.resolve(null),
  ]);
  const fmt = new Intl.DateTimeFormat(locale, { dateStyle: "medium" });
  const note =
    status === "invalid"
      ? t("errInvalid")
      : status === "links"
        ? t("errLinks")
        : status === "rate"
          ? t("errRate")
          : null;
  const likeLabel = (k: string) => t(`like${k[0]!.toUpperCase()}${k.slice(1)}` as "likePrayer");

  return (
    <div className="mx-auto grid max-w-3xl gap-8">
      <header className="grid gap-1">
        <h1 className="text-fluid-xl font-semibold">{t("title")}</h1>
        <p className="text-text-2">{t("intro")}</p>
      </header>

      <CatalogRail
        title={popularTitle ?? (await getTranslations({ locale, namespace: "Rails" }))("popular")}
        cards={popular.slice(0, 12)}
        locale={locale}
      />

      <SafetyNotice locale={locale} {...(status ? { status } : {})} />
      {note ? <Notice tone="error">{note}</Notice> : null}
      {status === "ok" ? <Notice tone="success">{t("posted")}</Notice> : null}

      <section
        aria-labelledby="compose-h"
        className="grid gap-3 rounded-2xl border border-border bg-surface p-4"
      >
        <h2 id="compose-h" className="text-fluid-lg font-semibold">
          {t("compose")}
        </h2>
        {!session ? (
          <p className="text-text-2">
            <Link
              href={`/sign-in?next=${encodeURIComponent(`/${locale}/community`)}`}
              className="text-primary underline underline-offset-4"
            >
              {t("signIn")}
            </Link>
          </p>
        ) : (
          <form action={postWallAction} className="grid gap-3">
            <input type="hidden" name="locale" value={locale} />
            <div className="grid gap-1">
              <label htmlFor="wall-kind" className="text-sm text-text-2">
                {t("kindLabel")}
              </label>
              <select
                id="wall-kind"
                name="kind"
                defaultValue={kind ?? "testimony"}
                className="min-h-11 rounded-md border border-border bg-bg px-3"
              >
                {KINDS.map((k) => (
                  <option key={k} value={k}>
                    {ICON[k]} {t(k)}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid gap-1">
              <label htmlFor="wall-body" className="text-sm text-text-2">
                {t("bodyLabel")}
              </label>
              <textarea
                id="wall-body"
                name="body"
                required
                maxLength={600}
                rows={3}
                className="rounded-md border border-border bg-bg p-3"
              />
              <p className="text-xs text-text-2">{t("bodyHint")}</p>
            </div>
            {titles?.ok && titles.data.items.length > 0 ? (
              <div className="grid gap-1">
                <label htmlFor="wall-title" className="text-sm text-text-2">
                  {t("titleLabel")}
                </label>
                <select
                  id="wall-title"
                  name="title"
                  defaultValue=""
                  className="min-h-11 rounded-md border border-border bg-bg px-3"
                >
                  <option value="">{t("noTitle")}</option>
                  {titles.data.items.map((c) => (
                    <option key={c.slug} value={c.slug}>
                      {c.title}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}
            <div>
              <SubmitButton>{t("post")}</SubmitButton>
            </div>
          </form>
        )}
      </section>

      <nav aria-label={t("label")} className="-mx-4 flex gap-2 overflow-x-auto px-4">
        {[null, ...KINDS].map((k) => (
          <Link
            key={k ?? "all"}
            href={k ? `/community?kind=${k}` : "/community"}
            aria-current={kind === k ? "page" : undefined}
            className={`inline-flex min-h-11 shrink-0 items-center rounded-full px-4 text-sm font-medium ${
              kind === k ? "bg-primary text-bg" : "bg-surface-2 text-text-2"
            }`}
          >
            {k ? `${ICON[k]} ${t(k)}` : t("all")}
          </Link>
        ))}
      </nav>

      <section aria-label={t("title")} className="grid gap-3">
        {error ? (
          <p role="alert" className="rounded-2xl border border-border bg-surface p-6 text-text-2">
            {t("error")}
          </p>
        ) : !posts || posts.length === 0 ? (
          <p className="rounded-2xl border border-border bg-surface p-6 text-text-2">
            {t("empty")}
          </p>
        ) : (
          <ul className="grid gap-3">
            {posts.map((p) => (
              <li key={p.id} className="grid gap-2 rounded-2xl border border-border bg-surface p-4">
                <div className="flex items-center gap-3">
                  <Avatar avatar={p.avatar} name={p.name} size={36} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{p.name}</p>
                    <p className="text-xs text-text-2">
                      {ICON[p.kind as (typeof KINDS)[number]] ?? ""} {t(p.kind as "prayer")} ·{" "}
                      {fmt.format(new Date(p.created_at))}
                    </p>
                  </div>
                </div>
                <p className="whitespace-pre-line break-words">{p.body}</p>
                {p.title_slug ? (
                  <Link
                    href={`/title/${p.title_slug}`}
                    className="inline-flex min-h-11 items-center text-sm text-primary underline underline-offset-4"
                  >
                    🎬 {t("about")}: {p.title_name}
                  </Link>
                ) : null}
                <div className="flex flex-wrap items-center gap-2">
                  {session && profile ? (
                    <form action={likeWallAction}>
                      <input type="hidden" name="locale" value={locale} />
                      <input type="hidden" name="id" value={p.id} />
                      <input type="hidden" name="intent" value={p.liked ? "unlike" : "like"} />
                      <button
                        type="submit"
                        aria-pressed={p.liked}
                        className={`inline-flex min-h-11 items-center gap-2 rounded-full border px-4 text-sm ${
                          p.liked ? "border-primary bg-primary/15" : "border-border"
                        }`}
                      >
                        <span aria-hidden className={p.liked ? "pop" : undefined}>
                          🙌
                        </span>
                        {likeLabel(p.kind)} · {p.likes}
                      </button>
                    </form>
                  ) : (
                    <span className="text-sm text-text-2">
                      🙌 {likeLabel(p.kind)} · {p.likes}
                    </span>
                  )}
                  {p.mine || isStaff ? (
                    <form action={deleteWallAction} className="ms-auto">
                      <input type="hidden" name="locale" value={locale} />
                      <input type="hidden" name="id" value={p.id} />
                      <button type="submit" className="min-h-11 px-3 text-sm text-danger">
                        {t("remove")}
                      </button>
                    </form>
                  ) : null}
                  {session && profile && !p.mine ? (
                    <SafetyMenu locale={locale} kind="post" id={p.id} />
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {recent && recent.length > 0 ? (
        <section aria-labelledby="latest-h" className="grid gap-3">
          <h2 id="latest-h" className="text-fluid-lg font-semibold">
            {t("latest")}
          </h2>
          <ul className="grid gap-2">
            {recent.map((c) => (
              <li key={c.id} className="rounded-2xl border border-border bg-surface p-4">
                <p className="text-sm text-text-2">
                  {c.name} {t("on")}{" "}
                  <Link
                    href={`/title/${c.title_slug}`}
                    className="text-primary underline underline-offset-4"
                  >
                    {c.title_name}
                  </Link>
                </p>
                <p className="mt-1 line-clamp-3 break-words">{c.body}</p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
