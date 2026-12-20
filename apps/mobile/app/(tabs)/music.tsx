import { View } from "react-native";
import { CatalogRails } from "../../src/components/CatalogRails";
import { Button } from "../../src/components/ui";
import { useCatalog } from "../../src/components/useCatalog";
import { listTitles } from "../../src/lib/catalog";
import { t } from "../../src/lib/i18n";
import { useMusic } from "../../src/lib/music";

const RAILS = [{ key: "mv", title: t("music"), types: ["music_video" as const] }];

export default function Music() {
  const music = useMusic();
  // Same query the rail uses; the queue only ever contains what this profile may see (the server still checks each track).
  const { state } = useCatalog((v) => listTitles(v, { types: ["music_video"], limit: 50 }), []);
  const tracks =
    state.status === "ready" ? state.data.map((x) => ({ slug: x.slug, title: x.title })) : [];
  return (
    <View style={{ flex: 1 }}>
      {tracks.length > 0 ? (
        <View style={{ flexDirection: "row", gap: 8, padding: 12 }}>
          <Button label={t("musicPlayAll")} onPress={() => music?.play(tracks)} />
          <Button
            label={t("musicShuffleAll")}
            kind="ghost"
            onPress={() => music?.play(tracks, { shuffle: true })}
          />
        </View>
      ) : null}
      <CatalogRails rails={RAILS} />
    </View>
  );
}
