import * as Notifications from "expo-notifications";
import { useRouter } from "expo-router";
import { useEffect } from "react";
import { AppState, Platform } from "react-native";
import { useCallback, useState } from "react";
import { supabase } from "./supabase";

// Show pushes while the app is open too, like a native messenger.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: true,
  }),
});

if (Platform.OS === "android") {
  void Notifications.setNotificationChannelAsync("default", {
    name: "Shomerr",
    importance: Notifications.AndroidImportance.DEFAULT,
    lightColor: "#7C3AED",
  });
}

/** Tapping a push opens the page it is about (only paths inside the app are followed). */
export function useNotificationTaps(): void {
  const router = useRouter();
  useEffect(() => {
    const open = (url: unknown) => {
      if (typeof url !== "string") return;
      const m = /^\/(?:[a-zA-Z-]+\/)?title\/([a-z0-9-]+)/.exec(url);
      if (m?.[1]) router.push({ pathname: "/title/[slug]", params: { slug: m[1] } });
      else router.push("/notifications");
    };
    const sub = Notifications.addNotificationResponseReceivedListener((r) =>
      open(r.notification.request.content.data?.url),
    );
    void Notifications.getLastNotificationResponseAsync().then((r) =>
      open(r?.notification.request.content.data?.url),
    );
    return () => sub.remove();
  }, [router]);
}

/** Unread count for the badge on the Me tab; refreshes when the app returns to the foreground. */
export function useUnread(enabled: boolean): { unread: number; refresh: () => void } {
  const [unread, setUnread] = useState(0);
  const refresh = useCallback(() => {
    if (!enabled) return;
    void supabase
      .from("notifications")
      .select("id", { count: "exact", head: true })
      .is("read_at", null)
      .then(({ count }) => {
        setUnread(count ?? 0);
        void Notifications.setBadgeCountAsync(count ?? 0).catch(() => undefined);
      });
  }, [enabled]);
  useEffect(() => {
    refresh();
    const sub = AppState.addEventListener("change", (st) => st === "active" && refresh());
    const timer = setInterval(refresh, 60_000);
    return () => {
      sub.remove();
      clearInterval(timer);
    };
  }, [refresh]);
  return { unread, refresh };
}
