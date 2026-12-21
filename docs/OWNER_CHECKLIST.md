# Shomer owner setup checklist

Everything here is something only the owner can do: it needs an account, a payment, a legal decision or a real device. The code side is finished and tested against the test-mode providers. Nothing below has run against a real third-party service. Steps are in a sensible order. Names in `CAPS` are environment variables; the full list is in `.env.example`. See also `docs/LAUNCH.md`, `docs/OPERATIONS.md`, `docs/SECURITY.md` and `docs/MOBILE_RELEASES.md`.

## 1. Core infrastructure (needed before anything else)

1. **Production Supabase project.** Create a separate production project (and a staging one). Use the Pro plan so it does not pause and has managed backups. `dxfmsyhvecanyhrywucp` is the dev project; never point production at it.
   - Set the Auth site URL and redirect URLs.
   - Set up Resend as the SMTP sender.
   - Add Cloudflare Turnstile keys: `NEXT_PUBLIC_TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET_KEY`.
   - Apply the migrations with the "Deploy production" GitHub workflow.
   - Raise the Storage upload limit (Project settings, then Storage) to 5 GB so partner masters fit.
2. **Hosting.** The plan is Cloudflare Workers through the OpenNext adapter, which has never been deployed. If it turns out to be incompatible, use Vercel Pro (the free tier forbids commercial use) and record the decision in `docs/DECISIONS.md`.
3. **Cloudflare.**
   - Create the R2 buckets: masters, media, keys, backups.
   - Deploy the media worker and set its `ALLOWED_ORIGIN`.
   - Run `wrangler secret put PLAYBACK_JWT_SECRET`. It must be the same value as in the web app.
   - Set `VIDEO_PROVIDER=r2hls` and `MEDIA_WORKER_URL`.
   - Install FFmpeg on the machine that runs the transcoder.
