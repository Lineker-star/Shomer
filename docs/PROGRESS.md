# Progress

## Current phase: 1 — Database, RLS, roles, seed (Phase 0 complete)

## Done (Phase 1)

- [x] 11 hand-written migrations applied to the hosted dev project (`dxfmsyhvecanyhrywucp`): ~70 tables, RLS everywhere, helper functions, publish/episode guards, dual control, audit log, kids review RPC, maintenance + pg_cron, private rights-evidence bucket
- [x] Demo seed (SPEC 22.1): 6 films, 1 series (2x3), 1 kids series (1x4), 8 music videos / 4 artists, 2 documentaries, translations, collections, plans with XAF/EUR/USD placeholder prices, dev voucher batch
- [x] `pnpm db:push`, `db:reset:dev` (guarded, works without Docker), `db:types` (-> packages/db), `db:test`, `admin:bootstrap`
- [x] Vitest DB tests (security structure, visibility, roles, publishing/dual control/kids, isolation, audit, jobs, seed)
- [x] `docs/DATABASE.md` with ER diagram; CI `database` job (needs repo secrets)
- [x] Supabase advisors reviewed and fixed (search_path, trigger functions not exposed, `(select auth.uid())`)

## Done (Phase 0)

- [x] Spec v2.1 (no-Docker edition) installed as `SPEC.md`
- [x] pnpm + Turborepo monorepo with all section 6 packages (empty stubs for later phases)
- [x] Strict TypeScript, ESLint (flat config), Prettier
- [x] Supabase CLI as dev dependency (`pnpm supabase ...`), `supabase init` done
- [x] Scripts: `db:push`, `db:types`, `db:reset:dev` (guarded placeholder), `db:test` (placeholder)
- [x] `CLAUDE.md`, `AGENTS.md`, `.cursor/rules/*.mdc`, `docs/PROGRESS.md`, `docs/DECISIONS.md`
- [x] Next.js 15 app, Tailwind v4 design tokens (SPEC 1.3), next-intl for en/fr/ar (ar renders RTL)
- [x] Zod env validation (`apps/web/src/env.ts`, runs at server startup)
- [x] `.env.example` (SPEC section 20) and `.gitignore` blocking every `.env*` except `.env.example`
- [x] GitHub Actions `ci.yml` (format, lint, typecheck, test, build — no Docker)

## In progress

- [ ] Owner: add GitHub repo secrets for the `database` CI job (see Blocked)

## Blocked (needs owner)

- Repo secrets for CI: `SUPABASE_ACCESS_TOKEN` (supabase.com/dashboard/account/tokens), `SUPABASE_PROJECT_REF`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (dev project values).
- Create the first admin: sign a user up (dashboard: Authentication -> Add user), then `pnpm admin:bootstrap --email you@example.com`.
- Before launch: a separate production Supabase project and Supabase Pro.

## Phase 2 — Core domain and design system (done)

- [x] `decideAccess()` (packages/core) with tests, 100% branch coverage enforced by vitest thresholds
- [x] Rights/territory, currency (XAF/XOF 0 decimals), voucher, progress, locale, contrast utilities + tests
- [x] `packages/ui`: SPEC 7.6 components (i18n-agnostic, strings via props, logical CSS) and `/dev/ui` gallery (hidden when APP_ENV=production)
- [x] Fonts per locale (Inter, Noto Sans Arabic/SC/TC/Devanagari); language switcher for all 12 locales
- [x] 12 locale files: en + fr complete; other 10 (incl. ar) are flagged drafts needing native review (docs/I18N.md, `pnpm i18n:report`)
- [x] Playwright + axe e2e (`pnpm test:e2e`): gallery in en/fr/ar/zh-Hans/hi at desktop+mobile, no overflow, 0 axe violations
- [x] Seed voucher demo codes now valid-format (dev DB reset; 63 DB tests pass)

## Phase 3 — Public experience (done)

- [x] Landing (mission hero, 8 rails, collections, benefits, install/PWA section, FAQ), Explore (filters in URL, no-JS GET form, "Show more"), Search, Title detail (film/series/episodes/music + credits + artist links), Artist, Collection, 9 legal/help pages (clearly marked DRAFT), 404/offline pages
- [x] `search_catalog()` RPC (accent-insensitive, prefix, substring, typo-tolerant via pg_trgm, genre/theme names); RLS-only visibility so drafts never leak (DB tests: 72 passing)
- [x] SEO: per-page metadata, canonical + hreflang for 12 locales, sitemap (locale alternates), robots (non-production = disallow all), JSON-LD, OG image per title, demo titles noindex
- [x] PWA: per-locale manifest, icons (incl. maskable), service worker (static assets + offline page only; never API/video), update prompt, install button only when `beforeinstallprompt` fires
- [x] E2E (Playwright + axe): 29 tests across gallery + public site, en/fr/ar/zh-Hans
- [x] Lighthouse mobile on landing (production build, local): performance 90, accessibility 100, best-practices 100 (SEO is lower locally only because non-production is deliberately noindex)

### Not in Phase 3 (deliberately)

- Featured **trailer** on landing: needs playback (Phase 6). Pricing section: needs plans/payments (Phase 7). Real artwork: R2 + upload (Phase 5); cards use an initial-letter placeholder, never fake posters.
- 9 of 12 locales (es, pt, de, ru, zh-Hans, zh-Hant, sw, hi, it) only have the Phase 2 strings; new public-site strings fall back to English per key until translated (see docs/I18N.md).

## Phase 4 — Accounts, profiles, Kids, personalisation (done)

- [x] Auth: email+password sign-up/sign-in, email confirmation, magic link, password reset, sign-out (server actions, works without JS); `/auth/callback`; session refresh in middleware; Turnstile wired (active once keys are set); rate limits (in-memory, Upstash in Phase 8)
- [x] Up to 5 viewer profiles with avatar, UI/audio/subtitle language, age limit, autoplay, Data Saver; profile picker; first profile auto-selected
- [x] Kids: guardian consent recorded (DB constraint), parental PIN (scrypt, 5 failures -> 15 min lock), PIN needed to leave Kids / change a kids profile, no search/footer/share in Kids, catalogue limited in the query layer AND by `decideAccess()` on detail pages
- [x] My List, notifications inbox (+ welcome), account page (password, devices + remote sign-out, notification preferences, JSON data export, deletion request with 30-day grace)
- [x] Tests: 8 browser tests for the whole flow, 65 core unit tests (100% on pin.ts), 77 DB tests

### Owner actions for Phase 4

- Supabase dashboard -> Authentication -> URL configuration: Site URL = your app URL; add `<APP_URL>/auth/callback` to Redirect URLs.
- Resend: add SMTP in Supabase (Authentication -> SMTP) once your sending domain is verified; the built-in mailer is rate-limited (a few emails per hour).
- Cloudflare Turnstile: create a widget, set `NEXT_PUBLIC_TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET_KEY`.
- Real verification email flow must be checked manually once (tests create pre-confirmed users).
- GitHub secret for CI e2e: `SUPABASE_SERVICE_ROLE_KEY` (already listed for the database job).

### Not done in Phase 4 (deliberately)

- Social sign-in (Google): needs OAuth credentials. Phone OTP: needs an SMS provider. Realtime inbox, push, quiet hours and avatar uploads: later phases. Actual account deletion job (executes after the grace period): Phase 8 maintenance.
- Rules-based recommendations ("Because you watched…") need watch history from Phase 6.

## Phase 5 — Admin CMS, rights, translations: DONE

