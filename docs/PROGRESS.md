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

## Next step

- Phase 7 — Commerce.

## How to see it working

- `pnpm install`
- `pnpm dev` then open http://localhost:3000/en, /fr and /ar (Arabic is right-to-left)
- `pnpm lint && pnpm typecheck && pnpm test && pnpm build`
- Design system: open http://localhost:3000/en/dev/ui, /ar/dev/ui, /zh-Hans/dev/ui; `pnpm test:e2e` (set `PW_CHANNEL=msedge` locally to reuse an installed browser)
- Database: `pnpm db:reset:dev` (rebuild dev DB + seed), then `pnpm db:test` (all RLS/trigger tests), `pnpm db:types`
- Demo data check: anonymous API call `GET {SUPABASE_URL}/rest/v1/titles?select=slug&status=eq.published` with the anon key returns the 18 demo titles
