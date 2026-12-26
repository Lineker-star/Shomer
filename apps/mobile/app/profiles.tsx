import { Redirect, useRouter } from "expo-router";
import { useState } from "react";
import { FlatList, Pressable, Text, TextInput, View } from "react-native";
import { Button, Loading, Message, s } from "../src/components/ui";
import { api, ApiError } from "../src/lib/api";
import { useAuth, type Profile } from "../src/lib/auth";
import { t } from "../src/lib/i18n";
import { c } from "../src/lib/theme";

/** Choosing a profile. Leaving a kids profile for an adult one needs the parental PIN, checked by the server. */
export default function Profiles() {
  const { ready, session, profiles, profile, selectProfile } = useAuth();
  const router = useRouter();
  const [pending, setPending] = useState<Profile | null>(null);
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (!ready) return <Loading />;
  if (!session) return <Redirect href="/sign-in" />;

  async function choose(p: Profile) {
    if (profile?.isKids && !p.isKids) {
      setPending(p);
      return;
    }
    await selectProfile(p.id);
    if (router.canGoBack()) router.back();
    else router.replace("/");
  }

  async function confirmPin() {
    if (!pending) return;
    setBusy(true);
    setError(null);
    try {
      await api("/api/me/verify-pin", { pin });
      await selectProfile(pending.id);
      if (router.canGoBack()) router.back();
      else router.replace("/");
    } catch (e) {
      setError(
        e instanceof ApiError && e.code === "LOCKED"
          ? t("pinLocked")
          : e instanceof ApiError && e.code === "WRONG_PIN"
            ? t("pinWrong")
            : t("errorBody"),
      );
    } finally {
      setBusy(false);
      setPin("");
    }
  }

  if (pending)
    return (
      <View style={[s.screen, s.pad, { gap: 12 }]}>
        <Text style={s.h2}>{t("enterPin")}</Text>
        <TextInput
          style={s.input}
          value={pin}
          onChangeText={setPin}
          keyboardType="number-pad"
          secureTextEntry
          maxLength={6}
          accessibilityLabel={t("enterPin")}
        />
        {error ? (
          <Text accessibilityRole="alert" style={{ color: c.danger }}>
            {error}
          </Text>
        ) : null}
        <Button
          label={t("confirm")}
          onPress={() => void confirmPin()}
          disabled={busy || pin.length < 4}
        />
        <Button label={t("cancel")} kind="ghost" onPress={() => setPending(null)} />
      </View>
    );

  if (profiles.length === 0) return <Message title={t("noProfiles")} body={t("noProfilesBody")} />;
  return (
    <FlatList
      style={s.screen}
      contentContainerStyle={s.pad}
      data={profiles}
      keyExtractor={(p) => p.id}
      renderItem={({ item }) => (
        <Pressable
          accessibilityRole="button"
          onPress={() => void choose(item)}
          style={{
            minHeight: 64,
            padding: 16,
            marginBlockEnd: 12,
            borderRadius: 12,
            backgroundColor: item.isKids ? c.kidsBg : c.surface,
            borderWidth: 1,
            borderColor: c.border,
          }}
        >
          <Text style={s.text}>{item.name}</Text>
          {item.isKids ? <Text style={s.muted}>{t("kids")}</Text> : null}
        </Pressable>
      )}
    />
  );
}
