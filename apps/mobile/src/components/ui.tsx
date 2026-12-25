import type { ReactNode } from "react";
import {
  ActivityIndicator,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
  type ViewStyle,
} from "react-native";
import type { Card } from "../lib/catalog";
import { t } from "../lib/i18n";
import { c, space } from "../lib/theme";

export function Loading() {
  return (
    <View style={s.center} accessibilityRole="progressbar" accessibilityLabel={t("loading")}>
      <ActivityIndicator color={c.primary} />
    </View>
  );
}

export function Message({
  title,
  body,
  action,
  onAction,
}: {
  title: string;
  body?: string;
  action?: string;
  onAction?: () => void;
}) {
  return (
    <View style={s.center}>
      <Text style={s.h2} accessibilityRole="header">
        {title}
      </Text>
      {body ? <Text style={s.muted}>{body}</Text> : null}
      {action && onAction ? <Button label={action} onPress={onAction} /> : null}
    </View>
  );
}

export function Button({
  label,
  onPress,
  kind = "primary",
  disabled,
  style,
}: {
  label: string;
  onPress: () => void;
  kind?: "primary" | "ghost";
  disabled?: boolean;
  style?: ViewStyle;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      android_ripple={{ color: "rgba(255,255,255,0.2)" }}
      accessibilityState={{ disabled: !!disabled }}
      onPress={onPress}
      disabled={disabled}
      style={[s.btn, kind === "ghost" && s.btnGhost, disabled && { opacity: 0.5 }, style]}
    >
      <Text style={[s.btnText, kind === "ghost" && { color: c.text }]}>{label}</Text>
    </Pressable>
  );
}

export function Poster({ card, onPress }: { card: Card; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={card.title}
      android_ripple={{ color: c.surface2, borderless: false }}
      style={({ pressed }) => [s.poster, pressed && { opacity: 0.7, transform: [{ scale: 0.97 }] }]}
    >
      {card.imageUrl ? (
        <Image source={{ uri: card.imageUrl }} style={s.img} accessibilityIgnoresInvertColors />
      ) : (
        <View style={[s.img, s.noImg]}>
          <Text style={s.noImgText} numberOfLines={3}>
            {card.title}
          </Text>
        </View>
      )}
      <Text style={s.cardTitle} numberOfLines={2}>
        {card.title}
      </Text>
      <Text style={s.muted}>{card.isFree ? t("free") : t("premium")}</Text>
    </Pressable>
  );
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={{ marginBlockEnd: space.xl }}>
      <Text style={s.h2} accessibilityRole="header">
        {title}
      </Text>
      {children}
    </View>
  );
}

/** Turns a failed request into the offline or error state. */
export function isNetworkError(e: unknown): boolean {
  return (
    e instanceof TypeError || /network|fetch|timeout/i.test(String((e as Error)?.message ?? ""))
  );
}

export const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: c.bg },
  pad: { padding: space.lg },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: space.xl,
    gap: space.md,
  },
  h1: { color: c.text, fontSize: 26, fontWeight: "700" },
  h2: { color: c.text, fontSize: 18, fontWeight: "600", marginBlockEnd: space.sm },
  text: { color: c.text, fontSize: 16 },
  muted: { color: c.text2, fontSize: 14, textAlign: "center" },
  btn: {
    minHeight: 48,
    minWidth: 48,
    paddingHorizontal: space.xl,
    borderRadius: 10,
    backgroundColor: c.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  btnGhost: { backgroundColor: "transparent", borderWidth: 1, borderColor: c.border },
  btnText: { color: "#FFFFFF", fontSize: 16, fontWeight: "700" },
  input: {
    minHeight: 48,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: c.border,
    backgroundColor: c.surface,
    color: c.text,
    paddingHorizontal: space.md,
    fontSize: 16,
  },
  poster: { width: 130, marginEnd: space.md },
  img: { width: 130, height: 195, borderRadius: 10, backgroundColor: c.surface2 },
  noImg: { alignItems: "center", justifyContent: "center", padding: space.sm },
  noImgText: { color: c.text2, textAlign: "center" },
  cardTitle: { color: c.text, marginBlockStart: space.xs, fontSize: 14 },
});
