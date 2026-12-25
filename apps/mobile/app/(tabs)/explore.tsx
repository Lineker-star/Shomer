import { useRouter } from "expo-router";
import { useState } from "react";
import { FlatList, RefreshControl, TextInput, useWindowDimensions, View } from "react-native";
import { Loading, Message, Poster, s } from "../../src/components/ui";
import { useCatalog } from "../../src/components/useCatalog";
import { listTitles } from "../../src/lib/catalog";
import { t } from "../../src/lib/i18n";
import { c } from "../../src/lib/theme";

export default function Explore() {
  const router = useRouter();
  // More columns on tablets and when the phone is turned sideways.
  const { width } = useWindowDimensions();
  const cols = Math.max(2, Math.floor((width - 16) / 146));
  const [q, setQ] = useState("");
  const { state, retry, refresh, refreshing } = useCatalog(
    (v) => listTitles(v, { q, limit: 60 }),
    [q],
  );
  return (
    <View style={s.screen}>
      <TextInput
        style={[s.input, { margin: 16 }]}
        value={q}
        onChangeText={setQ}
        placeholder={t("searchPlaceholder")}
        placeholderTextColor={c.muted}
        accessibilityLabel={t("searchPlaceholder")}
        returnKeyType="search"
        autoCorrect={false}
      />
      {state.status === "loading" ? (
        <Loading />
      ) : state.status === "error" ? (
        <Message
          title={state.offline ? t("offlineTitle") : t("errorTitle")}
          body={state.offline ? t("offlineBody") : t("errorBody")}
          action={t("retry")}
          onAction={retry}
        />
      ) : state.data.length === 0 ? (
        <Message title={t("noResults")} body={t("noResultsBody")} />
      ) : (
        <FlatList
          key={cols}
          numColumns={cols}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={refresh}
              tintColor={c.primary}
              colors={[c.primary]}
            />
          }
          keyboardDismissMode="on-drag"
          keyboardShouldPersistTaps="handled"
          data={state.data}
          keyExtractor={(i) => i.slug}
          contentContainerStyle={{ padding: 16, gap: 16 }}
          columnWrapperStyle={{ gap: 16 }}
          renderItem={({ item }) => (
            <Poster
              card={item}
              onPress={() =>
                router.push({ pathname: "/title/[slug]", params: { slug: item.slug } })
              }
            />
          )}
        />
      )}
    </View>
  );
}
