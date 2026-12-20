import { View } from "react-native";
import { CatalogRails } from "../../src/components/CatalogRails";
import { ContinueRail } from "../../src/components/ContinueRail";
import { s } from "../../src/components/ui";
import { t } from "../../src/lib/i18n";

const RAILS = [
  { key: "new", title: t("railNew") },
  {
    key: "films",
    title: t("railFilms"),
    types: ["film", "documentary", "short", "teaching"] as const,
  },
  { key: "series", title: t("railSeries"), types: ["series"] as const },
  { key: "kids", title: t("kids"), types: ["kids_film", "kids_series"] as const },
  { key: "music", title: t("music"), types: ["music_video"] as const },
].map((r) => ({ ...r, types: r.types ? [...r.types] : undefined }));

export default function Home() {
  return (
    <View style={s.screen}>
      <ContinueRail />
      <View style={{ flex: 1 }}>
        <CatalogRails rails={RAILS} />
      </View>
    </View>
  );
}