4. **Secrets and env.** Generate `PLAYBACK_JWT_SECRET`, `KEY_ENCRYPTION_MASTER_KEY`, `INTERNAL_WORKER_HMAC_SECRET`, `CRON_SECRET` and the other secrets from `.env.example`. Set `APP_ENV=production` and `NEXT_PUBLIC_APP_URL`.
5. **Upstash Redis.** Set `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` so rate limiting works across instances.
6. **GitHub.**
   - Add the repo secrets: Supabase project refs and DB passwords, `SUPABASE_ACCESS_TOKEN`, `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `APP_URL`, `CRON_SECRET`, `BACKUP_AGE_PUBLIC_KEY`, plus the CI secrets listed in `docs/OPERATIONS.md`.
   - Create the `staging` and `production` Environments, with required reviewers on production.
   - Turn on secret scanning with push protection, Dependabot, and branch protection.
   - Set the repo variable `DEPLOY_ENABLED=true`.
7. **Scheduled jobs.** The `APP_URL` and `CRON_SECRET` secrets switch on the billing maintenance job (every 10 minutes) and the uptime check (every 15 minutes). The billing job also sends renewal reminders, live-event reminders and push notifications.
8. **First admin.** Run `pnpm admin:bootstrap --email you@example.com` and enrol MFA. Production requires MFA for staff.
9. **Rotate every key that was ever pasted into chat, a ticket or a terminal.**

## 2. Monitoring and backups

- Add Sentry (`SENTRY_DSN`, `NEXT_PUBLIC_SENTRY_DSN`) and PostHog (`NEXT_PUBLIC_POSTHOG_KEY`, `NEXT_PUBLIC_POSTHOG_HOST`).
- Add an external pager (Better Stack or UptimeRobot) on `/api/health`.
- Generate an `age` key pair for backups. Keep the private key only in your password manager, and put the public key in `BACKUP_AGE_PUBLIC_KEY`.
- Do one restore test and record it in the table in `docs/OPERATIONS.md`.
- Set the contact in `public/.well-known/security.txt`.

## 3. Money

1. **Prices.** In Admin, go to Plans and prices and mark the real prices as "confirmed". Payments stay off until you do.
2. **Payment providers.** Set `PAYMENT_PROVIDERS` to a comma list. All four adapters are untested against real providers. Test each in its sandbox first, then use live keys.

   | Provider                | Variables                                                              | Webhook URL                                               |
   | ----------------------- | ---------------------------------------------------------------------- | --------------------------------------------------------- |
   | NotchPay (mobile money) | `NOTCHPAY_PUBLIC_KEY`, `NOTCHPAY_PRIVATE_KEY`, `NOTCHPAY_WEBHOOK_HASH` | `<APP_URL>/api/webhooks/notchpay`                         |
   | Flutterwave (cards)     | `FLUTTERWAVE_SECRET_KEY`, `FLUTTERWAVE_WEBHOOK_HASH`                   | `<APP_URL>/api/webhooks/flutterwave`                      |
   | Paystack (cards)        | `PAYSTACK_SECRET_KEY`                                                  | `<APP_URL>/api/webhooks/paystack`                         |
   | CinetPay                | `CINETPAY_API_KEY`, `CINETPAY_SITE_ID`, `CINETPAY_SECRET_KEY`          | `<APP_URL>/api/webhooks/cinetpay` (set as the notify URL) |

   After each sandbox payment, confirm the webhook signature names and the amount handling match what the code expects.

3. **Tax and legal** for selling in your target countries. This is the owner's call, not something the code decides.

## 4. Content and legal

- Only add licensed Christian content, each with an approved rights record and evidence.
- Get legal review of the Terms, Privacy and Cookie drafts (they are marked as drafts) and of the kids, consent and data-deletion flows.
- Run a manual screen-reader check on sign-in, watch and checkout, and a Lighthouse run on staging.

## 5. Web Push

- Run `npx web-push generate-vapid-keys`.
- Set `WEB_PUSH_VAPID_PUBLIC_KEY`, `WEB_PUSH_VAPID_PRIVATE_KEY` and `WEB_PUSH_VAPID_SUBJECT` (a `mailto:` address).
- Test in a real browser. Until the keys exist, the push option is hidden.

## 6. Partner portal

- In Admin, go to Settings and set `features.partner_portal` to true.
- Partners must sign up first, then you invite them from Admin, Partners.
- Partner master uploads need the Storage limit raised, as in section 1.

## 7. Android app

1. Create an Expo/EAS account and set `EXPO_ACCESS_TOKEN`.
2. Set `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY`, `EXPO_PUBLIC_API_URL` and `APP_LINK_HOST`.
3. Create your own upload keystore. Never commit it.
4. Build the APK with the `production-apk` profile and publish it on your site (`NEXT_PUBLIC_ANDROID_APK_URL`). The app uses `app.shomer.mobile`, which you can change before the first release.
5. For the Play Store, build `production-store` (no purchase UI inside the app), create a Play Console account, and set `NEXT_PUBLIC_ANDROID_STORE_URL`.
6. Set `ANDROID_CERT_SHA256` so `/.well-known/assetlinks.json` is served for App Links.
7. **Run the app on a real Android phone and work through the checklist in `docs/MOBILE_RELEASES.md`.** It has never run on a device. Test playback, background audio, downloads, push, the music queue, live events, Cast and deep links.

## 8. iOS app

1. Enrol in the Apple Developer Program (annual fee) and create the app in App Store Connect.
2. Set `APPLE_TEAM_ID` (and `IOS_BUNDLE_ID` if you change it) so `/.well-known/apple-app-site-association` is served.
3. Build with `eas build -p ios --profile production-ios-store`, then `eas submit`.
4. Test on a real iPhone: playback, background audio, AirPlay, Cast, universal links and push.
5. Apple sign-in is not needed, because the app has no Google or Facebook login. If you add social login later, you must add it.
6. Expect a first App Store review round. The store build deliberately has no purchases inside the app.

## 9. DRM (only for premium titles you want protected)

1. Choose a DRM vendor (for example Bunny MediaCage, EZDRM or BuyDRM) and have it package the premium titles.
2. Set `DRM_TOKEN_SECRET` (shared with the vendor) and the licence URLs: `DRM_WIDEVINE_LICENSE_URL`, `DRM_PLAYREADY_LICENSE_URL`, and for Apple `DRM_FAIRPLAY_LICENSE_URL` plus `DRM_FAIRPLAY_CERT_URL`.
3. In Admin, tick "Protected playback (DRM)" on each title.
4. Verify playback on Chrome, Safari, Android and iPhone.
5. Until this is done, protected titles refuse to play in production. They also cannot be downloaded or cast.
6. Offline DRM licences are not built. Downloads of protected titles stay refused.

## 10. Live events (optional)

1. Choose a live provider with RTMP ingest and an HLS playback URL (Cloudflare Stream, Mux, Bunny and similar). Prefer signed, expiring playback URLs for premium events.
2. In Admin, go to Live events, create the event, paste the playback URL, tick the broadcast-rights confirmation, and use "Go live" at start time.
3. In Settings, set `features.live_events` to true to show the Live pages and menu link.
4. Do a full rehearsal with your encoder before a real service.
5. Live chat is off per event. Turn it on in Admin → Live events ("Turn chat on"). Chat needs a viewer to be watching, blocks links, and staff can hide a message or ban its author. Kids profiles never see or use chat or live events.

## 10b. Promo codes, gifts and group plans

1. Promo codes: Admin → Promo codes. Each account can use a code once, on a subscription. Percent codes go up to 90%.
2. Gifts: buyers pay on the pricing page ("Give as a gift"), then get a code under Account → Gifts. The code is redeemed in Account → Billing. Gifts are not emailed to the recipient (no email provider is wired for that yet); the buyer shares the code.
3. Group plan: a "Church / Group" plan is seeded with placeholder prices. Confirm its prices in Admin → Plans. It allows 10 extra members; change `plans.seats` in the database for another number. Owners invite members under Account → Group. Members follow the owner's end date (synced on payment and by the maintenance job).
4. Printable voucher cards: Admin → Vouchers → Output → "Printable cards", then print the page that opens. The codes are only on that page, like the CSV.

## 10c. Optional sign-in methods

1. Google: create an OAuth client in Google Cloud, add its client ID and secret under Supabase → Authentication → Providers → Google, and add `https://<your-domain>/auth/callback` to the allowed redirect URLs. Then set `auth.google_enabled` to true in Admin → Settings.
2. Phone code by SMS: choose an SMS provider in Supabase → Authentication → Providers → Phone (Twilio, MessageBird, Vonage; check that it delivers in your countries and what it costs). Then set `auth.phone_enabled` to true. Each number is limited to 3 codes an hour.
3. Until you do this, neither button appears.

