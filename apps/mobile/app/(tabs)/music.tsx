import { CatalogRails } from "../../src/components/CatalogRails";
import { t } from "../../src/lib/i18n";

const RAILS = [{ key: "mv", title: t("music"), types: ["music_video" as const] }];

export default function Music() {
  return <CatalogRails rails={RAILS} />;
}
