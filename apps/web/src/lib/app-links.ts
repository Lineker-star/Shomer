const https = (v: string | undefined) => (v && /^https:\/\//.test(v) ? v : null);

/** Where the Android button goes: Google Play when published, else our own APK download, else a configured https link. */
export function androidLinks() {
  const play = https(process.env.NEXT_PUBLIC_PLAY_STORE_URL);
  const apk = process.env.ANDROID_APK_KEY?.trim()
    ? "/api/app/android"
    : https(process.env.NEXT_PUBLIC_ANDROID_APK_URL);
  return { play, apk };
}
