import * as Notifications from "expo-notifications";
import * as SecureStore from "expo-secure-store";
import Constants from "expo-constants";
import { Platform } from "react-native";
import { api, setApiDevice } from "./api";

const DEVICE_KEY = "shomer.device";

/**
 * Registers this install as a device (needed for device limits and remote sign-out) and, on adult profiles only,
 * an Expo push token. Kids profiles never get push (SPEC 9.x). Push is optional: any failure is silent.
 */
export async function registerDevice(isKids: boolean): Promise<void> {
  try {
    const saved = await SecureStore.getItemAsync(DEVICE_KEY);
    setApiDevice(saved);
    let pushToken: string | null = null;
    if (!isKids) {
      const perm = await Notifications.getPermissionsAsync();
      const granted = perm.granted || (await Notifications.requestPermissionsAsync()).granted;
      const projectId = (
        Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined
      )?.eas?.projectId;
      if (granted && projectId)
        pushToken = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
    }
    const res = await api<{ deviceId: string }>("/api/me/device", {
      deviceId: saved,
      name: `Shomerr app · ${Platform.OS}`,
      platform: "android",
      pushToken,
    });
    await SecureStore.setItemAsync(DEVICE_KEY, res.deviceId);
    setApiDevice(res.deviceId);
  } catch {
    /* optional */
  }
}