- [x] /admin shell: role-aware navigation, noindex, forbidden page, dashboard counts; MFA (TOTP, aal2) required in production only
- [x] Titles: create/edit, status actions (review/publish/unpublish/archive), seasons + episodes, translation grid (12 locales, human-reviewed flag), genres/themes/countries
- [x] Artwork upload: sharp re-encode to WebP at 160/320/640/1280, BlurHash, public `artwork` bucket; uploaded posters appear on public cards
- [x] Rights: record + private evidence upload, review queue (approve/block), publish guard errors shown in plain language, dual control (+ audited super-admin override)
- [x] Kids review queue, editorial collections (hero/rails), audit-log viewer (super admin), settings/feature flags + provider status (configured or not, never keys), user roles, MFA enrolment
- [x] Tests: e2e admin flow (draft -> blocked -> rights approved -> approver blocked -> other admin publishes -> public page -> audit), admin axe in en/fr/ar, errorCode unit tests; DB 77 tests

### Owner actions for Phase 5

- Create the first super admin: add the user in the Supabase dashboard, then `pnpm admin:bootstrap --email you@example.com`.
- Before production: enrol TOTP for every staff account (MFA is enforced only when APP_ENV=production).

## Phase 6 — Video pipeline and player: DONE (TEST MODE playback; real R2 path written but unverified)

- [x] `VideoProvider` interface in packages/providers: `mock` (bundled 12 s test ladder, labelled TEST MODE) and `r2hls` (URLs for the media worker)
- [x] Signed playback tokens (HMAC-SHA256, 4 h, carry session + asset + quality cap) in packages/core, tested: valid, expired, forged, tampered, wrong secret, malformed
- [x] Playback API: `POST /api/playback/session` (decideAccess, stream limit from heartbeats, Data Saver cap, resume point, approved captions only), `/heartbeat` + `/end` (progress via RLS, ownership checks), token-checked media route
- [x] Web player (hls.js + native HLS): ABR, quality menu capped by plan/Data Saver, captions, speed, ±10 s, volume, PiP, fullscreen, keyboard shortcuts + help, Media Session, skip intro, next-episode countdown, moving watermark, retry/error states, data-use estimate, 20 s heartbeat + sendBeacon on unload
- [x] Watch progress + Continue Watching rail on the home page (remove item); completed at 92 %
- [x] Admin: video panel per title/episode (TEST MODE attach), caption drafts approve/reject (only approved captions reach viewers)
- [x] Transcoder CLI (`pnpm --filter @shomer/media-worker transcode <in> <outDir> [--encrypt]`): ladder without upscaling, AES-128 option, sprite + VTT, offline MP4; verified with a generated clip
- [x] Media worker (Cloudflare Worker): token check, master filtered by quality cap, Range from R2, key endpoint; unit-tested with fake R2 buckets
- [x] Tests: 11 core token/stream tests, providers + worker + transcoder-planning unit tests, e2e playback (player starts, captions only when approved, stream limit 429, resume across sessions, Data Saver 360p, forged/expired/ghost tokens)

### Owner actions for Phase 6

- Cloudflare: create account, R2 buckets (masters, media, keys), deploy the worker (`wrangler deploy` in apps/media-worker), set `wrangler secret put PLAYBACK_JWT_SECRET` to the SAME value as the web app, set `VIDEO_PROVIDER=r2hls` and `MEDIA_WORKER_URL`.
- Install FFmpeg (`winget install Gyan.FFmpeg`) for the transcoder CLI.
- Production requires `PLAYBACK_JWT_SECRET` (no derived fallback).

### Not done in Phase 6 (deliberately)

- Resumable multipart upload UI and the job runner that moves uploads through R2 need a Cloudflare account; the admin panel says so instead of showing a dead button.
- Seek-preview thumbnails are generated by the CLI but the player does not display them yet; audio-track selection and Whisper captions are not wired.
- Music mini-player/queue (music videos play in the normal player).
- Session revocation at the worker (tokens expire after 4 h; the mock route checks the session).

## Phase 7 — Commerce: DONE (mock provider verified end to end; NotchPay written but not yet run against its sandbox)

- [x] Plans and prices per currency/country (integer minor units; XAF/XOF have 0 decimals), pricing page in the viewer's currency (currency + monthly/yearly switchers), refuses to charge placeholder prices in production
- [x] `PaymentProvider` interface with `mock` (signed events, TEST MODE banner, refused in production) and `notchpay` (MTN MoMo / Orange Money; signature check, status mapping and request shape unit-tested with a fake fetch)
- [x] Checkout on the server with the price read from the database, idempotency key per attempt, waiting screen with status polling; access is granted only by a verified webhook (or reconciliation), never by the redirect
- [x] Webhooks: signature first, event stored once per (provider, event id), amount/currency checked, fulfilment in one DB function that only acts on a pending/expired transaction, so duplicates never double-grant
- [x] Reconciliation + maintenance endpoint (`POST /api/billing/maintenance` with `CRON_SECRET`): asks the provider about pending payments older than 10 min, expires after 60 min, moves subscriptions to grace/expired, sends 3-day and 1-day renewal reminders once each
- [x] Subscriptions with grace (3 days), cancel at period end, billing page with history, rentals/purchases (48 h clock starts at first play), voucher redemption (hash lookup, row lock, rate limit, Turnstile)
- [x] Playback uses the real entitlements: plan, rental, purchase, plan stream limit and quality
- [x] Admin (finance): plans/prices editor with "confirmed" flag, transactions with audited refund (revokes access), voucher batches with CSV download (codes shown only once; only hashes stored)
- [x] Tests: core billing rules, provider tests, 10 DB tests (idempotent fulfilment, clients cannot call money functions, vouchers, refunds, maintenance), e2e: pricing en/fr/ar (XAF 0 decimals, EUR 2) + axe, locked -> verified payment -> unlocked, forged/duplicate/wrong-amount webhooks, failed payment, voucher single use, finance refund

### Owner actions for Phase 7

- NotchPay merchant account: sandbox keys into `NOTCHPAY_PUBLIC_KEY`, `NOTCHPAY_PRIVATE_KEY`, `NOTCHPAY_WEBHOOK_HASH`; point the webhook to `<APP_URL>/api/webhooks/notchpay`; run one sandbox payment per operator (MTN, Orange) and confirm the field names in `packages/providers/src/payment.ts` match the live responses.
- Set real prices in Admin -> Plans and prices and tick "confirmed" (placeholders are refused in production).
- Set `CRON_SECRET` and schedule `POST /api/billing/maintenance` every 10 minutes (Phase 8 adds the workflow).
- Legal review of refund, renewal and tax wording before launch.

### Not done in Phase 7 (deliberately)

- Card / global Merchant of Record provider and regional aggregators (R2). The card option is shown disabled with its reason.
- Provider-side refunds: admin refunds revoke access and audit; the money is returned from the provider dashboard.
- Printable voucher PDF cards (CSV export only); gift subscriptions; Church/Group seats; promo codes.
- Voucher codes use unsalted SHA-256 (40-bit codes); acceptable because a code only grants plan days and redemption is rate limited, but a server-side pepper is a cheap hardening to add in Phase 8.

## Phase 8 — Production readiness: DONE in code (accounts/secrets are owner actions)

- [x] Security headers + CSP (`lib/security-headers.ts`, tested), `no-store` on private APIs, `security.txt`
- [x] Distributed rate limiting (Upstash REST) with in-memory fallback; all call sites awaited
- [x] Sentry/PostHog over fetch with scrubbing; kids never tracked (`@shomer/core` scrub, tested); `/api/health`
- [x] Workflows: security (CodeQL, gitleaks, audit), backup (age → R2, 30 daily + 12 monthly), billing-maintenance, uptime, lighthouse, deploy-staging/production (gated by `DEPLOY_ENABLED`); Dependabot; wrangler envs
- [x] Docs: SECURITY.md (threat model, "AES-128 is not DRM"), OPERATIONS.md (deploy, backup/restore, incidents), LAUNCH.md (R1 checklist)
- Not done: nonce CSP (ADR-0032), voucher hash pepper, client-side Sentry/PostHog, a real restore test and Lighthouse numbers (need accounts/CI), web deploy adapter (OpenNext) — see OPERATIONS.md.

