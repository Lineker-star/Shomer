import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Notice } from "@/components/forms";
import { ProfileForm } from "@/components/ProfileForm";
import { first } from "@/lib/auth-errors";
import { hasPin } from "@/lib/pin-server";
import { userClient } from "@/lib/supabase-server";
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

  let recent: { id: number; at: string; secs: number; title: string }[] = [];
  if (profile.isKids) {
    const db = await userClient();
    const { data } = await (db as NonNullable<typeof db>)
      .from("watch_history")
      .select("id,watched_at,seconds_watched,titles(original_title)")
      .eq("profile_id", id)
      .order("watched_at", { ascending: false })
      .limit(20);
    recent = (data ?? []).map((r) => ({
      id: r.id,
      at: r.watched_at,
      secs: r.seconds_watched,
      title: r.titles?.original_title ?? "",
    }));
  }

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
      {profile.isKids ? (
        <section aria-labelledby="kids-activity" className="grid gap-2">
          <h2 id="kids-activity" className="text-lg font-semibold">
            {t("recentActivity")}
          </h2>
          {recent.length === 0 ? (
            <p className="text-sm text-text-muted">{t("recentEmpty")}</p>
          ) : (
            <ul className="divide-y divide-border rounded-md border border-border bg-surface text-sm">
              {recent.map((r) => (
                <li key={r.id} className="flex justify-between gap-3 p-3">
                  <span>{r.title}</span>
                  <span className="text-text-muted">
                    {new Date(r.at).toLocaleDateString(locale)} ·{" "}
                    {t("minutesShort", { n: Math.max(1, Math.round(r.secs / 60)) })}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}
    </div>
  );
}
