import { Redirect, useRouter } from "expo-router";
import * as Linking from "expo-linking";
import { useEffect, useState } from "react";
import { Text, TextInput, View } from "react-native";
import { Button, s } from "../src/components/ui";
import { useAuth } from "../src/lib/auth";
import { API_URL, configured } from "../src/lib/config";
import { locale, t } from "../src/lib/i18n";
import { supabase } from "../src/lib/supabase";
import { c } from "../src/lib/theme";

export default function SignIn() {
  const { session } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [phoneOn, setPhoneOn] = useState(false);
  const [phone, setPhone] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [code, setCode] = useState("");
  // Optional method, switched on by the owner (public flag); hidden when off or when the flag cannot be read.
  useEffect(() => {
    void supabase
      .from("app_config")
      .select("value")
      .eq("key", "auth.phone_enabled")
      .maybeSingle()
      .then(({ data }) => setPhoneOn(data?.value === true));
  }, []);
  if (session) return <Redirect href="/profiles" />;

  async function phoneStep() {
    setBusy(true);
    setError(null);
    try {
      const num = phone.replace(/[\s-]/g, "");
      const r = sentTo
        ? await supabase.auth.verifyOtp({ phone: sentTo, token: code.trim(), type: "sms" })
        : await supabase.auth.signInWithOtp({ phone: num });
      if (r.error) setError(t("phoneFailed"));
      else if (!sentTo) setSentTo(num);
    } catch {
      setError(t("offlineBody"));
    } finally {
      setBusy(false);
    }
  }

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
      <Text style={s.h1}>Shomerr</Text>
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
      {phoneOn ? (
        sentTo ? (
          <>
            <TextInput
              style={s.input}
              value={code}
              onChangeText={setCode}
              placeholder={t("smsCode")}
              placeholderTextColor={c.muted}
              accessibilityLabel={t("smsCode")}
              keyboardType="number-pad"
              autoComplete="sms-otp"
              textContentType="oneTimeCode"
            />
            <Button
              label={busy ? t("loading") : t("verifyCode")}
              kind="ghost"
              onPress={() => void phoneStep()}
              disabled={busy || code.trim().length < 4}
            />
          </>
        ) : (
          <>
            <TextInput
              style={s.input}
              value={phone}
              onChangeText={setPhone}
              placeholder={t("phone")}
              placeholderTextColor={c.muted}
              accessibilityLabel={t("phone")}
              keyboardType="phone-pad"
              autoComplete="tel"
              textContentType="telephoneNumber"
            />
            <Button
              label={busy ? t("loading") : t("sendCode")}
              kind="ghost"
              onPress={() => void phoneStep()}
              disabled={busy || !/^\+[1-9]\d{7,14}$/.test(phone.replace(/[\s-]/g, ""))}
            />
          </>
        )
      ) : null}
      <Button
        label={t("continueAsGuest")}
        kind="ghost"
        onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))}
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
