# Mobile releases (Android, Expo)

App: `apps/mobile` (Expo SDK 58, expo-router, expo-video). It talks to Supabase with the anon key (RLS) and to the Shomer web API
with `Authorization: Bearer <access token>` (+ `x-shomer-profile`, `x-shomer-device` headers). The server decides access, stream
limits and quality; the app only plays what it is given.

## Status — what is verified

- `pnpm --filter @shomer/mobile exec tsc --noEmit` and `eslint .` pass; `expo export --platform android` produces a Hermes bundle.
- Bearer-auth server endpoints are covered by `apps/web/e2e/native.spec.ts` (session, heartbeat, device, PIN).
- **Not verified on a device or emulator** (no Android SDK on the build machine): playback, PiP, background audio, lock-screen
  controls, push and deep links are implemented from the Expo docs and must go through the manual checklist below.

## Configuration

Set at build time (EAS secrets or local env): `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY`, `EXPO_PUBLIC_API_URL`,
`APP_LINK_HOST`, `EXPO_PUBLIC_STORE_BUILD`. All are public; a service-role key must never be set here.

## Two flavours

| Build                         | `EXPO_PUBLIC_STORE_BUILD` | Purchase UI                                                           |
| ----------------------------- | ------------------------- | --------------------------------------------------------------------- |
| Direct APK (website)          | `false`                   | Links to the website billing page (Mobile Money checkout lives there) |
| Play Store (internal testing) | `true`                    | None. "Manage your plan on the website" only (reader-app pattern)     |

Before enabling any purchase in a store build the owner must verify the current Google Play billing policy for the target countries.

## Build

Local (free, needs Android Studio SDK + JDK 17): `cd apps/mobile && pnpm exec expo prebuild --platform android && cd android && ./gradlew assembleRelease`.
EAS (free tier has monthly limits): `pnpm dlx eas-cli build -p android --profile production-apk` (APK) or `--profile production-store` (AAB).

### Signing

Create an upload keystore once (`keytool -genkeypair -v -storetype PKCS12 -keystore shomer-upload.jks -alias shomer -keyalg RSA -keysize 2048 -validity 10000`).
Keep it and its passwords in the owner's password manager and in EAS credentials; **never commit it**. Use Play App Signing for the store build.

## Deep links

- Custom scheme `shomer://title/<slug>` works out of the box.
- Android App Links (`https://$APP_LINK_HOST/title/...`): publish `/.well-known/assetlinks.json` on that host with the package
  `app.shomer.mobile` and the **SHA-256 fingerprint of the signing certificate** (Play Console → App integrity). Until then links open in the browser.

## Push

Expo push: create an EAS project (`eas init`) so `extra.eas.projectId` exists; the app registers the token through `POST /api/me/device`
(adult profiles only, never Kids). Sending is done server-side with the Expo push API (Phase 10: renewal reminders, new releases).

## Website APK download

Upload the signed APK to the private R2 bucket or GitHub Releases, set `NEXT_PUBLIC_ANDROID_APK_URL`, publish its SHA-256 next to the link.

## Manual device checklist (before each release)

- [ ] Sign in/out; wrong password gives the generic message; airplane mode shows the offline state with Retry
- [ ] Profiles: pick adult/kids; leaving a kids profile requires the PIN; 5 wrong PINs lock for 15 minutes
- [ ] Home/Explore/Kids/Music load; kids profile shows only approved kids titles; empty and error states
- [ ] Free title plays; paid title without plan shows the plan message (no buy button in store build)
- [ ] Resume position, heartbeat (second device hits the stream limit), TEST MODE label with mock media
- [ ] PiP on home gesture; music video keeps playing with the screen off and shows lock-screen controls; video does not
- [ ] Arabic device language mirrors the layout; French strings correct
- [ ] Share sheet; deep link `adb shell am start -a android.intent.action.VIEW -d shomer://title/<slug>`
- [ ] TalkBack: tabs, posters, buttons have labels; touch targets ≥ 48 dp

## iOS (R3)

Not built or run yet. Prerequisites: Apple Developer Program account, the app created in App Store Connect, `APP_LINK_HOST` and `APPLE_TEAM_ID` set. Then `eas build -p ios --profile production-ios-store` and `eas submit -p ios --profile production-ios-store`. The config enables background audio and universal links; Chromecast/AirPlay need a development or release build (they do not work in Expo Go). The store build keeps the reader-app rule: no purchase UI inside the app. Test on a real iPhone: playback, background audio, AirPlay, Cast, universal links, push.

## Publishing a new APK behind the install button

1. Raise `version` in `apps/mobile/app.config.ts` (the version code rises by itself on EAS), build `production-apk` and `production-store`.
2. Upload the APK to the masters bucket as `app/android/shomerr.apk` (keep the previous one as `shomerr-<version>.apk`).
3. Put its version and SHA-256 in `apps/web/src/lib/app-release.ts`, commit and push. The old Vercel variable `NEXT_PUBLIC_APK_SHA256` is no longer read.

Current release: 0.2.0, APK version code 2, store bundle version code 3 (31 December 2026).