## Phase 9 — Expo Android app: DONE in code (not run on a device)

- [x] `apps/mobile`: Expo SDK 58 + expo-router; secure-store sessions; sign-in; profiles with server-checked PIN to leave Kids; Home/Explore/Kids/Music/My Shomer tabs; title detail with episodes and share; `expo-video` player (PiP, background audio only for music videos, heartbeat, resume, TEST MODE label); push + device registration (adult profiles only); deep links (`shomer://`, App Links config); `EXPO_PUBLIC_STORE_BUILD` hides purchase UI; loading/empty/error/offline states; en/fr/ar strings (`Mobile` namespace); RTL layout
- [x] Server: bearer auth for the playback/device/PIN APIs (ADR-0036), e2e `native.spec.ts`
- [x] `docs/MOBILE_RELEASES.md`, `eas.json` (preview APK, production APK, store AAB)
- Verified: typecheck, lint, `expo export --platform android` bundles; API e2e. NOT verified: running on Android (no SDK here).
- Not done: Continue Watching/My List in the app, downloads (Phase 10), seek thumbnails, subtitle picker UI, signed APK/Play upload (needs owner keystore + accounts).

## Phase 10 — Downloads, recommendations, partner portal, push, regional payments: DONE (with the gaps listed)

- [x] Migration `download_licences` (RLS, one active licence per device+item); pure licence rules in core (tested); `authorizeDownload` reusing `decideAccess`; APIs: `/api/downloads/licences` (+ `/sync`, `/release`), `/api/downloads/file/[id]` (Range supported); DB tests (91) and e2e `native.spec.ts` (licence, file, device binding, renewal, rights revocation, release)
- [x] App: Download buttons (films and episodes), Downloads screen (progress, pause/resume/retry/delete, storage used, Wi-Fi-only toggle, expiry), offline player gated by licence state, licence sync on launch with "removed because…" notice; en/fr/ar strings
- [x] Recommendations v1: `rankSimilar` (core, tested) + explainable "More like this" on the title page
- [x] Follow artists, playlists (web), "Because you watched" rail, "Reset recommendations" (e2e `social.spec.ts`)
- [x] Web Push: `push_subscriptions`, service-worker handlers, `/api/push/*`, delivery from the maintenance cron (needs VAPID keys: `WEB_PUSH_VAPID_PUBLIC_KEY`/`_PRIVATE_KEY`; generate with `npx web-push generate-vapid-keys`); not offered to kids profiles
- [x] Audio-only playback (web toggle + mobile button; transcoder `--audio-only`; rights `allow_audio_only` enforced by the access decision)
- [x] Night-time download scheduling (mobile, runs while the app is open) and signed R2 offline delivery (302 to the worker `/v/<token>/offline.mp4` in production)
- [x] Flutterwave and Paystack adapters with hosted card checkout (unit-tested against the documented webhook signatures only)
- [x] Partner portal behind `features.partner_portal`: `partners`/`partner_submissions` (RLS, guard triggers, DB tests), partner pages `/partner` (submissions, aggregated stats, evidence upload), admin module `/admin/partners` (invite, suspend, review, create draft title); e2e `partner.spec.ts`
- [x] CinetPay adapter (hosted checkout, x-token HMAC webhook, status re-check; unit-tested only, never run against its sandbox)
- [x] Partner master upload: browser-to-storage via server-issued signed upload URL into the private `partner-masters` bucket (MP4/MOV/MKV, 5 GB cap in the bucket; the project-wide Supabase upload limit may be lower), ownership checked server-side, staff download via short-lived signed URL; e2e uploads a real file
- [x] Music queue and mini-player (web): persistent audio-only queue across navigation, shuffle, repeat off/all/one, Media Session lock-screen controls, "Play all"/"Shuffle"/"Add to queue" on playlists and music titles; each track starts a normal playback session so rights/plan/concurrency are enforced per track
- [x] Mobile music queue and mini-player: in-memory queue (cleared when the profile changes), background audio and lock-screen controls via expo-video, shuffle/repeat, Play all on the Music tab, add-to-queue on music titles; opening a video pauses it. Type-checked, linted and bundled only; never run on a device.
- Still not built or verified: push/offline/payment adapters verified against real services, any run of the Android app on a device, Phase 11

## Phase 11 — R3: iOS, DRM, live events, casting, recommendations v2: BUILT, NOT VERIFIED ON REAL SERVICES

- [x] DRM plumbing: `titles.drm_required` (admin toggle), vendor-neutral `GenericDrmProvider` (Widevine/PlayReady/FairPlay licence URLs + HS256 licence token, unit-tested), `MockDrmProvider` (TEST MODE, outside production only). Fails closed: a DRM title is never served in production without a configured provider (503 `DRM_UNAVAILABLE`); protected titles cannot be downloaded (`DRM_NO_OFFLINE`; offline DRM licences are not built). Web (hls.js EME) and mobile (expo-video `drm`) consume the config. NOT verified against any licence server or DRM-packaged content.
- [x] Live events: `live_events` / `live_event_streams` (stream URL hidden from public RLS) / `live_event_reminders` / `live_sessions`; going live requires confirmed rights and a stream (DB trigger); access by status, kids (never), age, plan, shared concurrent-stream limit; web `/live` and `/live/[slug]` (hls.js live player, heartbeat, reminders, replay link), reminder notifications queued by the maintenance job (in-app and Web Push), admin module `/admin/live` (create, stream URL, go live/end/cancel, replay title), mobile Live screen; feature flag `features.live_events`; TEST MODE stream via the bundled clip. No live chat. NOT verified against a real live encoder/provider.
- [x] Casting: web Cast button (Google Cast sender SDK with the default media receiver; native AirPlay picker on Safari), hidden for DRM and audio-only; mobile Chromecast (`react-native-google-cast`) and AirPlay (`VideoAirPlayButton`). Unverified on devices; the stream URL must be publicly reachable by the receiver.
- [x] iOS: Expo iOS config (bundle id, background audio, universal links), EAS iOS profiles, `/.well-known/apple-app-site-association` and `assetlinks.json` routes driven by env; bundles for iOS and Android with `expo export`. No Apple sign-in because the app has no social logins (App Store rule 4.8 not triggered). Never built with Xcode/EAS or run on an iPhone.
- [x] Recommendations v2: "Viewers also watched" from a k-anonymous co-viewing function (≥5 distinct non-kids profiles per pair; DB-tested).
- Not built: offline DRM licences, live chat/moderation, smart-TV app, Apple/Google account setup and store submission (owner).

## Hardening pass (account deletion, seek thumbnails)

- [x] Account deletion job: accounts whose 30-day grace has passed are deleted by the maintenance cron (`lib/account-deletion.ts`). Staff accounts are skipped. Transactions are kept for accounting with `account_id` set to null; an audit row stores only a hash of the id. E2E: `deletion.spec.ts`.
- [x] Seek-preview thumbnails on the web player (WebVTT sprite via `thumbnailsUrl`; the R2 transcoder already produces them).
- [x] Mobile: Continue watching rail on Home (with progress bar) and My List on the Me tab, plus an add/remove button on the title screen (all via RLS, owner only). Typecheck, lint and Android bundle pass; not run on a device.

## Phase 12 — commerce extras, sign-in options, live chat

