import { getTranslations, setRequestLocale } from "next-intl/server";
import { MAX_IMPORT_ROWS } from "@shomer/core";
import { ImportForm } from "@/components/admin/ImportForm";
import { requireAdmin } from "@/lib/admin/ctx";

export const dynamic = "force-dynamic";

const TEMPLATE =
  "slug,type,title,locale,year,age_rating,free,tagline,synopsis\n" +
  'grace-in-the-valley,film,Grace in the Valley,en,2024,all,no,A story of hope,"A short synopsis, with a comma."\n';

export default async function ImportPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  await requireAdmin(locale, ["super_admin", "content_admin"]);
  const t = await getTranslations({ locale, namespace: "Admin.import" });
  const keys = (ns: string, ks: string[]) =>
    Object.fromEntries(ks.map((k) => [k, t(`${ns}.${k}`)]));
  return (
    <div className="grid max-w-4xl gap-5">
      <h1 className="text-fluid-xl font-semibold">{t("title")}</h1>
      <p className="text-text-2">{t("intro", { max: MAX_IMPORT_ROWS })}</p>
      <p className="text-sm text-text-2">{t("columns")}</p>
      <p>
        <a
          className="font-medium text-primary underline"
          download="shomer-titles-template.csv"
          href={`data:text/csv;charset=utf-8,${encodeURIComponent(TEMPLATE)}`}
        >
          {t("template")}
        </a>
      </p>
      <ImportForm
        locale={locale}
        labels={{
          drop: t("drop"),
          chosen: t.raw("chosen") as string,
          validate: t("validate"),
          import: t("import"),
          working: t("working"),
          line: t("line"),
          slug: t("slug"),
          result: t("result"),
          okRow: t("okRow"),
          summaryValidate: t.raw("summaryValidate") as string,
          summaryImport: t.raw("summaryImport") as string,
          unknownColumns: t("unknownColumns"),
          warnings: t("warnings"),
          fileErrors: keys("fileErrors", [
            "EMPTY",
            "NO_ROWS",
            "TOO_MANY_ROWS",
            "MISSING_COLUMN",
            "NO_FILE",
            "FILE_TOO_LARGE",
          ]),
          rowErrors: keys("rowErrors", [
            "SLUG",
            "SLUG_EXISTS",
            "SLUG_DUPLICATE",
            "TYPE",
            "TITLE",
            "LOCALE",
            "YEAR",
            "AGE_RATING",
            "FREE",
            "TAGLINE",
            "SYNOPSIS",
            "INSERT_FAILED",
            "KIDS_AGE_CAPPED",
          ]),
        }}
      />
    </div>
  );
}
