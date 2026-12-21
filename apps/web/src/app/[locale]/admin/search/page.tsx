import { getTranslations, setRequestLocale } from "next-intl/server";
import { input, Label } from "@/components/admin/ui";
import { Link } from "@/i18n/navigation";
import { requireAdmin } from "@/lib/admin/ctx";
import { adminClient } from "@/lib/supabase-server";

export const dynamic = "force-dynamic";
type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

/** One search box across titles, artists, collections, support tickets and (super admin only) accounts by email. */
export default async function AdminSearch({ params, searchParams }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const ctx = await requireAdmin(locale);
  const sp = await searchParams;
  const t = await getTranslations({ locale, namespace: "Admin.search" });
  const raw = Array.isArray(sp.q) ? sp.q[0] : sp.q;
  const q = (raw ?? "")
    .trim()
    .slice(0, 60)
    .replace(/[%,()*]/g, " ");
  const like = `%${q}%`;

  const [titles, artists, tickets] =
    q.length >= 2
      ? await Promise.all([
          ctx.db
            .from("titles")
            .select("id,slug,original_title,status,type")
            .is("deleted_at", null)
            .or(`original_title.ilike.${like},slug.ilike.${like}`)
            .limit(10),
          ctx.db.from("artists").select("id,slug,name").ilike("name", like).limit(10),
          ctx.has("super_admin", "support_agent")
            ? ctx.db
                .from("support_tickets")
                .select("id,subject,status")
                .ilike("subject", like)
                .limit(10)
            : Promise.resolve({ data: [] as { id: string; subject: string; status: string }[] }),
        ])
      : [{ data: [] }, { data: [] }, { data: [] }];

  let users: { id: string; email: string }[] = [];
  if (q.length >= 3 && ctx.has("super_admin")) {
    const svc = adminClient();
    for (let page = 1; svc && page <= 5; page++) {
      const { data } = await svc.auth.admin.listUsers({ page, perPage: 200 });
      users.push(
        ...data.users
          .filter((u) => u.email?.toLowerCase().includes(q.toLowerCase()))
          .map((u) => ({ id: u.id, email: u.email ?? "" })),
      );
      if (data.users.length < 200) break;
    }
    users = users.slice(0, 10);
  }
  const none =
    !titles.data?.length && !artists.data?.length && !tickets.data?.length && users.length === 0;

  return (
    <div className="grid max-w-3xl gap-5">
      <h1 className="text-fluid-xl font-semibold">{t("title")}</h1>
      <form method="get" role="search" className="flex flex-wrap items-end gap-3">
        <div className="min-w-56 flex-1">
          <Label htmlFor="q">{t("label")}</Label>
          <input id="q" name="q" defaultValue={q} minLength={2} maxLength={60} className={input} />
        </div>
        <button type="submit" className="btn-vivid min-h-11 rounded-md px-5 text-sm font-semibold">
          {t("go")}
        </button>
      </form>
      {q.length < 2 ? (
        <p className="text-text-2">{t("prompt")}</p>
      ) : none ? (
        <p className="text-text-2">{t("none")}</p>
      ) : null}
      {titles.data?.length ? (
        <section aria-labelledby="s-titles" className="grid gap-1">
          <h2 id="s-titles" className="font-semibold">
            {t("titles")}
          </h2>
          <ul className="divide-y divide-border rounded-lg border border-border bg-surface text-sm">
            {titles.data.map((r) => (
              <li key={r.id} className="flex flex-wrap justify-between gap-2 p-3">
                <Link className="font-medium text-primary underline" href={`/admin/titles/${r.id}`}>
                  {r.original_title}
                </Link>
                <span className="text-text-2">
                  {r.type} · {r.status} · {r.slug}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {artists.data?.length ? (
        <section aria-labelledby="s-artists" className="grid gap-1">
          <h2 id="s-artists" className="font-semibold">
            {t("artists")}
          </h2>
          <ul className="divide-y divide-border rounded-lg border border-border bg-surface text-sm">
            {artists.data.map((r) => (
              <li key={r.id} className="p-3">
                <Link className="text-primary underline" href={`/artist/${r.slug}`}>
                  {r.name}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {tickets.data?.length ? (
        <section aria-labelledby="s-tickets" className="grid gap-1">
          <h2 id="s-tickets" className="font-semibold">
            {t("tickets")}
          </h2>
          <ul className="divide-y divide-border rounded-lg border border-border bg-surface text-sm">
            {tickets.data.map((r) => (
              <li key={r.id} className="flex flex-wrap justify-between gap-2 p-3">
                <Link className="text-primary underline" href={`/admin/support?t=${r.id}`}>
                  {r.subject}
                </Link>
                <span className="text-text-2">{r.status}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {users.length ? (
        <section aria-labelledby="s-users" className="grid gap-1">
          <h2 id="s-users" className="font-semibold">
            {t("users")}
          </h2>
          <ul className="divide-y divide-border rounded-lg border border-border bg-surface text-sm">
            {users.map((u) => (
              <li key={u.id} className="p-3">
                <Link
                  className="text-primary underline"
                  href={`/admin/users?email=${encodeURIComponent(u.email)}`}
                >
                  {u.email}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