## 11. Casting

- Chromecast uses Google's default receiver. Register your own receiver app ID if you want your own branding.
- Cast needs stream URLs that the receiver can reach over the public internet. It will not work against localhost.
- Test on real Chromecast and Apple TV hardware.

## 12. Before public launch (final gate)

- Run `pnpm lint && pnpm typecheck && pnpm test && pnpm db:test` and the Playwright suite against staging.
- Do a staging rehearsal of the whole flow: sign up, pay in the sandbox, watch, download, cancel, delete the account.
- Check that no mock or test-mode provider or DEMO banner shows in production. The app refuses mock providers when `APP_ENV=production`.
- Confirm the pager, backups and uptime alerts actually reach you.
- Keep the Definition of Done list in `docs/LAUNCH.md` for sign-off.

## Secret admin entrance and app links (optional)

- Set `ADMIN_SECRET_PATH` (for example `door-7Kq29xZp`, 8–64 letters, digits, - or _). Open `https://your-site/<that value>` once per 8 hours to reach the admin. Keep it private; roles and MFA still apply.
- Set `NEXT_PUBLIC_PLAY_STORE_URL`, `NEXT_PUBLIC_APP_STORE_URL`, `NEXT_PUBLIC_ANDROID_APK_URL` (+ `NEXT_PUBLIC_APK_SHA256`) after publishing the apps; the /download page shows each link only when set.
