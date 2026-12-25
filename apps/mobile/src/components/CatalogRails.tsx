import * as Haptics from "expo-haptics";
import { RefreshControl, ScrollView } from "react-native";
import { c } from "../lib/theme";
import { Billboard } from "./Billboard";
import type { Card, TitleType } from "../lib/catalog";
import { listTitles } from "../lib/catalog";
import { t } from "../lib/i18n";
import { Rail } from "./Rail";
import { Loading, Message, s } from "./ui";
import { useCatalog } from "./useCatalog";

export interface RailSpec {
  key: string;
  title: string;
  types?: TitleType[];
}

/** One screen made of rails, each a catalogue query. Handles loading, empty, error and offline states. */
export function CatalogRails({ rails }: { rails: RailSpec[] }) {
  const { state, retry, refresh, refreshing } = useCatalog<Card[][]>(
    (v) => Promise.all(rails.map((r) => listTitles(v, { types: r.types, limit: 20 }))),
    [rails.length],
  );
  if (state.status === "loading") return <Loading />;
  if (state.status === "error")
    return (
      <Message
        title={state.offline ? t("offlineTitle") : t("errorTitle")}
        body={state.offline ? t("offlineBody") : t("errorBody")}
        action={t("retry")}
        onAction={retry}
      />
    );
  if (state.data.every((r) => r.length === 0))
    return <Message title={t("emptyTitle")} body={t("emptyBody")} />;
  return (
    <ScrollView
      style={s.screen}
      contentContainerStyle={s.pad}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          tintColor={c.primary}
          colors={[c.primary]}
          onRefresh={() => {
            void Haptics.selectionAsync();
            refresh();
          }}
        />
      }
    >
      {state.data[0]?.[0] ? <Billboard card={state.data[0][0]} /> : null}
      {rails.map((r, i) => (
        <Rail key={r.key} title={r.title} items={state.data[i] ?? []} />
      ))}
    </ScrollView>
  );
}
