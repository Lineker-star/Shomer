import { useRouter } from "expo-router";
import * as Linking from "expo-linking";
import { useState } from "react";
import { ScrollView, Text } from "react-native";
import { MyListRail } from "../../src/components/MyListRail";
import { Button, s } from "../../src/components/ui";
import { API_URL, STORE_BUILD } from "../../src/lib/config";
import { useAuth } from "../../src/lib/auth";
import { locale, t } from "../../src/lib/i18n";
import { mode, saveMode } from "../../src/lib/theme";

export default function Me() {
  const { session, profile, signOut } = useAuth();
  const router = useRouter();
  const [chosen, setChosen] = useState(mode);
  return (
    <ScrollView style={s.screen} contentContainerStyle={[s.pad, { gap: 12 }]}>
      <Text style={s.h1}>{profile?.name}</Text>
      <Text style={s.muted}>{session?.user.email}</Text>
      <Button label={t("liveEvents")} kind="ghost" onPress={() => router.push("/live")} />
      <Button label={t("downloads")} kind="ghost" onPress={() => router.push("/downloads")} />
      <Button label={t("switchProfile")} kind="ghost" onPress={() => router.push("/profiles")} />
      {/* Store builds never sell inside the app: plans are managed on the website. */}
      <Button
        label={STORE_BUILD ? t("manageOnWebsite") : t("manageBilling")}
        kind="ghost"
        onPress={() => void Linking.openURL(`${API_URL}/${locale}/account/billing`)}
      />
      <Button
        label={chosen === "dark" ? t("useLightMode") : t("useDarkMode")}
        kind="ghost"
        onPress={() => {
          const next = chosen === "dark" ? "light" : "dark";
          saveMode(next);
          setChosen(next);
        }}
      />
      {chosen !== mode ? <Text style={s.muted}>{t("themeRestart")}</Text> : null}
      <Button label={t("signOut")} kind="ghost" onPress={() => void signOut()} />
      <MyListRail />
    </ScrollView>
  );
}
