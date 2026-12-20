import { CatalogRails } from "../../src/components/CatalogRails";
import { t } from "../../src/lib/i18n";

const RAILS = [
  { key: "ks", title: t("railSeries"), types: ["kids_series" as const] },
  { key: "kf", title: t("railFilms"), types: ["kids_film" as const] },
];

export default function Kids() {
  return <CatalogRails rails={RAILS} />;
}
