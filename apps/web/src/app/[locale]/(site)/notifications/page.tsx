import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { SubmitButton } from "@/components/forms";
import { markAllReadAction } from "@/lib/actions/account";
import { pageMetadata } from "@/lib/seo";
import { requireSession } from "@/lib/session";
import { userClient } from "@/lib/supabase-server";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Notifications" });
  return pageMetadata({ locale, path: "/notifications", title: t("title"), noindex: true });
}

type Payload = { key?: string; slug?: string; name?: string };

export default async function NotificationsPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  await requireSession(locale, `/${locale}/notifications`);
  const t = await getTranslations({ locale, namespace: "Notifications" });
  const db = (await userClient())!;
  const { data } = await db
    .from("notifications")
    .select("id,payload,read_at,created_at")
    .order("created_at", { ascending: false })
    .limit(50);
  const time = new Intl.DateTimeFormat(locale, { timeStyle: "short" });
  const day = new Intl.DateTimeFormat(locale, { dateStyle: "medium" });
  const known = new Set(["welcome", "renewal3d", "renewal1d", "liveSoon", "newTitle"]);
  const rows = data ?? [];
  const unread = rows.filter((n) => !n.read_at).length;
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const today = rows.filter((n) => new Date(n.created_at) >= startOfToday);
  const earlier = rows.filter((n) => new Date(n.created_at) < startOfToday);

  const item = (n: (typeof rows)[number]) => {
    const p = (n.payload ?? {}) as Payload;
    const key = p.key ?? "";
    const text = known.has(key) ? t(`messages.${key}`, { title: p.name ?? "" }) : t("unknown");
    const href = p.slug ? `/title/${p.slug}` : key === "liveSoon" ? "/live" : null;
    const when = new Date(n.created_at);
    const body = (
      <>
        <span
          aria-hidden
          className={`mt-1.5 size-2.5 shrink-0 rounded-full ${n.read_at ? "bg-transparent" : "bg-primary"}`}
        />
        <span className="min-w-0 flex-1">
          <span className={`block ${n.read_at ? "text-text-2" : "font-medium"}`}>
            {!n.read_at ? <span className="sr-only">{t("unread")}: </span> : null}
            {text}
          </span>
          <span className="mt-0.5 block text-sm text-text-2">
            {when >= startOfToday ? time.format(when) : day.format(when)}
          </span>
        </span>
      </>
    );
    return (
      <li key={n.id} className="border-b border-border last:border-b-0">
        {href ? (
          <Link
            href={href}
            className="flex min-h-14 items-start gap-3 px-4 py-3 active:bg-surface-2"
          >
            {body}
          </Link>
        ) : (
          <div className="flex min-h-14 items-start gap-3 px-4 py-3">{body}</div>
        )}
      </li>
    );
  };

  const group = (label: string, list: typeof rows) =>
    list.length === 0 ? null : (
      <section aria-label={label} className="grid gap-2">
        <h2 className="px-1 text-sm font-semibold uppercase tracking-wide text-text-2">{label}</h2>
        <ul className="overflow-hidden rounded-2xl border border-border bg-surface">
          {list.map(item)}
        </ul>
      </section>
    );

  return (
    <div className="mx-auto grid max-w-2xl gap-6">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-fluid-xl font-semibold">{t("title")}</h1>
        {unread > 0 ? (
          <form action={markAllReadAction}>
            <input type="hidden" name="locale" value={locale} />
            <SubmitButton variant="secondary">{t("markAllRead")}</SubmitButton>
          </form>
        ) : null}
      </div>
      {rows.length === 0 ? (
        <p className="rounded-2xl border border-border bg-surface p-6 text-text-2">{t("empty")}</p>
      ) : (
        <>
          {group(t("today"), today)}
          {group(t("earlier"), earlier)}
        </>
      )}
    </div>
  );
}
