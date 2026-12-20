# Launch checklist (Release 1)

The complete step-by-step owner list is in [OWNER_CHECKLIST.md](OWNER_CHECKLIST.md).

Legend: ✅ done in code · 🟡 needs owner/account · ⬜ not started

## Definition of Done (SPEC 22.2)

- ✅ Brand, responsive, dark-first, RTL, 12 locales (en/fr/ar complete; others fall back to English and are flagged)
- ✅ Rights enforced in DB; ✅ anonymous browse/search/detail; ✅ auth, profiles, Kids PIN, export/deletion request
- ✅ Series/episodes, kids series, music videos
- ✅ Playback (TEST MODE with generated HLS; real R2 path written) — 🟡 verify with real R2/transcoder
- ✅ Admin CMS (roles, MFA in prod, dual control, rights, kids review, translations, video, audit)
- ✅ Payments via verified webhooks with mock provider (TEST MODE) — 🟡 NotchPay sandbox verification; vouchers; billing history
- ✅ PWA
- ✅ RLS/DB, unit, E2E, axe in CI — 🟡 add the 5 CI repo secrets; Lighthouse CI configured (`lighthouserc.json`)
- ✅ Backups workflow — 🟡 add secrets + run a restore test (docs/OPERATIONS.md)
- ✅ Monitoring hooks (health, Sentry, PostHog, uptime) — 🟡 DSNs and an external pager
- ✅ Docs; ✅ legal drafts — 🟡 legal review

## Owner actions before public launch

1. Separate production Supabase project (Pro plan: no pausing, managed backups); Auth URL/redirects, Resend SMTP, Turnstile keys.
2. Cloudflare: R2, Worker, `PLAYBACK_JWT_SECRET`, `VIDEO_PROVIDER=r2hls`, FFmpeg for the transcoder.
3. NotchPay account: sandbox keys, webhook `<APP_URL>/api/webhooks/notchpay`, confirm signature header/field names, then live keys.
4. Confirm real prices (Admin → Plans and prices → "confirmed").
5. GitHub: secrets, Dependabot, secret scanning + push protection, branch protection, Environments, `DEPLOY_ENABLED=true`.
6. First admin (`pnpm admin:bootstrap`), enrol MFA, rotate any key that was ever pasted into chat or a ticket.
7. Content: only licensed Christian content with approved rights; legal sign-off on Terms/Privacy/Cookies.
8. Set `security.txt` contact; run a restore test; run Lighthouse on staging; manual screen-reader pass on sign-in, watch, checkout.

## Phase 10 owner actions

- Generate VAPID keys (`npx web-push generate-vapid-keys`) and set `WEB_PUSH_VAPID_PUBLIC_KEY`, `WEB_PUSH_VAPID_PRIVATE_KEY`, `WEB_PUSH_VAPID_SUBJECT`.
- Regional cards: set `FLUTTERWAVE_SECRET_KEY`, `FLUTTERWAVE_WEBHOOK_HASH` and/or `PAYSTACK_SECRET_KEY`; test each in the provider sandbox before enabling.
- Offline downloads in production need the media worker deployed with R2 and `offline.mp4` produced by the transcoder.
- Partner portal: set `features.partner_portal` to true in Settings, then invite partners from Admin > Partners (they must sign up first).
- CinetPay: set `CINETPAY_API_KEY`, `CINETPAY_SITE_ID`, `CINETPAY_SECRET_KEY` and add the notify URL `https://<domain>/api/webhooks/cinetpay` in its dashboard.
- Partner masters: raise Supabase Storage global upload limit (Project settings > Storage) to match the 5 GB bucket cap, or masters above the global limit will be rejected.

## Phase 11 owner actions

- DRM: contract a DRM vendor, package premium titles with it, then set `DRM_TOKEN_SECRET` and the licence URLs (`DRM_WIDEVINE_LICENSE_URL`, `DRM_PLAYREADY_LICENSE_URL`, `DRM_FAIRPLAY_LICENSE_URL` + `DRM_FAIRPLAY_CERT_URL`). Until then protected titles refuse to play in production.
- Live events: choose a live provider (RTMP ingest + HLS playback URL), paste the playback URL per event in Admin > Live events, confirm broadcast rights, and switch on `features.live_events`.
- iOS: enrol in the Apple Developer Program, set `APPLE_TEAM_ID` (and `IOS_BUNDLE_ID` if changed) so `/.well-known/apple-app-site-association` is served, create the app in App Store Connect, then run the EAS iOS build (see MOBILE_RELEASES.md).
- Android App Links: set `ANDROID_CERT_SHA256` so `/.well-known/assetlinks.json` is served.
- Casting: Chromecast uses the default receiver; register your own receiver app ID if you want branding. Cast requires publicly reachable stream URLs.
