import { Redirect } from "expo-router";
import * as Linking from "expo-linking";
import { useState } from "react";
import { Text, TextInput, View } from "react-native";
import { Button, s } from "../src/components/ui";
import { useAuth } from "../src/lib/auth";
import { API_URL, configured } from "../src/lib/config";
import { locale, t } from "../src/lib/i18n";
import { supabase } from "../src/lib/supabase";
import { c } from "../src/lib/theme";

export default function SignIn() {
  const { session } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (session) return <Redirect href="/profiles" />;

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      const { error: e } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      // One generic message for every failure (no account enumeration).
      if (e) setError(/network|fetch/i.test(e.message) ? t("offlineBody") : t("signInFailed"));
    } catch {
      setError(t("offlineBody"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={[s.screen, s.pad, { gap: 12 }]}>
      <Text style={s.h1}>Shomer</Text>
      {!configured ? <Text style={{ color: c.danger }}>{t("notConfigured")}</Text> : null}
      <TextInput
        style={s.input}
        value={email}
        onChangeText={setEmail}
        placeholder={t("email")}
        placeholderTextColor={c.muted}
        accessibilityLabel={t("email")}
        autoCapitalize="none"
        keyboardType="email-address"
        autoComplete="email"
        textContentType="emailAddress"
      />
      <TextInput
        style={s.input}
        value={password}
        onChangeText={setPassword}
        placeholder={t("password")}
        placeholderTextColor={c.muted}
        accessibilityLabel={t("password")}
        secureTextEntry
        autoComplete="current-password"
        textContentType="password"
      />
      {error ? (
        <Text accessibilityRole="alert" style={{ color: c.danger }}>
          {error}
        </Text>
      ) : null}
      <Button
        label={busy ? t("loading") : t("signIn")}
        onPress={() => void submit()}
        disabled={busy || !email || !password || !configured}
      />
      <Button
        label={t("createAccountOnWebsite")}
        kind="ghost"
        onPress={() => void Linking.openURL(`${API_URL}/${locale}/sign-up`)}
      />
      <Button
        label={t("forgotPassword")}
        kind="ghost"
        onPress={() => void Linking.openURL(`${API_URL}/${locale}/forgot-password`)}
      />
    </View>
  );
}