- [x] Mobile subtitle picker (sidecar WebVTT drawn over the video) and audio-language picker (shown only when the stream has more than one audio track). The web player also gets an audio-language picker. Not tested on a device; the demo media has one audio track.
- [x] Promo codes: percent (max 90%) or fixed amount, optional plan, expiry, redemption cap, once per account. Priced by the database (`quote_promo`), recorded when the payment is confirmed. Admin → Promo codes (audited).
- [x] Gift subscriptions: bought through the normal checkout, payer receives a code (Account → Gifts), redeemed in Account → Billing. A refund voids the gift and cancels the recipient's plan.
- [x] Church / Group plan: seats via invite codes, members follow the owner's period, revoke, sync when the owner renews and in maintenance.
- [x] Printable voucher cards (Admin → Vouchers).
- [x] Google sign-in and phone-code sign-in, both off until the owner enables `auth.google_enabled` / `auth.phone_enabled`. Mobile has phone code only. Needs the providers set up in Supabase; not tested against real Google or SMS.
- [x] Live chat (web + mobile): per-event switch, the server checks the viewer has an open live session, no links, rate limited, staff hide/ban (audited). Polling every 3–4 s, not realtime. No automatic profanity filter.
- Tests: DB tests 14 (promo/gifts/seats) and 15 (live chat); e2e phase12 and livechat.
- Not built: offline DRM licences (needs a DRM vendor), Whisper auto-captions (needs an API key and a cost decision), smart-TV app (separate platform), emailing a gift to the recipient.

## Look and content pass

- [x] Bright theme: light, colourful tokens (web + mobile), animated drifting colour background, animated gradient hero with floating posters and sparkles, glass sticky header, gradient buttons with a shine effect, card lift and image zoom on hover, gradient rail headings. All motion stops under prefers-reduced-motion. Axe contrast passes (kids badge and danger colour were darkened).
- [x] Demo content: `pnpm seed:demo` adds fictional films, a documentary, a teaching, a kids film, four artists and eight music videos, and generates original gradient artwork (poster, backdrop, artist portrait) for every demo title. Idempotent. The title page now shows the poster and backdrop.
- Not built: offline DRM licences, Whisper captions, smart-TV app, emailing gifts (see Phase 12).

## Phase 13 — screen time, support, insights

- [x] Kids screen-time limit: a parent sets a daily limit (30–180 min) on a kids profile. The server refuses to start playback once today's watch time (from playback sessions, UTC day) reaches it, and the heartbeat ends the session mid-stream (player shows a message). A parent sees the kids profile's recent watching on the profile page. Not covered by an automated end-to-end test (only the DB function and the column constraint are tested).
- [x] Support: Account → Help and support (tickets with replies) and Admin → Support (reply, change status). Staff replies are audited by role only through RLS; there is no email notification (no email provider).
- [x] Admin dashboard: accounts, active subscribers, plays and hours watched (30 days), most watched titles, and the searches that found nothing. Figures come from a staff-only SQL function; everything shown is real data.
- [x] "Popular this week" rail on the home page, shown only when at least 3 different non-kids profiles watched a title for 60 s or more. Empty catalogues or new installs simply do not show it.
- [x] Follow a series (title page) and a "New episodes from series you follow" rail (episodes published in the last 30 days).
- [x] Anonymous log of searches with no result (no account, IP or profile stored; throttled).
- Tests: DB test 16 (support, search log, overview, popular, screen-time column); e2e phase13. The demo-seed DB test now checks minimums because `pnpm seed:demo` adds titles.
- Not built: CSV metadata import, partner view/watch-time statistics, email or push notification of support replies. The settings page already shows which providers are configured.

## Phase 14 — CSV import, partner statistics, uploads, rebrand

- [x] Admin → Titles → Import CSV: drag-and-drop a file (≤ 500 rows, ≤ 1 MB), "Check file" saves nothing and reports every problem by line, "Import valid rows" creates draft titles (translation + access rule included) and reports failures per row. Parser and validation live in packages/core with tests. Columns: slug, type, title (required); locale, year, age_rating, free, tagline, synopsis.
- [x] Partner statistics: 7/30/90-day range, plays/hours/viewers, a per-day chart, a per-title table with names and status, and CSV download. Aggregated only; the figures come from partner-checked SQL functions. "By country" is not offered: playback does not record the viewer's country.
- [x] Uploads: partner master upload now has drag and drop, a live progress bar, cancel, retry and file size display (direct to private storage as before). Admin artwork upload has drag and drop, instant preview and client-side type/size checks (the server still validates).
- [x] Rebrand: white page background everywhere, navy → indigo → bright purple gradient for the hero, buttons, chart bars and accents (web, mobile theme, logo, share image, manifest). Tokens in packages/config/tailwind/theme.css. Contrast checks (axe) pass on the pages covered by the e2e suites.
- Tests: core csv-import (7), DB test 17 (partner stats functions), e2e phase14. Demo artwork still uses the earlier multi-colour gradients; re-seeding in the new palette is not done.

## Phase 15 — dark and light mode, brand artwork

- [x] Demo artwork re-seeded in the navy → indigo → purple palette (`pnpm seed:demo -- --refresh-art` replaces the artwork of every demo title and artist, and removes the old files).
- [x] Dark and light mode on the web: a toggle (moon/sun button) in the site header, kids header and admin sidebar. Light is the default; the choice is kept in this browser and applied before first paint, so there is no flash. Same design tokens in both modes (packages/config/tailwind/theme.css), so every page follows. Axe contrast passes in dark mode on home, pricing, explore, sign-in, /fr and /ar.
- [x] Mobile: "Use dark mode / Use light mode" in the Me tab. Styles are created once at start, so the new look applies after the app is closed and reopened (the screen says so). Not run on a device.
- Not done: following the device's light/dark setting automatically (deliberately light by default); dark-mode axe checks on logged-in and admin pages (only the light admin pages are covered).

## Phase 16 — phone layout, app download, secret admin door, upload center

- [x] Phone layout: compact header, app-style bottom tab bar (Home, Explore, Search, My List, Account; hidden on desktop and for Kids profiles), safe-area padding, 16 px form fields, filters in two columns, installed-app behaviour (no rubber-band scroll). Checked for sideways scroll at 320–414 px on the main pages, and in en/fr/ar.
- [x] /download page: Google Play, direct APK (with SHA-256) and App Store links appear only when `NEXT_PUBLIC_PLAY_STORE_URL`, `NEXT_PUBLIC_ANDROID_APK_URL`, `NEXT_PUBLIC_APK_SHA256`, `NEXT_PUBLIC_APP_STORE_URL` are set; otherwise it says the store app is not published yet and offers the installable web app (Add to Home Screen on iPhone, install button on Android/desktop). Linked from the footer.
- [x] Mobile app: tab icons and haptic tap feedback added. The app is already a real Expo/React Native app (native navigation, native video player, downloads, push, Cast/AirPlay). **Building and publishing the Android/iOS installs still needs the owner's accounts** (EAS build, Apple Developer, Google Play) — see docs/MOBILE_RELEASES.md. No store build has been made or run on a device.
- [x] Secret admin door: set `ADMIN_SECRET_PATH` (8–64 letters/digits/-/_). Visiting `/<secret>` sets an 8-hour cookie and opens the admin; without it `/<locale>/admin` answers 404. Verified with a test server. It only hides the door: roles and MFA still protect every page and action.
- [x] Admin: Upload center (bulk drag-and-drop of video/audio up to 5 GB, each file becomes a draft title and goes to the private `staff-masters` bucket with live progress, cancel and retry), dashboard charts (plays and sign-ups, 30 days), quick actions, global search (titles, artists, tickets, accounts), bulk status actions on titles, CSV exports (titles, transactions, tickets).
- Limits: uploaded masters are queued, not transcoded: playback of real uploads needs the media worker and Cloudflare R2 (owner checklist). Titles cannot be published before video, rights and (kids) review are done.
- Tests: e2e phase16 (phone layout, download page, upload, search, bulk, export, permissions); DB tests for admin_daily, bucket privacy and the provider list.

