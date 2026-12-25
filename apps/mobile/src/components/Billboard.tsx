import * as Haptics from "expo-haptics";
import { useRouter } from "expo-router";
import { Image, Pressable, Text, View } from "react-native";
import type { Card } from "../lib/catalog";
import { t } from "../lib/i18n";
import { c, space } from "../lib/theme";

/** Big featured title at the top of Home: poster as the backdrop, one clear action. */
export function Billboard({ card }: { card: Card }) {
  const router = useRouter();
  const open = () => {
    void Haptics.selectionAsync();
    router.push({ pathname: "/title/[slug]", params: { slug: card.slug } });
  };
  return (
    <Pressable
      onPress={open}
      accessibilityRole="button"
      accessibilityLabel={card.title}
      style={({ pressed }) => ({
        height: 380,
        borderRadius: 20,
        overflow: "hidden",
        marginBlockEnd: space.xl,
        backgroundColor: c.surface2,
        opacity: pressed ? 0.9 : 1,
      })}
    >
      {card.imageUrl ? (
        <Image
          source={{ uri: card.imageUrl }}
          style={{ position: "absolute", width: "100%", height: "100%" }}
          resizeMode="cover"
          accessibilityIgnoresInvertColors
        />
      ) : null}
      <View
        style={{
          flex: 1,
          justifyContent: "flex-end",
          padding: space.lg,
          gap: space.sm,
          backgroundColor: "rgba(0,0,0,0.38)",
        }}
      >
        <Text style={{ color: "#fff", fontSize: 28, fontWeight: "800" }} numberOfLines={2}>
          {card.title}
        </Text>
        {card.tagline ? (
          <Text style={{ color: "#E5E7EB", fontSize: 14 }} numberOfLines={2}>
            {card.tagline}
          </Text>
        ) : null}
        <View
          style={{
            alignSelf: "flex-start",
            minHeight: 48,
            paddingHorizontal: space.xl,
            borderRadius: 24,
            backgroundColor: "#fff",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Text style={{ color: "#4C1D95", fontWeight: "800", fontSize: 16 }}>
            {t("viewDetails")}
          </Text>
        </View>
      </View>
    </Pressable>
  );
}
