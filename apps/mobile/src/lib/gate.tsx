import { useRouter } from "expo-router";
import { useCallback } from "react";
import { Alert } from "react-native";
import { useAuth } from "./auth";
import { t } from "./i18n";

/**
 * Guests can browse everything; the moment they try to stream, download, rate, comment or save, they are asked to sign in.
 * Returns true when the action may go ahead. (The server enforces the same rule: this is only the friendly prompt.)
 */
export function useSignInGate(): (reason?: string) => boolean {
  const { session } = useAuth();
  const router = useRouter();
  return useCallback(
    (reason?: string) => {
      if (session) return true;
      Alert.alert(t("signInToContinue"), reason ?? t("signInToContinueBody"), [
        { text: t("notNow"), style: "cancel" },
        { text: t("signIn"), onPress: () => router.push("/sign-in") },
      ]);
      return false;
    },
    [session, router],
  );
}