## Phase 17 — security hardening, tablet layout, verification

- [x] Security: patched postcss (two high advisories) via a pnpm override; remaining audit findings are two moderate `minimatch` issues inside the Expo build tooling (not shipped in the app). Admin pages are `no-store` and `noindex`. Rate limits added to the personal-data export, admin CSV exports and partner statistics. New `security_audit()` database function and test: every public table has row-level security and the anonymous role can write nowhere. Route audit: every POST route checks origin/session/role; secrets are only in the gitignored `.env.local`; the service-role client is never imported by client components.
- [x] Tablet and phone layout: the compact header and bottom tab bar now apply up to 1023 px (tablets included); desktop navigation from 1024 px; a search button replaces the search box between 1024 and 1279 px. Explore in the mobile app uses more columns on tablets and in landscape. Test data left over from earlier test runs was removed from the demo catalogue (a stray "test-…" title had shown in the home hero).
- Full verification results are in the section below.
- Still not possible without the owner's accounts: building and publishing the Android/iOS installs (Expo EAS build, Apple Developer, Google Play), real payments, R2/transcoding, DRM, live streaming, Google/SMS sign-in, Web Push.

## Next step

- Owner: complete the setup in docs/LAUNCH.md and docs/MOBILE_RELEASES.md, then verify on a real device and with real R2/NotchPay. Remaining work is verification with real services and devices (see each section) and owner account setup.

## How to see it working

- `pnpm install`
- `pnpm dev` then open http://localhost:3000/en, /fr and /ar (Arabic is right-to-left)
- `pnpm lint && pnpm typecheck && pnpm test && pnpm build`
- Design system: open http://localhost:3000/en/dev/ui, /ar/dev/ui, /zh-Hans/dev/ui; `pnpm test:e2e` (set `PW_CHANNEL=msedge` locally to reuse an installed browser)
- Database: `pnpm db:reset:dev` (rebuild dev DB + seed), then `pnpm db:test` (all RLS/trigger tests), `pnpm db:types`
- Demo data check: anonymous API call `GET {SUPABASE_URL}/rest/v1/titles?select=slug&status=eq.published` with the anon key returns the 18 demo titles

### Phase 17 verification results

- `pnpm format:check`, `lint`, `typecheck`, `test` and `build` pass. DB tests: 129 of 130 on the full run; the one miss (12-partners, aggregated stats) passed when rerun alone, so it was a parallel-run flake.
- Playwright: the full run hit network time-outs against the hosted dev database, so the failing specs were rerun on a clean `.next`. Admin, commerce, phase13, phase14, phase16 and public specs pass.
- Found and fixed: with `ADMIN_SECRET_PATH` set in `.env.local`, the e2e server returned 404 for every admin page. `playwright.config.ts` now blanks it for the test server only.
- Not verified: anything on a real phone or tablet, native Android/iOS builds, payments, DRM, live, Google sign-in, SMS and Web Push against real services.

### Phase 17b — install buttons on the landing page

- `GetTheApp` adds "Install on Android" and "Install on iPhone / iPad" to the landing hero and the top of `/download`. A published Play Store, APK or App Store link opens directly. Without one, Android fires the browser's install prompt and iOS shows the Safari "Add to Home Screen" steps. Once installed, it shows "installed" instead.
- Installed (standalone) mode hides install prompts and uses native-style touch behaviour. e2e `get-app.spec.ts` covers it.

### Phase 17c — upload to R2 and automatic conversion

- Staff uploads go straight from the browser to the private R2 `masters` bucket with a one-hour signed URL (`lib/r2.ts`; falls back to Supabase Storage when R2 is not configured). Completing an upload queues a `video_jobs` row.
- `services/transcoder/src/runner.ts` (run `pnpm --filter @shomer/transcoder start`, or `run once`) claims jobs, downloads the master, runs FFmpeg (`apps/media-worker/src/transcode.ts`), uploads HLS to the R2 `media` bucket under `assets/<id>/` and marks the asset ready. Audio files are converted audio-only.
- Verified live: an 8 s test clip uploaded with a signed URL, converted, and served through the deployed media worker (master, variant, segment and thumbnails all 200, correct CORS). Test data was removed afterwards.
- Not verified: the browser upload through the admin screen against R2 (the e2e server uses Supabase Storage), AES-128 encryption (off by default), large files, and the worker's production origin.
- Owner steps: R2 CORS on `shomer-masters` must list the site's origin (done for localhost 3000-3004 with `wrangler r2 bucket cors set`); add the production origin when deploying.

### Phase 18 — rebrand to Shomerr, admin email 2FA, upload fix

- Visible brand is now **Shomerr** (site shomerr.site). Internal identifiers (`@shomer/*` packages, cookies, storage keys, bucket names) keep the old spelling on purpose.
- Admin email second factor: with `ADMIN_EMAIL_2FA=true` every admin page and `/api/admin/*` route needs a 6-digit code emailed to the admin (table `admin_email_codes`, 10-minute codes, 5 tries, 8-hour verified cookie). Needs `RESEND_API_KEY`; without it the admin sees "email not set up" (fail closed).
- Fixed: the Content-Security-Policy blocked browser uploads to R2 (`connect-src`). A real browser upload (Playwright, real R2, real converter) now goes queued → converted → ready.
- Fixed: the `security_audit` migration had never been applied remotely; it now drops and recreates the function.

### Phase 19 — video management on the title page, queue health, real playback verified

- Title page → Video: upload a film or an episode directly (R2 signed URL, any series episode), see status, duration, file name, size and errors; retry a failed conversion; delete a video (also removes its R2 files; refused while the title is published). Upload API accepts `episodeId`.
- Admin dashboard shows the conversion queue (waiting / converting / failed) and warns when the oldest upload has waited 10+ minutes (converter off).
- Verified with real services (opt-in specs, `REAL_UPLOAD=1`): browser upload → R2 → converter → ready → delete; and a converted film playing in the real web player through the deployed media worker (hls.js, currentTime advancing). Test objects are cleaned by the specs.
- Media worker also allows `http://localhost:3100` (the e2e port).

### Phase 20 — poster frames, admin reports, native-style phone and tablet chrome

- Converter: when a film has no artwork, one frame (10% in) becomes a draft poster (2:3 crop) and backdrop (16:9) as WebP variants (never overwrites editor artwork; failures never fail the conversion).
- Admin → Reports (super admin, finance, analyst): revenue per day, by type and by provider, refunds, subscribers per plan, new accounts and subscriptions, plays by content type, top titles, catalogue by status; period switcher (7/30/90/365 days) and a revenue CSV. One security-definer RPC (`admin_report`).
- Phones and tablets: back bar with the page title on inner pages (the site header is hidden there), pull-to-refresh, page fade-in, skeleton screens on explore/search/my list/account, press feedback, tab bar active marker and haptic tick (Android), pinned full-width Play button on title pages, status-bar colour follows the theme.
- Learned: a route-level `loading.tsx` makes unknown titles answer 200 instead of 404, so skeletons are only used on routes that never 404.
- Tests: e2e `native-feel` (phone chrome, pinned play, desktop unaffected) and `phase19` (reports, role refusal, CSV).

## Phase 21 — Report and download polish

