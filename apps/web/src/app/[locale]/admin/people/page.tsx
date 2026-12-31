import { getTranslations, setRequestLocale } from "next-intl/server";
import { first, Flash, input, Label, Panel } from "@/components/admin/ui";
import { SubmitButton } from "@/components/forms";
import { Link } from "@/i18n/navigation";
import { createArtistAction, savePersonAction } from "@/lib/admin/catalogue-actions";
import { requireAdmin } from "@/lib/admin/ctx";

export const dynamic = "force-dynamic";
type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};
const LIMIT = 100;

export default async function People({ params, searchParams }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const { db } = await requireAdmin(locale, ["super_admin", "content_admin"]);
  const sp = await searchParams;
  const t = await getTranslations({ locale, namespace: "Admin" });
  const kinds = await getTranslations({ locale, namespace: "Artist.kind" });
  const q = (first(sp.q) ?? "")
    .trim()
    .slice(0, 60)
    .replace(/[%_\\]/g, " ");
  let artistsQ = db
    .from("artists")
    .select("id,name,kind,is_demo,title_credits(id)")
    .order("name")
    .limit(LIMIT);
  let peopleQ = db
    .from("people")
    .select("id,name,verified,title_credits(id)")
    .order("name")
    .limit(LIMIT);
  if (q) {
    artistsQ = artistsQ.ilike("name", `%${q}%`);
    peopleQ = peopleQ.ilike("name", `%${q}%`);
  }
  const [artists, people, countries] = await Promise.all([
    artistsQ,
    peopleQ,
    db.from("countries").select("code,name").order("name"),
  ]);
  return (
    <div className="grid max-w-4xl gap-6">
      <div>
        <h1 className="text-fluid-xl font-semibold">{t("people.title")}</h1>
        <p className="text-sm text-text-2">{t("people.intro")}</p>
      </div>
      <Flash locale={locale} ok={first(sp.ok)} err={first(sp.err)} />
      <form method="get" role="search" className="flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-1">
          <Label htmlFor="q">{t("people.search")}</Label>
          <input id="q" name="q" type="search" defaultValue={q} className={input} />
        </div>
        <SubmitButton variant="secondary">{t("common.filter")}</SubmitButton>
      </form>

      <Panel id="artists" title={t("people.artists")}>
        <p className="text-sm text-text-2">{t("people.artistsHelp")}</p>
        {artists.error ? (
          <p role="alert">{t("errors.generic")}</p>
        ) : artists.data.length === 0 ? (
          <p className="text-text-2">{t("common.none")}</p>
        ) : (
          <ul className="divide-y divide-border">
            {artists.data.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center gap-x-3 text-sm">
                <Link
                  href={`/admin/people/${a.id}`}
                  className="inline-flex min-h-11 items-center font-medium text-primary underline underline-offset-4"
                >
                  {a.name}
                </Link>
                <span className="text-text-2">
                  {kinds(a.kind)} · {t("people.credits", { count: a.title_credits.length })}
                </span>
              </li>
            ))}
          </ul>
        )}
        <details className="rounded-md border border-border p-3">
          <summary className="fold inline-flex min-h-11 cursor-pointer items-center font-medium">
            {t("people.newArtist")}
          </summary>
          <form action={createArtistAction} className="mt-2 grid gap-3 sm:grid-cols-3">
            <input type="hidden" name="locale" value={locale} />
            <div>
              <Label htmlFor="a-name">{t("common.name")}</Label>
              <input id="a-name" name="name" required maxLength={160} className={input} />
            </div>
            <div>
              <Label htmlFor="a-kind">{t("common.type")}</Label>
              <select id="a-kind" name="kind" className={input}>
                {(["artist", "choir", "band", "ministry"] as const).map((k) => (
                  <option key={k} value={k}>
                    {kinds(k)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <Label htmlFor="a-country">{t("people.country")}</Label>
              <select id="a-country" name="country" className={input}>
                <option value="">—</option>
                {countries.data?.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-3">
              <SubmitButton>{t("common.create")}</SubmitButton>
            </div>
          </form>
        </details>
      </Panel>

      <Panel id="people" title={t("people.people")}>
        <p className="text-sm text-text-2">{t("people.peopleHelp")}</p>
        {people.error ? (
          <p role="alert">{t("errors.generic")}</p>
        ) : people.data.length === 0 ? (
          <p className="text-text-2">{t("common.none")}</p>
        ) : (
          <ul className="divide-y divide-border">
            {people.data.map((p) => (
              <li key={p.id} className="py-2">
                <form action={savePersonAction} className="flex flex-wrap items-center gap-3">
                  <input type="hidden" name="locale" value={locale} />
                  <input type="hidden" name="personId" value={p.id} />
                  <input
                    name="name"
                    required
                    maxLength={160}
                    defaultValue={p.name}
                    aria-label={t("common.name")}
                    className={`${input} min-w-40 flex-1`}
                  />
                  <label className="flex min-h-11 items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      name="verified"
                      defaultChecked={p.verified}
                      className="size-5"
                    />
                    {t("people.verified")}
                  </label>
                  <span className="text-sm text-text-2">
                    {t("people.credits", { count: p.title_credits.length })}
                  </span>
                  <SubmitButton variant="secondary" name="intent" value="save">
                    {t("common.save")}
                  </SubmitButton>
                  {p.title_credits.length === 0 ? (
                    <SubmitButton variant="secondary" name="intent" value="delete">
                      {t("common.delete")}
                    </SubmitButton>
                  ) : null}
                </form>
              </li>
            ))}
          </ul>
        )}
        <form
          action={savePersonAction}
          className="flex flex-wrap items-end gap-3 rounded-md border border-border p-3"
        >
          <input type="hidden" name="locale" value={locale} />
          <div className="min-w-40 flex-1">
            <Label htmlFor="p-name">{t("people.newPerson")}</Label>
            <input id="p-name" name="name" required maxLength={160} className={input} />
          </div>
          <label className="flex min-h-11 items-center gap-2 text-sm">
            <input type="checkbox" name="verified" className="size-5" />
            {t("people.verified")}
          </label>
          <SubmitButton>{t("common.add")}</SubmitButton>
        </form>
      </Panel>
    </div>
  );
}
