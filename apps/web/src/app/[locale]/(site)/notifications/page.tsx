import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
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
  const fmt = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" });
  const known = new Set(["welcome", "renewal3d", "renewal1d"]);
  const unread = (data ?? []).filter((n) => !n.read_at).length;

  return (
    <div className="mx-auto grid max-w-2xl gap-6">
      <h1 className="text-fluid-xl font-semibold">{t("title")}</h1>
      {unread > 0 ? (
        <form action={markAllReadAction}>
          <input type="hidden" name="locale" value={locale} />
          <SubmitButton variant="secondary">{t("markAllRead")}</SubmitButton>
        </form>
      ) : null}
      {!data || data.length === 0 ? (
        <p className="rounded-lg border border-border bg-surface p-6 text-text-2">{t("empty")}</p>
      ) : (
        <ul className="grid gap-2">
          {data.map((n) => {
            const key = (n.payload as { key?: string } | null)?.key ?? "";
            return (
              <li key={n.id} className="rounded-lg border border-border bg-surface p-4">
                <p>
                  {!n.read_at ? (
                    <span className="me-2 rounded-full bg-primary px-2 text-xs font-semibold text-bg">
                      {t("unread")}
                    </span>
                  ) : null}
                  {known.has(key) ? t(`messages.${key}`) : t("unknown")}
                </p>
                <p className="mt-1 text-sm text-text-2">{fmt.format(new Date(n.created_at))}</p>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