- `admin_engagement(p_days)` RPC (DAU/WAU/MAU, viewers, plays, avg session, 8-week retention cohorts, revenue by title; super_admin/finance/analyst only). Reports page shows engagement cards, revenue by title and retention table (en/fr/ar). DB test `19-admin-reports`, e2e `phase19`.
- Offline download path verified against real R2 via the deployed media worker: a freshly converted clip served `offline.mp4` with `Range: bytes=0-1023` → 206 + Content-Range. Worker fixed to support suffix ranges (`bytes=-N`) and send Content-Length on full responses; redeployed.
- Not verified: the Expo offline-download UI on a physical device.

## Phase 22 — Quiet hours and push preferences

- Account page: per-category Push switch plus a quiet-hours window (From/To, wraps midnight) saved on `notification_prefs`; the browser's time zone is stored on `profiles.timezone` (migration `quiet_hours_timezone`).
- `isQuietHour` / `hourInZone` in `packages/core` (tested). The maintenance push job holds notifications back during quiet hours and sends them on a later run while they are still unread and under 6 hours old. Strings in en/fr/ar.
- E2E `account.spec.ts` covers saving the window. The Kids-mode test in that file timed out once under dev-server load (unrelated redirect wait); not changed.

## Phase 23 — Netflix-style ratings, Top 10, New & Popular

- Ratings: `title_ratings` table (RLS: owner only; values -1 dislike, 1 like, 2 love), three round buttons on the title page (`aria-pressed`, tap again to clear). DB test `20-title-ratings`, e2e `phase23`.
- Home "Top 10 this week" ranked rail (rank badge on each card) built from the existing popularity function; `/new` page "New & Popular" (Top 10, new episodes from followed series, just added) linked in the header. en/fr/ar.
- Not done: ratings do not yet feed recommendations; "Acadexxa" integration was not built (no specification available in this repo).

## Phase 24 — Cinematic UI upgrade

- Signed-in home opens with a full-bleed Billboard (featured title backdrop, Play / More info); signed-out visitors keep the brand hero. Cards get a hover/focus gradient with a play button. Titles a profile marks "Not for me" are hidden from its personalised home rails (popular, because-you-watched, new episodes).
- E2E: phase23 and public specs pass. Billboard needs uploaded backdrop/poster artwork, so it only shows once titles have artwork (the auto poster frames provide it for converted films); not screenshot-reviewed on a real signed-in catalogue.

## Phase 25 — Rails and title page polish

- Rails: room for the hover lift (no clipping), soft edge fade, thin scrollbar, snap scrolling, wider cards on large screens. Title page header shows the backdrop sharper with a bottom-up fade on phones. Player already had speed, PiP, fullscreen and keyboard shortcuts (unchanged). Public and native-feel e2e pass.

## Phase 26 — Viewing activity

- `/history` (Netflix-style "Viewing activity"): one line per watched title with date and minutes, a Hide button that removes that title's history for the active profile (so it stops shaping recommendations), linked from the account page. en/fr/ar. E2E `phase26`.

## Phase 27 — Dark cinema theme as default

- Dark "cinema black" palette (near-black background, charcoal surfaces, violet accent kept) is now the default for new visitors; the header toggle switches to light and the choice is remembered (`shomer-theme`). Theme colour / manifest background follow. Glassy header, quieter glow, violet ring on card hover.
- My List shows a "Titles you liked" rail from ratings. E2E: theme (default dark, toggle, axe in dark on 6 pages), phase23, public, native-feel, gallery pass.
- Open: `commerce.spec` "failed payment can be retried" failed at the sign-in step in two runs (Supabase slowness from this machine; other commerce tests pass). Not verified on a fast connection.

## Phase 28 — Responsiveness and native mobile behaviour

- Audited 12 pages at 320/375/768 px: no horizontal overflow except the Arabic header at 320 px (fixed: tighter sign-up button padding below 360 px). Logo link now at least 44 px wide; on touch devices text links get a 44 px hit area without changing layout.
- Native-style: swipe in from the leading screen edge goes back (RTL-aware, with a light vibration); a site-wide offline banner (it existed only in the UI gallery before) shows on every page. E2E `phase28`.
- Not verified on real phones; touch hit areas were checked by CSS reasoning, not measured with a coarse pointer.

## Phase 29 — Search experience

- Search page with no query now shows quick category chips and a "Popular this week" rail (was a single sentence); recent searches are remembered in this browser only (localStorage, never sent to the server) with a Clear button. en/fr/ar. E2E `phase29`.

## Phase 30 — Publishing checklist

- Admin title page: a "Ready to publish?" checklist in the Publishing panel (converted video, approved rights, kids review for kids titles = required; English synopsis, poster, backdrop, genre = recommended), with text for screen readers. en/fr/ar; asserted in `admin.spec`.

## Phase 31 — Resend domain verification guide

