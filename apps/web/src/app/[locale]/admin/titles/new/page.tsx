import { getTranslations, setRequestLocale } from "next-intl/server";
import { LOCALES } from "@shomer/i18n";
import { first, Flash, input, Label } from "@/components/admin/ui";
import { SubmitButton } from "@/components/forms";
import { createTitleAction } from "@/lib/admin/actions";
import { requireAdmin } from "@/lib/admin/ctx";

export const dynamic = "force-dynamic";
type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};
const TYPES = [
  "film",
  "series",
  "music_video",
  "kids_film",
  "kids_series",
  "documentary",
  "teaching",
  "short",
] as const;

export default async function NewTitle({ params, searchParams }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  await requireAdmin(locale, ["super_admin", "content_admin"]);
  const sp = await searchParams;
  const t = await getTranslations({ locale, namespace: "Admin" });
  return (
    <div className="grid max-w-xl gap-5">
      <h1 className="text-fluid-xl font-semibold">{t("titles.new")}</h1>
      <Flash locale={locale} err={first(sp.err)} />
      <form action={createTitleAction} className="grid gap-4">
        <input type="hidden" name="locale" value={locale} />
        <div>
          <Label htmlFor="type">{t("common.type")}</Label>
          <select id="type" name="type" className={input} defaultValue="film">
            {TYPES.map((x) => (
              <option key={x} value={x}>
                {t(`titles.typeLabels.${x}`)}
              </option>
            ))}
          </select>
        </div>
        <div>
          <Label htmlFor="originalTitle">{t("titles.originalTitle")}</Label>
          <input
            id="originalTitle"
            name="originalTitle"
            required
            maxLength={200}
            className={input}
          />
        </div>
        <div>
          <Label htmlFor="slug">{t("common.slug")}</Label>
          <input
            id="slug"
            name="slug"
            required
            pattern="[a-z0-9]+(-[a-z0-9]+)*"
            maxLength={120}
            className={input}
          />
        </div>
        <div>
          <Label htmlFor="originalLocale">{t("titles.originalLocale")}</Label>
          <select id="originalLocale" name="originalLocale" className={input} defaultValue="en">
            {LOCALES.map((l) => (
              <option key={l.code} value={l.code} lang={l.code}>
                {l.nativeName}
              </option>
            ))}
          </select>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <Label htmlFor="year">{t("common.year")}</Label>
            <input id="year" name="year" type="number" min={1900} max={2100} className={input} />
          </div>
          <div>
            <Label htmlFor="ageRating">{t("titles.ageRating")}</Label>
            <select id="ageRating" name="ageRating" className={input} defaultValue="all">
              {["all", "7", "10", "13", "16"].map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </div>
        </div>
        <label className="flex min-h-11 items-center gap-3">
          <input type="checkbox" name="free" className="size-5" />
          {t("titles.free")}
        </label>
        <div>
          <SubmitButton>{t("titles.createTitle")}</SubmitButton>
        </div>
      </form>
    </div>
  );
}