- `docs/RESEND_DOMAIN.md`: step-by-step for verifying shomerr.site in Resend, sending-only API key, and Supabase custom SMTP. The admin 2FA mailer now retries with Resend's sandbox sender if the configured sender fails (unverified domain), so the admin is never locked out. Verification itself needs the owner's Resend and DNS accounts (the app's key is send-only, so it cannot create domains).

## Phase 32 — Email-code sign-up and sign-in

- Sign-in and sign-up are now one step: enter an email, receive a 6-digit code (Resend, `no-reply@shomerr.site`, domain verified), enter it → signed in; a new address gets an account on the spot (confirmed email). No dependence on Supabase's rate-limited built-in mailer. Codes: hashed, 10-minute life, 5 tries, one per 30 s per address, per-IP/per-address rate limits, Turnstile when enabled; the answer never reveals whether an address had an account. Table `login_email_codes` (RLS on, no client access). Password sign-in stays at `/sign-in?mode=password` (and Google/phone when enabled). en/fr/ar.
- E2E `phase32` sends a real email through Resend to Resend's test inbox (`delivered+…@resend.dev`), swaps in a known code hash, and checks wrong code → refused, right code → signed in. Existing auth specs updated to the password mode URLs.
- Still on Supabase's mailer: password reset and password-sign-up confirmation (set custom SMTP in Supabase to move them to Resend). A user who forgets a password can sign in with a code instead and set a new password in Account.

## Phase 33 — Sign-up with email confirmation code, community, guest limits, traffic statistics

- Sign-up: email + password → "Validate" → 6-digit code emailed (Resend) → paste it → account confirmed and signed in (the password also works for later password sign-ins). Returning visitors can sign in by email code or by password. A still-unconfirmed account can only be claimed by whoever proves the email with the code; a confirmed account's password is never changed by sign-up. DB helper `auth_user_state` (service role only).
- Community: discussion on every title (public to read; signed-in non-Kids profiles can post, like, delete their own; content/super admins can delete any; no links, 10 posts/hour). Ratings (dislike/like/love) stay. Table `title_comments`/`comment_likes` (RLS), public read through `title_comments_list` (no account ids). Guests see everything but get "sign in" prompts instead of rating/commenting; `/watch` and downloads already refuse guests (verified in e2e).
- Statistics: `/admin/traffic` (super admin, content admin, analyst, finance): visitors, guests vs signed-in, registered/new users, page views, title clicks, streams, people streaming, downloads, comments, ratings, daily charts, top pages and titles. Anonymous collection via `/api/track` (random browser id, no IP/user agent stored; respects Do-Not-Track; bots and staff pages skipped). DB tests `21-community-traffic`; e2e `phase32`, `phase33`.
- Not built: live chat on regular titles (the existing live chat stays for live events; title discussion is the "chat"), comment moderation queue/report button, download counts for the web (downloads exist only in the mobile app, counted from licences).

## Fix — production sign-up "We could not send the email"

- Cause: the production `RESEND_API_KEY` on Vercel was not the working key (the local key sent fine). Re-set `RESEND_API_KEY` and `EMAIL_FROM` from the owner's key, redeployed, and confirmed on the live site that sign-up reaches the code step. The mailer now logs Resend's status/message on failure (never the key) so this is visible in Vercel logs next time.

## Phase 34 — Faster, branded sign-in emails; admin clean-up

- Speed: Vercel functions now run in `fra1` (same region as the Supabase project, `eu-central-1`; they ran in the US before, which added ~100 ms to every database call); creating and checking a login code are one database call each (`create_login_code`, `check_login_code`, atomic).
- Branded emails: HTML + plain-text template (gradient header with the flame logo and SHOMERR wordmark, six large digit tiles, expiry note, footer; en/fr/ar with RTL) used for sign-in/sign-up codes and the admin 2FA code.
- Admin: audited all 23 admin pages as a super admin (no errors); dashboard now shows 7-day visitors, guests, page views, title clicks, streams and downloads with a Traffic quick link. Removed leftover test data from the live database (87 `@example.com` test accounts, two Real-Upload drafts, and the published "E2E Paid Film" that was visible to the public); only the two real accounts remain. Note: the database test suite and e2e suites run against this same project and can leave such rows behind when interrupted.
- Found while verifying on the live site: a client component on the code page (auto-submit field) made the browser hard-reload the sign-up page instead of showing the code step after the server action redirect (reproduced with `next start`; plain server-rendered field works, and so does no-JS). The auto-submit field was removed. Lesson: after any change to sign-in/sign-up pages, test against a production build (`next build && next start`) — the dev server hides this.

## Phase 35 — Native app feel on phones and tablets (web app) + app updates

- Short screens: below 1024 px the title page and the account page become app-style tabs (title: Episodes/Details/Discussion/More like this; account: Profile/Alerts/Security/Plan & data) with a sticky pill bar; desktop still shows everything, and without JavaScript everything stays visible (`SectionTabs`, `data-tabpane`). The footer collapses to one "About & legal" row on phones/tablets (the tab bar no longer covers it).
- Bottom tab bar restyled (glass, pill highlight on the active tab, larger targets, up to tablet width). Header: notification bell with unread count on every screen size; My List link moved to the tab bar on phones.
- Notifications: inbox grouped Today/Earlier, unread dots, tapping opens the title; staff publishing a title now creates a "New on Shomerr: …" notification for every account (`notify_new_title`, service role only; honours the in-app Announcements preference) and push for subscribers (pref-aware). Web manifest shortcuts: Search, My List, Notifications.
- Push to the Expo app: server now sends through Expo's push service to registered device tokens (it only stored them before); the app shows foreground pushes, creates the Android channel, opens the title when a push is tapped, and shows an unread badge on the Me tab. New Notifications screen, settings-style Me tab (grouped rows), dark theme default like the website.
- E2E `phase35` (phone viewport tabs/footer, desktop shows all, unread badge → inbox → title, account tabs, function not callable by members).
- Not verified: the Expo app was only typechecked (no device/emulator here, and store builds need EAS); real pushes to phones need the VAPID keys (web) and an EAS project id (app).

## Phase 36 — Mobile behaviour upgrade

- Found by auditing 8 pages at 390 px: the phone **Search tab had no search box** (the header box only exists from 1280 px up) → the search page now has its own sticky rounded search field below that width (auto-focused when empty). Rail arrow buttons squashed the "See all" link into three lines → arrows now only for mouse/keyboard (touch swipes), "See all" no longer wraps. FAQ rows were 24 px tall → 44 px.
- Shorter screens: in the installed app (standalone) the marketing sections (benefits, install, FAQ) are hidden; in the browser the benefits became a swipeable strip; tighter spacing between rails on phones.
- Tab bar: tapping the tab you are on scrolls to top; it steps aside while the on-screen keyboard is open. Touch press feedback (cards dip, buttons fade), momentum rails.
- Player on touch screens: tap = play/pause, double-tap left/right side = −10 s/+10 s (repeat taps add up, small vibration), full screen asks the phone for landscape and releases it on exit. (Code is typechecked; not exercised in a browser test — needs a playable video and a real touch device.)
- Expo app: pull-to-refresh on Home and Explore (keeps the screen while refreshing; never reuses another profile's results), featured Billboard at the top of Home, press feedback/ripple on posters and buttons, keyboard dismiss on scroll in Explore.
- E2E `phase36` (phone: no rail arrows/no squashed links/44 px FAQ rows/axe; tab bar hides with keyboard and scrolls to top; desktop keeps arrows).

## Phase 37 — Guest-first app, security pass, livelier UI

- Expo app opens on the catalogue for everyone (no login screen). Sign-in is asked only when a visitor tries to stream, download, save to My List (title screen prompts with a "Sign in / Not now" dialog; watch/live/downloads redirect to sign-in as a safety net; the server already enforces this). Sign-in screen has "Continue as guest"; after signing in and picking a profile the app returns to where the visitor was. Me tab shows a join card for guests.
- Security review: dependency audit (production) shows only 2 moderate advisories in Expo's build tooling (not shipped). Hardened `safeNext` (control characters such as tab/newline, which browsers strip, could turn `/\t/host` into `//host`). Rate limits were per serverless instance unless Redis is set → now a shared Postgres window (`rate_limit_hit`, service role only, table `rate_limits` RLS on, no client access); order: Redis → Postgres → in-memory. DB test `22-rate-limits`.
- Livelier UI: sections below the fold glide in on scroll (respects reduced motion), the chosen reaction pops. Cameroon-minded: WhatsApp share button on desktop (phones use the native share sheet), and the player starts light (cap 480p) on slow/metered networks (`saveData`, 2G/3G).
- Not done / open question for the owner: a "LinkedIn-style platform for locals in Cameroon" with courses, jobs and opportunities is a different product from Shomerr's streaming spec (and the owner earlier asked to drop the Acadexxa idea); not built without confirmation.

## Phase 38 — Social and local Shomerr, new bottom bar

- Bottom bar (web, phones and tablets): Home · Explore · Community · My List · My Shomerr (Search moved to a header icon on phones/tablets; the Search page itself is unchanged). The bar slides away while scrolling down and returns on scroll up.
- Community wall (`/community`, also a tab): testimonies, prayer requests, recommendations (optionally about a title) and questions; public to read, signed-in non-Kids profiles can post/react/delete their own (staff can delete any); no links, 10 posts/hour (app + database trigger `guard_community_post`, so the mobile app gets the same protection). Also shows "Latest discussions" (recent title comments across non-Kids titles). Tables `community_posts`, `post_likes` (RLS; public read only through `community_feed`, no account ids). DB test `23`, e2e `phase37`.
- Local: `/api/track` now stores a coarse two-letter country from the hosting edge (`x-vercel-ip-country`; never IP or city); home and Community show "Popular in <country>" once at least 3 titles have clicks from ≥2 distinct visitors there (`popular_in_country`), otherwise the global Top 10 as before.
- Expo app: tabs are now Home · Explore · Community · Downloads · Me (Kids/Music reachable from shortcut chips on Home, Kids profiles still get Home · Kids · Me). New Community screen (post/like/delete, gated by sign-in), Downloads is a tab (guests see a sign-in prompt; progress bars, delete all).
- Downloads on the web are still not offered (offline files and licences exist only in the app); unchanged.
- Not verified: Expo screens are type-checked only; "Popular in <country>" needs real traffic from a country to appear.
- Not built: report/flag button and moderation queue for posts (staff can delete only).

## Fix — admin upload "Failed" with no reason

- Cause (from Vercel logs): the admin tab was left open past the 8 h admin gate / emailed-2FA session; `POST /api/admin/upload/start` returned 403 FORBIDDEN while the page still looked signed in. R2 CORS/CSP verified fine.
- `UploadCenter` now tells the cause apart (session expired, start failed, file could not reach storage, could not register, offline) and shows it in en/fr/ar; rows stay retryable.

## Easy publishing (no rights approval, no conversion)

- Migration `relax_publishing`: publishing no longer needs an approved rights record or dual control; a film needs only a `ready` main video. Kids-safe titles still need the kids review. `run_maintenance` no longer unpublishes titles for missing rights. New `video_assets.delivery` (`hls` | `direct`).
- Upload `complete` marks the uploaded original `ready` + `direct` (no queue, no transcoder). Playback gives the browser a 6 h signed R2 link to the original (`media-src` allows R2); titles with no approved/blocked rights record stream and download worldwide, a blocked record still denies.
- Upload center: "publish as soon as uploaded" switch (default on) and a per-row Publish button (`/api/admin/upload/publish`). Title page: rights is now optional in the checklist; the dual-control override form is gone.
- Trade-off: originals are served as is (no quality ladder, no DRM/encryption, no Data Saver cap); MP4 H.264/AAC is the safe format. The transcoder and the HLS path remain for later.

## Automatic cover images

- Upload center grabs a still from each uploaded video in the browser (skips near-black frames), sends it to `/api/admin/upload/cover`, which makes the poster (2:3 smart crop) and backdrop (16:9) only where the title has none. An image uploaded by an admin is never replaced; uploading artwork on the title page still replaces.
- Limits: needs a format the browser can decode (MP4/MOV; MKV varies; audio files get no frame). Titles uploaded before this change have no auto cover.

## Covers for every title + UI polish

- `lib/cover.ts` `ensureCover`: poster + backdrop from a video frame, or a text-free brand placeholder when no frame exists. Publishing (title page, upload center, bulk path via `promoteOriginals`) guarantees a cover; admin images are never replaced. The upload center posts the cover before auto-publishing.
- UI: desktop header no longer wraps (search box only from 2xl, icon below), plural plan strings ("1 profile"), full-width hero buttons on phones, calmer title-page backdrop so text stays readable.

## Download to device (web)

- `GET /api/downloads/web?slug=&l=&e=`: signed-in + profile required (guests go to sign-in, then back), rate limited, then the same access decision as watching (plan/rental/purchase, kids/age, territory) plus the rights' `allow_download` (open when a title has no rights record). No plan download quota, no device registration (those stay for the app's offline licences). DRM titles refuse. On success it redirects to a 10-minute signed R2 link with `Content-Disposition: attachment` and the title as file name. Denials return to the title page with `?dl=<code>` and a translated message.
- Title page: Download button for non-series titles and per-episode Download links; shown only when an uploaded original exists (`delivery = direct`). Titles that only have converted HLS files have no web download.

## Download button in the mobile app

- The Expo title screen already has Download (and per-episode download). It now works for uploaded originals: `issueLicence` uses the same open rule as the web button (`authorizeSave`; no plan quota; 30-day licence), falling back to the plan-based offline rendition for titles without such a file. `/api/downloads/file/[id]?resolve=1` returns the signed storage link as JSON so the app downloads without forwarding its sign-in header to storage. Expo changes are typechecked only (no device run); a new app build is needed to ship them.

## Android build (EAS)

- Expo project `@ztftech/shomer` (projectId in `app.config.ts`), env vars `EXPO_PUBLIC_SUPABASE_URL/ANON_KEY/API_URL` stored in EAS "production". `eas build --platform android --profile production-apk` produces an installable APK (keystore generated and kept by EAS; do not lose the Expo account).
- Build fixes: react-native/react/expo pinned to the versions Expo SDK 58 expects (RN 0.89 broke `MainActivity`), Google Cast SDK pinned to 22.1.0 (23.x needs a newer Kotlin).
- Not tested on a device. Store (AAB) build: profile `production-store`.

## APK download from the landing page

- The Android button now downloads the app: `/api/app/android` redirects to a 10-minute signed link for `ANDROID_APK_KEY` (private R2 object `app/android/shomerr.apk`, saved as Shomerr.apk). Google Play (`NEXT_PUBLIC_PLAY_STORE_URL`) wins when set. `NEXT_PUBLIC_APK_SHA256` is shown on /download. To ship a new version: upload the new APK to the same key and update the SHA-256 env var.
- Play Store bundle: `eas build --platform android --profile production-store` (AAB, `EXPO_PUBLIC_STORE_BUILD=true`: no purchase UI). Same EAS-held signing key as the APK. First Play submission is manual (Play Console app, store listing, content rating, data safety); `eas submit` later needs a Play service-account key.

## Audit and batch 1 (31 December 2026)

- Full inventory of what is missing, by priority: `docs/ROADMAP.md`. Work continues from there, batch by batch.
- Series work end to end: episode video upload (wrong column fixed), publish/unpublish per episode, intro/credits times. A published episode's video cannot be deleted until the episode is unpublished.
- Captions: upload .vtt or .srt per title/episode and language (`toVtt` in core, stored under `captions/` in the private bucket, served by `/api/playback/captions/<token>/<id>` to a live session of that title only). Human uploads go live at once; machine drafts still need approval.
- Community safety (migration `community_safety`): report, block, hide after three reporters, Admin > Moderation (audited). Web and Expo app. Title comments now have the same database guards as wall posts. DB test `24`.
- Password reset sends the 6-digit code through Resend, then opens the new-password page.
- Fixed: the service worker reloaded the page on every first visit (this was also the unexplained reload in Phase 34). Fixed: `account/loading.tsx` made Next drop the redirect after a form on slow connections, so do not add a `loading.tsx` to a route that has server-action forms.
- Submit buttons show a spinner and ignore a second tap.
- E2E `series-safety` (run against `next start` with `E2E_PORT=3004 REAL_UPLOAD=1` for the storage part).
- Not verified: the Expo report/block screen on a device (typechecked only); the next app build must include it before the Play submission.

## Batch 2 of the roadmap (31 December 2026)

- [x] Resumable multipart uploads in the upload center and on title/episode pages (`e2e/resumable-upload.spec.ts`: offline, reload, continue, exact size)
- [x] Scheduled jobs every 5 minutes from the database (`packages/db/tests/25-cron-tickets.test.ts`)
- [x] Nine languages: all viewer screens and the app
- [x] Legal drafts (en, fr, ar) and community guidelines
- [x] Kids profiles excluded from visit statistics
- [x] Android 0.2.0 with report/block and the new languages; version codes now increase with every EAS build

## Batch 3 of the roadmap: catalogue management (31 December 2026)

- [x] Everything in the batch 3 list of `docs/ROADMAP.md`. Migrations `catalogue_management` and `artwork_writers_read`; core `catalogue.ts`; DB test `26`; e2e `catalogue-management` (the trailer test needs `REAL_UPLOAD=1 FFMPEG_BIN=ffmpeg` and real R2)
- Server actions for these screens are in `lib/admin/catalogue-actions.ts`; shared helpers in `lib/admin/action-helpers.ts`
- Rule: a form with a hidden field named `id` must not use submit buttons with a name and value; React loses the value. Name the field `titleId`, `collectionId`… (`lib/form-fields.test.ts` checks it)
- Rule: storage needs a SELECT policy as well as INSERT/UPDATE/DELETE for upsert and remove to work
- On Windows, build from a path with a capital `C:\`; mixed casing bundles Next's modules twice and every page fails
- The Expo app is unchanged: it does not show trailers or "Coming soon" yet

## Batch 4 of the roadmap: playback quality (started 1 January 2027)

- [x] Caption style in the web player: size, colour, background, live sample, reset (core `caption-style.ts`, `CaptionSettings.tsx`, rules in `globals.css`; e2e in `playback.spec.ts`)
- [x] The Full screen button now works on iPhone by using the video's own full screen (not verified on a real iPhone)
- The Expo app is unchanged. Next: where the converter runs is the owner's decision
