# SHOMER — Master Build Specification (v2.0)

> **Shomer** (Hebrew: שׁוֹמֵר, *shomer* — "guardian, watchman, sentinel")
> A global Christian streaming platform: films, series, kids cartoons and gospel/worship music videos from Africa and the rest of the world, in many languages.
>
> **Tagline (EN):** *Guarding hearts. Transforming lives.*
> **Tagline (FR):** *Garder les cœurs. Transformer les vies.*
>
> **This file is the single source of truth for the AI coding agents (Claude Code and Cursor).**
> It supersedes the earlier "Parable+ OpenCode Build Specification".
> Spec version: 2.1 (no-Docker edition) · Prepared: December 2026 · Owner: Mega J Technologies

---

## HOW TO USE THIS FILE (for the human owner)

1. Create an empty GitHub repository named `shomer`. Clone it locally.
2. Put this file at the repository root as `SPEC.md`.
3. **Claude Code:** open a terminal in the repo and start with:
   > Read SPEC.md completely. Do Phase 0 only (section 21). Stop when its acceptance criteria pass and report.
4. **Cursor:** open the repo, use Agent mode, and paste the same prompt. After Phase 0, the generated `.cursor/rules/` files keep Cursor aligned automatically.
5. Run **one phase per session**. At the end of each session the agent updates `docs/PROGRESS.md`. Start the next session with:
   > Read SPEC.md and docs/PROGRESS.md. Continue with the next unfinished phase. Follow the acceptance criteria.
6. Use **Claude Code** for heavy work (schema, RLS, video pipeline, payments, refactors, test fixing). Use **Cursor** for UI polish, quick edits and reviewing diffs. Both read the same `CLAUDE.md` / `AGENTS.md` / `.cursor/rules`.
7. Before Phase 6 and Phase 8 you must create the external accounts listed in section 24.

---

# PART A — AGENT OPERATING RULES (non-negotiable)

You are acting as a senior product architect, full-stack engineer, mobile engineer, DevOps engineer and QA engineer. Follow these rules in every session:

1. **Read before writing.** Read `SPEC.md`, `docs/PROGRESS.md` and `docs/DECISIONS.md` at the start of every session. Inspect existing code before changing it. Never overwrite working code you have not read.
2. **One phase at a time.** Work only on the current phase in section 21. Do not start the next phase until every acceptance criterion of the current phase passes.
3. **Keep it runnable.** After every task: `pnpm lint && pnpm typecheck && pnpm test` must pass. After every phase: `pnpm build` must pass.
4. **Log progress.** At the end of every session update `docs/PROGRESS.md` (done / in progress / blocked / next step). Record any architectural choice in `docs/DECISIONS.md` as a short ADR (context, decision, consequences).
5. **No secrets in code.** All keys go in environment variables, validated with Zod at startup. Never commit `.env*` files except `.env.example`.
6. **Database through migrations only.** Every schema change is a new SQL file in `supabase/migrations/`. Never edit an applied migration. Never create tables by hand in the dashboard.
7. **Security in two layers.** Authorisation is checked on the server **and** enforced by Supabase Row Level Security. Hiding a button is not security. Never write `USING (true)` on a sensitive table.
8. **Never fake integrations.** If a service has no credentials, use the provider's **mock adapter**, show a visible "TEST MODE" badge, and document what is missing. Never claim something is connected when it is not.
9. **No dead buttons.** Every visible control works, or is visibly disabled with a reason ("Requires configuration", "Coming soon").
10. **Every screen has states:** loading (skeleton), empty, error with retry, success, offline.
11. **No fabricated data.** No fake user counts, reviews, ratings, awards, cast, partner logos or "popular" lists. Popularity comes only from real platform events.
12. **Licensed content only.** Never scrape, pirate, embed or link to unauthorised media. Seed data is fictional and clearly marked DEMO.
13. **Accessibility and i18n from day one.** No hard-coded UI strings — every string goes through the i18n layer. Use CSS logical properties so RTL works.
14. **Small, typed, tested.** TypeScript strict mode. Zod schemas at every boundary. Business rules live in `packages/core` as pure functions with unit tests.
15. **Ask instead of guessing** when a requirement is ambiguous and a wrong guess would be expensive (schema shape, money, rights). Otherwise pick the simplest option, log it in `DECISIONS.md`, and continue.
16. **Stop and report** if you hit a blocker that needs an external account, a paid plan, or a legal/business decision. Do not invent a workaround that weakens security.
17. **Definition of finished:** a feature is done only when it works end-to-end, has tests, has i18n strings in at least `en` and `fr`, and is documented.

---

# PART B — WHAT CHANGED FROM THE PARABLE+ SPEC (and why)

| # | Area | Parable+ v1 | Shomer v2 | Why |
|---|------|-------------|-----------|-----|
| 1 | Name & scope | Parable+, African focus | **Shomer**, global Christian catalogue (Africa + world), kids cartoons, global music | Owner's new vision |
| 2 | Build method | One giant prompt | Phased plan with acceptance criteria, progress log, agent rule files | AI agents produce shallow results on huge single prompts; phases keep quality high |
| 3 | Scope | Everything in release 1 | **3 releases** (R1 web/PWA MVP → R2 Android + downloads + music → R3 iOS + DRM + scale) | Ship something real early; reduce risk |
| 4 | Video storage | Mux / Cloudflare Stream / Bunny (all paid) | **Free-first pipeline:** Cloudflare R2 (zero egress) + own FFmpeg HLS transcoding + token-checking Cloudflare Worker; adapters for Bunny Stream and Mux when scaling | Lowest possible cost; no vendor lock-in |
| 5 | Mobile | Capacitor web wrapper | **Expo (React Native)** app sharing TypeScript packages | Video apps need real native playback: background audio, lock-screen controls, PiP and downloads work far better natively than in a WebView |
| 6 | Hosting | Vercel | **Cloudflare Workers (OpenNext)** free tier; Vercel Pro as alternative | Vercel's free Hobby plan forbids commercial use |
| 7 | Payments | Stripe / Flutterwave / CinetPay | **Mobile Money first** (NotchPay: MTN + Orange, XAF) + regional adapters (Flutterwave/Paystack/CinetPay) + global cards via a Merchant-of-Record (Paddle/Lemon Squeezy) or Stripe where eligible + **prepaid voucher codes** | Most Cameroonian/African users pay by Mobile Money; vouchers allow cash sales through churches and agents |
| 8 | Languages | EN + FR | **12 UI languages at launch incl. Arabic (RTL) and Chinese**, structure for 30+; translated catalogue metadata; multilingual subtitles with AI-drafted captions (Whisper) reviewed by humans | Owner's global vision |
| 9 | Kids | Optional kids profile | **Shomer Kids**: separate walled space, reviewed kids-safe catalogue, PIN to exit, no tracking/ads/marketing push | Kids cartoons are now a core category; children's privacy rules are strict |
| 10 | Low bandwidth | Mentioned briefly | **Data Saver** mode, 240p rendition, data-use estimates before playing/downloading, Wi-Fi-only downloads, night-time download scheduling (R2) | Mobile data is expensive in target markets |
| 11 | Rights enforcement | Admin workflow only | **Database trigger blocks publishing** without approved, current rights + ready video; **dual control** (rights approver ≠ publisher) | Impossible to bypass from any UI or bug |
| 12 | Entitlements | Scattered rules | One pure `decideAccess()` function in `packages/core`, fully unit-tested, used by web, mobile and API | One source of truth for "can this user watch/download this?" |
| 13 | Account sharing | Not covered | Concurrent-stream limits per plan via playback heartbeats; device management | Protects revenue |
| 14 | Anti-piracy | DRM "where available" | Honest layered approach: signed short-lived tokens, AES-128 HLS encryption, visible user watermark, download expiry; real DRM (Bunny MediaCage / Widevine / FairPlay) in R3 | Realistic protection now, real DRM when revenue justifies it |
| 15 | Creators | Admin uploads only | **Partner Portal** (R2): vetted filmmakers/ministries submit titles with rights evidence, see their view statistics | Grows the catalogue without open uploads |
| 16 | App stores | Not covered | Store billing policy check: in-app purchase rules for digital content on iOS/Google Play must be respected | Avoid app rejection |
| 17 | Backups on free tier | Not covered | Nightly GitHub Action `pg_dump` → private R2 bucket | Supabase free plan has no automatic backups |

---

# 1. PRODUCT VISION AND BRAND

## 1.1 Mission
Shomer is a **guardian** for families and individuals: a safe, high-quality place to watch life-transforming Christian content — films, series, cartoons and music — that strengthens faith and lifts people up. It promotes Christian filmmakers, animators, ministries and gospel artists from Africa and from every continent.

## 1.2 Brand personality
Protective, trustworthy, warm, hopeful, premium, international, family-safe, spiritually grounded, non-denominational (no denomination-specific identity imposed).

## 1.3 Brand identity (the agent must create original assets)
- **Wordmark:** "SHOMER" in a clean geometric sans-serif with generous letter spacing. Latin form for all locales; in Arabic UI show "شومير" beside the logo only if the owner approves (configurable `brand.localizedName` in `app_config`). Default: keep the Latin wordmark everywhere.
- **Symbol:** an original mark combining a **watchtower** or **lamp/flame** (the watchman's light) — simple enough to work as a 48×48 app icon and a monochrome favicon. Deliver SVG + PNG sizes + maskable icons.
- **Palette (dark-first):**
  - `--bg` night navy `#0B1020`, `--surface` `#121A2E`, `--surface-2` `#1A2440`, `--border` `#26314F`
  - `--primary` watchfire amber `#F2A93B`, `--primary-hover` `#FFBE5C`
  - `--accent` dawn gold `#E8C77A`, `--accent-2` olive (hope) `#7FA36B`
  - `--text` `#F4F1EA`, `--text-2` `#B9BCC9`, `--muted` `#7E849A`
  - `--success` `#3FB97F`, `--warning` `#E9B44C`, `--danger` `#E5484D`, `--focus` `#8AB4FF`
  - Shomer Kids sub-theme: lighter, friendlier palette (sky `#6EC1FF`, sun `#FFD45C`, leaf `#7ED28E`) on `#14203A`.
- All text/background pairs must meet WCAG 2.2 AA contrast. Verify with an automated check in tests.
- Do **not** copy Netflix (or any other) branding, layouts or assets.

---

# 2. CONTENT POLICY AND CATALOGUE

## 2.1 Allowed content (Christian only)
| Category | Examples |
|---|---|
| Films | Christian feature films, short films — Africa (Cameroon, Nigeria, Ghana, Kenya, South Africa, DRC…) and worldwide (Americas, Europe, Asia, Middle East, Oceania) |
| Series | Christian TV series with seasons and episodes |
| **Kids** | Christian cartoons, animated Bible stories, children's worship, sing-alongs, kids' series |
| Music | Gospel, worship, praise, choir, hymns, live sessions, acoustic — from Africa and the world |
| Documentaries & teaching | Documentaries, testimonies, faith interviews, ministry programmes |
| Extras | Trailers, teasers, behind-the-scenes for the above |

## 2.2 Not allowed
Secular content; unlicensed or pirated copies; content with unknown rights/territories/dates; open public user uploads (vetted Partner Portal submissions only, after review); content that attacks other faiths or groups.

## 2.3 Rights record (required for every playable item)
Rights holder · contract/authorisation reference · evidence file (private bucket) · permissions (`stream`, `download`, `trailer`, `audio_only`, `kids`) · allowed territories (ISO-3166 list or "worldwide" with exclusions) · start/end dates · languages/subtitles covered · revenue-share terms (optional) · review status · reviewer · notes.
A title **cannot be published** without an approved, currently valid rights record (enforced in the database — section 12.4).

## 2.4 Content classification
Every title has: content type, age rating (Shomer scale: `all`, `7+`, `10+`, `13+`, `16+`), content advisories (e.g., mild violence, intense themes), `is_kids_safe` (requires a separate kids review), countries of origin, original language, available audio languages and subtitles, genres, themes (e.g., forgiveness, family, faith, hope, courage), and Bible references (optional, e.g., "Book of Ruth").

---

# 3. RELEASES AND SCOPE

Build in **three releases**. Do not build R2/R3 features during R1 except where the data model must anticipate them.

### Release 1 — Web + PWA MVP (target: usable public launch)
- Responsive web app + installable PWA (desktop, Android, iOS "Add to Home Screen").
- 12 UI languages incl. Arabic RTL and Chinese (section 8).
- Catalogue: films, series/episodes, kids cartoons, music videos; search; filters; detail pages.
- Accounts, viewer profiles, **Shomer Kids** mode with PIN.
- Streaming with the **R2-HLS** free pipeline (plus mock provider), subtitles, resume, continue watching, My List.
- Admin CMS: content, artwork, translations, video upload/transcode status, rights approval, publishing, audit log.
- Payments: NotchPay Mobile Money (MTN/Orange), voucher codes, mock provider. Plans configurable.
- Email notifications (transactional). In-app notifications.
- Analytics, error monitoring, backups, CI/CD.

### Release 2 — Android app, downloads, music, partners
- Expo app for Android (Play Store + direct APK from the website).
- Offline downloads with expiry and device limits (native app). Limited PWA offline for short music videos only.
- Gospel music experience: queue, shuffle, repeat, background audio, lock-screen controls, playlists.
- Push notifications (Expo push + Web Push).
- Partner Portal for vetted creators.
- Regional payment adapter (Flutterwave or Paystack or CinetPay) + global card adapter.
- Recommendations v1 (explainable rules).

### Release 3 — iOS, DRM, scale
- iOS app (App Store), following Apple digital-goods rules.
- DRM via provider (e.g., Bunny Stream MediaCage, or Widevine/FairPlay through a DRM-capable provider) for premium titles.
- Live worship events (optional), TV/casting (Chromecast/AirPlay), smart-TV web app (optional).
- Advanced recommendations, A/B testing, scale optimisations.

---

# 4. TECHNOLOGY STACK — FREE-FIRST WITH CLEAR UPGRADE PATH

> Free-tier limits below were checked in December 2026. Providers change them; the agent must not depend on exact numbers in code — make limits configurable.

| Layer | Choice (free to start) | Free tier highlights / caveats | Upgrade when |
|---|---|---|---|
| Monorepo | pnpm workspaces + Turborepo | Free | — |
| Web | Next.js 15 (App Router) + TypeScript strict | Free | — |
| UI | Tailwind CSS v4 + shadcn/ui (Radix) + lucide icons | Free, accessible primitives, RTL-capable | — |
| i18n | `next-intl` (web), `i18next` (mobile), ICU messages; translation management with **Tolgee** (open source, self-host or free cloud tier) or Weblate | Free | — |
| Mobile | **Expo SDK (React Native)** + `expo-router`, `expo-video`, `expo-file-system`, `expo-notifications`, `expo-secure-store`, `expo-local-authentication` | EAS Build free tier has limited monthly builds; local builds are free | Many builds per month |
| Auth + DB | **Supabase** (Auth, Postgres, RLS, Edge Functions, pg_cron, Realtime) | Free: 500 MB DB, 1 GB file storage, 5 GB egress, 50k MAU, 50 MB max upload, **projects pause after 7 days of inactivity, no backups** | **Before public launch → Supabase Pro** (no pausing, daily backups) |
| Video storage | **Cloudflare R2** | 10 GB/month free, **zero egress fees**; beyond that ~US$0.015/GB-month | Storage > 10 GB (still very cheap) |
| Video transcoding | **FFmpeg** called from a Node CLI (`services/transcoder`, **no Docker**) — runs on the admin's PC with FFmpeg installed, or in a GitHub Actions job | Free (your compute) | High upload volume → VPS/Fly.io or switch to Bunny Stream (free encoding) |
| Video delivery/auth | **Cloudflare Worker** in front of R2 (token check, playlist rewriting, AES key delivery) | Workers free tier has a daily request cap (each HLS segment = 1 request) | Steady traffic → Workers Paid (~US$5/month) |
| Alt. video provider | **Bunny Stream** adapter | Pay-as-you-go: free encoding, storage from ~$0.01/GB, delivery from ~$0.005/GB, $1/month minimum; token auth; MediaCage DRM (paid) | When you want managed encoding/DRM |
| Alt. video provider | **Mux** adapter | Free plan: ~10 videos, 100k delivery minutes/month — prototype only | Premium analytics/managed workflow |
| Artwork/images | R2 public bucket behind a custom domain + pre-generated WebP/AVIF sizes + BlurHash | Free within R2 tier | — |
| Web hosting | **Cloudflare Workers via `@opennextjs/cloudflare`** | Free tier permits commercial use (verify terms); same network as R2 | Traffic growth → Workers Paid; or Vercel Pro |
| Search | Postgres full-text search (per-language configs) + `pg_trgm` + `unaccent` | Free | Very large catalogue → Meilisearch/Typesense |
| Background jobs | Supabase `pg_cron` + Edge Functions; Cloudflare Cron Triggers | Free | — |
| Rate limiting | Upstash Redis (`@upstash/ratelimit`) | Free tier | — |
| Bot protection | Cloudflare Turnstile on sign-up, sign-in, voucher redeem, contact forms | Free | — |
| Email | Resend (also used as Supabase Auth custom SMTP) + React Email templates | Free tier (limited emails/day) | Volume growth |
| Push | Expo Push Service (native) + Web Push with VAPID (PWA) | Free | — |
| Payments | NotchPay (MTN/Orange MoMo, XAF), mock adapter; R2: Flutterwave/Paystack/CinetPay, Paddle/Lemon Squeezy (MoR) or Stripe | Transaction fees only | — |
| Captions/translation | **Whisper** (open-source; `faster-whisper`) in the media worker for draft captions; LibreTranslate (open source, self-host) or a paid MT API for draft subtitle translation — **always human-reviewed before publish** | Free (own compute) | — |
| Analytics | PostHog (cloud free tier or self-host) — disabled for kids profiles | Free tier | — |
| Errors | Sentry (free developer tier) | Free | — |
| Uptime | Better Stack / UptimeRobot free monitors | Free | — |
| CI/CD | GitHub Actions + Dependabot + CodeQL + gitleaks | Free for public repos; private repos have monthly minute limits | — |
| Testing | Vitest, Testing Library, Playwright, axe-core; database/RLS tests run with Vitest against the hosted **Supabase dev project** (no Docker) | Free | — |

### Realistic cost picture
- **Development:** US$0.
- **Pilot (a few dozen titles, low traffic):** ~US$0–10/month (R2 storage beyond 10 GB, maybe Workers Paid).
- **Public launch:** add Supabase Pro (~US$25/month). Video costs stay low because R2 has no egress fees.
- Storage estimate per 90-minute film with the R1 ladder (240p/360p/480p/720p + audio) ≈ 2.5–3 GB. A 100-title catalogue ≈ 250–300 GB ≈ US$4–5/month on R2.


### No-Docker development model (mandatory)
- **Docker is not used anywhere** — not locally, not in CI, not for the transcoder.
- Database: hosted Supabase projects only. `shomer-dev` = local development + automated tests; `shomer-prod` = production.
- Supabase CLI commands allowed: `supabase login`, `supabase link --project-ref <ref>`, `supabase migration new <name>`, `supabase db push`, `supabase gen types typescript --linked`, `supabase functions deploy`, `supabase secrets set`. Forbidden: `supabase start`, `supabase db diff`, `supabase test db` and anything else that needs Docker.
- `pnpm db:reset:dev`: rebuild the dev database (try `supabase db reset --linked`; if that requires Docker in the installed CLI version, implement `scripts/db-reset-dev.ts` with `pg` that drops app objects, clears migration history, re-applies migrations in order and runs the seed). Refuse to run unless the target URL matches the dev project ref.
- DB tests use unique random test users and clean up after themselves so the shared dev database stays usable.
- Cloudflare Worker development uses `wrangler dev` (no Docker). The transcoder uses a locally installed FFmpeg.

---

# 5. ARCHITECTURE

## 5.1 System diagram
```mermaid
flowchart TB
  subgraph Clients
    WEB[Next.js Web + PWA]
    APP[Expo App Android/iOS]
    ADMIN[Admin CMS /admin]
    PARTNER[Partner Portal]
  end
  subgraph Cloudflare
    HOST[Next.js on Workers OpenNext]
    MEDIA[Media Worker: token check, playlist rewrite, AES keys]
    R2PUB[(R2 public: artwork)]
    R2VID[(R2 private: HLS + masters + offline MP4)]
    TURN[Turnstile]
  end
  subgraph Supabase
    AUTH[Auth]
    DB[(Postgres + RLS)]
    EDGE[Edge Functions + pg_cron]
    STO[(Storage private: rights evidence, avatars)]
  end
  WORKER[Transcode CLI: FFmpeg + Whisper - runs on admin PC or GitHub Actions]
  PAY[Payments: NotchPay / regional / MoR / mock]
  MAIL[Resend]
  PUSH[Expo Push / Web Push]
  OBS[PostHog + Sentry]

  WEB --> HOST
  ADMIN --> HOST
  PARTNER --> HOST
  APP --> HOST
  HOST --> AUTH
  HOST --> DB
  HOST --> STO
  HOST --> PAY
  HOST --> MAIL
  HOST --> PUSH
  WEB -- HLS + token --> MEDIA
  APP -- HLS + token --> MEDIA
  MEDIA --> R2VID
  WEB --> R2PUB
  APP --> R2PUB
  ADMIN -- presigned multipart upload --> R2VID
  WORKER -- polls jobs --> DB
  WORKER -- reads masters, writes HLS --> R2VID
  PAY -- signed webhooks --> HOST
  EDGE --> DB
  HOST --> OBS
  APP --> OBS
```

## 5.2 Video ingest and playback sequence
```mermaid
sequenceDiagram
  participant A as Admin
  participant S as Shomer API
  participant R as R2 (private)
  participant W as Transcode Worker
  participant D as Postgres
  participant V as Viewer
  participant M as Media Worker
  A->>S: Create title (draft) + rights record
  A->>S: Request upload session
  S->>R: Create multipart upload, presign parts
  S-->>A: Presigned part URLs
  A->>R: Upload master (resumable, parallel parts)
  A->>S: Complete upload
  S->>D: insert video_jobs (queued)
  W->>D: claim job (FOR UPDATE SKIP LOCKED)
  W->>R: download master
  W->>W: FFmpeg ladder + AES-128 + thumbnails + Whisper captions
  W->>R: upload HLS, offline MP4, thumbnails, VTT
  W->>D: video_assets.status = ready
  A->>S: Rights Manager approves rights; Content Admin publishes
  D->>D: publish trigger verifies rights + video ready
  V->>S: POST /api/playback/session
  S->>S: decideAccess() + concurrency check
  S-->>V: signed playback token + manifest URL
  V->>M: GET master.m3u8?t=token
  M->>M: verify token, rewrite child URLs with token
  M->>R: stream segments
  V->>S: heartbeat + progress every 15-30s
```

## 5.3 Architecture principles
- **Modular monolith.** Domain modules in `packages/core` (pure logic) + `apps/web/src/server/<domain>` (I/O). No microservices.
- **Provider interfaces** for video, payments, email, push, analytics, translation. Each has a `mock` implementation used in dev/CI.
- **Never expose** service-role keys, payment secrets, signing secrets or webhook secrets to clients.
- **Webhooks:** verify signature → store raw event with unique `(provider, event_id)` → process idempotently → mark processed. Reconciliation cron re-checks pending items.
- **Territory** is decided from the request's network country (`CF-IPCountry` header) combined with the account's billing country — never only from a value the client sends.
- **Clients never decide access.** Web and app ask the server; the server runs `decideAccess()`.

---

# 6. MONOREPO STRUCTURE

```text
shomer/
├── SPEC.md                         # this file
├── CLAUDE.md                       # rules for Claude Code (section 23)
├── AGENTS.md                       # same rules, for Cursor/other agents
├── .cursor/rules/                  # Cursor project rules (*.mdc)
├── apps/
│   ├── web/                        # Next.js (public site, app, /admin, /partner, /api)
│   ├── mobile/                     # Expo app (R2)
│   └── media-worker/               # Cloudflare Worker: playback token check + HLS rewrite + keys
├── services/
│   └── transcoder/                 # Node CLI (no Docker): system FFmpeg, optional Whisper, uploads to R2
├── packages/
│   ├── core/                       # pure domain logic: entitlements, rights, pricing, progress
│   ├── db/                         # generated Supabase types + typed query helpers
│   ├── schemas/                    # Zod schemas shared by web/mobile/worker
│   ├── providers/                  # video/payment/email/push/translation adapters + mocks
│   ├── i18n/                       # message catalogues (ICU JSON) + locale metadata
│   ├── ui/                         # web design-system components
│   └── config/                     # eslint, tsconfig, tailwind preset, prettier
├── supabase/
│   ├── migrations/
│   ├── tests/                      # Vitest DB tests: RLS, triggers (run against hosted dev project)
│   ├── functions/                  # Edge Functions (cron jobs, notifications)
│   ├── seed.sql
│   └── config.toml
├── docs/
│   ├── PROGRESS.md  DECISIONS.md  ARCHITECTURE.md  DATABASE.md  SECURITY.md
│   ├── I18N.md  VIDEO_PIPELINE.md  PAYMENTS.md  DEPLOYMENT.md
│   ├── MOBILE_RELEASES.md  OPERATIONS.md  CONTENT_POLICY.md
├── .github/workflows/
├── .env.example
├── package.json  pnpm-workspace.yaml  turbo.json
└── README.md
```

---

# 7. DESIGN SYSTEM AND UX

## 7.1 Principles
Dark cinematic foundation, warm amber light (the watchman's fire), large hero artwork with strong contrast, generous spacing, restrained motion, `prefers-reduced-motion` respected, consistent type and spacing scales. Light theme only if implemented consistently (optional).

## 7.2 Tokens
CSS variables for colour (section 1.3), radius (`sm 6`, `md 10`, `lg 16`), shadow scale, spacing scale (4-px base), type scale (fluid `clamp()`), focus ring, disabled state, z-index layers, motion durations. Expose them as a Tailwind preset in `packages/config`.

## 7.3 Typography (multi-script)
- Latin/Cyrillic/Greek: **Inter** (or Noto Sans) — variable font.
- Arabic: **Noto Sans Arabic** (or IBM Plex Sans Arabic).
- Chinese (Simplified/Traditional): **Noto Sans SC / TC**, loaded **only** for `zh` locales (they are large).
- Devanagari, Ethiopic, Hebrew, Japanese, Korean: matching Noto families, loaded per locale.
- Use `next/font` with `display: swap` and per-locale subsets. Never ship all CJK fonts to every user.

## 7.4 RTL rules
- Set `<html lang dir>` from the locale. Use Tailwind logical utilities (`ms-*`, `me-*`, `ps-*`, `pe-*`, `start-*`, `end-*`, `text-start`) — **never** `ml-/mr-/left-/right-` for layout.
- Mirror directional icons (chevrons, back arrows) in RTL; **do not** mirror media icons (play, rewind) or the video progress bar direction.
- Carousels scroll in reading direction.
- Playwright visual test for one page in `ar`.

## 7.5 Navigation
- **Desktop:** logo · Home · Films · Series · Kids · Music · Explore · search · My List · notifications · language switcher · profile menu.
- **Mobile web / app:** compact top bar (logo, search, profile) + bottom tabs: Home, Explore, Kids, Music, My Shomer (list, downloads, settings). Safe areas respected; touch targets ≥ 44 px; no hover-only features.

## 7.6 Components (build in `packages/ui`, document in a `/dev/ui` route visible only in development)
Hero banner (rotating, pausable), content rail (keyboard + swipe, lazy), title card (film/series/episode/music/kids variants), badges (New, Featured, Continue, Coming Soon, Kids, Free, Downloadable), search box with suggestions, filter drawer, player shell, episode list, music mini-player, download item, plan card, profile picker, PIN pad, language switcher, data-saver toggle, empty/skeleton/error states, toast, dialog, confirmation dialog, admin data table, admin forms, upload queue, stat cards, TEST MODE badge.

---

# 8. INTERNATIONALISATION (MULTILINGUAL BY DESIGN)

## 8.1 UI languages
| Tier | Locales | When |
|---|---|---|
| **Launch (R1)** | `en`, `fr`, `ar` (RTL), `es`, `pt`, `de`, `ru`, `zh-Hans`, `sw` (Swahili), `hi`, `it`, `zh-Hant` | R1 |
| **Next** | `ko`, `ja`, `tr`, `id`, `am` (Amharic), `ha` (Hausa), `yo` (Yoruba), `ig` (Igbo), `zu` (Zulu), `ln` (Lingala), `he` (RTL), `fa` (RTL), `ur` (RTL), `pl`, `nl`, `uk`, `ro`, `tl` | R2+ |
| Cameroon extras | `pcm` (Cameroonian/Nigerian Pidgin) — content tag first, UI later if translators exist | R2+ |

Adding a language must require **only**: a message file, an entry in `packages/i18n/locales.ts` (code, native name, direction, font family, number/date defaults), and font config. No code changes elsewhere.

## 8.2 Rules
- English (`en`) is the source language. French (`fr`) must be complete for every feature (owner's working languages). Other locales may fall back to English per key, with a CI report of missing keys.
- ICU MessageFormat for plurals/gender/select (Arabic and Russian plural rules differ — never build strings by concatenation).
- Format dates, numbers, durations and currency with `Intl` APIs using the active locale.
- Locale routing: `/{locale}/...` with `next-intl` middleware. Detection order: explicit user choice (cookie + profile) → `Accept-Language` → default `en`. Show `hreflang` alternates and localised `<title>`/OG tags for SEO.
- Each **viewer profile** has its own UI language, preferred audio language and preferred subtitle language.
- Machine-translated UI strings are allowed only as drafts, flagged in Tolgee/Weblate, and must be reviewed by a human speaker before release for `en`, `fr`, `ar`, `es`, `pt`, `zh`. Document the workflow in `docs/I18N.md`.

## 8.3 Catalogue translations
- `title_translations(title_id, locale, title, tagline, synopsis, source: 'original'|'human'|'machine', reviewed_by, reviewed_at)`; same pattern for episodes, collections, genres, artists' bios.
- Display fallback chain: profile locale → `en` → original language.
- Search indexes all translations (section 9.4).

## 8.4 Audio and subtitles
- Titles can have multiple audio tracks (dubs) and subtitle tracks (WebVTT) per language.
- Transcoder runs **Whisper** to draft captions in the original language; optional machine translation drafts into other languages. Drafts are stored with `status = 'draft_machine'` and are **never shown to viewers** until a reviewer approves them in the CMS subtitle editor (simple cue list editor with timestamps).
- Subtitle styling options for viewers: size, background, colour (accessibility).

---

# 9. VIEWER FEATURES

## 9.1 Public landing page (logged out)
Hero with mission ("Shomer — a guardian for your home"), featured trailer (only if trailer rights allow), rails: Films, Series, Kids, Music, From Africa, From Around the World, New. Benefits (watch anywhere, safe kids space, many languages, downloads (R2), Mobile Money). Device/install section (9.12). Pricing (if paid plans enabled, prices in local currency by detected country). FAQ. Footer: About, Contact, Help, Terms, Privacy, Kids Privacy, Content Policy, Rights/Takedown contact, Refund Policy, social links, language switcher. **No fake statistics, reviews or partner logos.**

## 9.2 Home (logged in)
Continue Watching · Because You Watched X (rules-based) · Featured · From Africa · Cameroonian Stories · Around the World · Series · Kids (hidden for adult-only setting? no — shown as entry point) · Gospel & Worship · New Releases · Popular This Week (real data only; hide the rail until enough data exists) · My List · New Episodes from followed series. Every rail respects publication, territory, profile age limit and entitlement (locked items show a lock + "Included in Family plan" style label, never hidden prices).

## 9.3 Explore
Filters: type (Film, Series, Kids, Music Video, Documentary, Teaching), region/country of origin, original language, audio language, subtitle language, genre, theme, age rating, year, duration, access (Free / Subscription / Rental / Purchase), downloadable. Sort: newest, popular (real), A–Z (locale-aware collation), editor's picks. Cursor pagination. Filters encoded in the URL (shareable).

## 9.4 Search
- Searches titles, translations, synopsis, people (cast/director/artist), genres, themes, tags, countries, languages.
- Postgres: generated `tsvector` columns per language config (`simple` for CJK + trigram), `unaccent`, `pg_trgm` for typo tolerance; RPC `search_catalog(q, locale, country, max_age, cursor)`.
- Debounced suggestions (250 ms), recent searches (clearable), no-results page with suggestions; log no-result queries (anonymised) for the admin report.

## 9.5 Detail pages
Artwork, localised title and synopsis, type, year, duration, countries, original language, available audio/subtitles, age rating + advisories, cast/crew/artists (only verified data), genres/themes, Bible references, trailer, Play/Resume, Download (only if permitted and on a capable device), My List, Share (deep link + WhatsApp-friendly OG image), related titles, access requirement. Series: season selector, episode list with progress bars, next episode. Music: artist, song, project/album, featured artists, background-play eligibility, lyrics only if licensed.

## 9.6 Accounts and viewer profiles
- Supabase Auth: email + password, email verification, magic link, password reset, Google sign-in (if configured), Apple sign-in (required on iOS if other social logins exist — R3). Phone OTP is optional and only if an SMS provider is configured (costs money).
- Turnstile on sign-up/sign-in.
- Up to **5 viewer profiles** per account (plan-dependent): name, avatar (from an original avatar set or upload), UI language, audio/subtitle preferences, age limit, autoplay preference, data-saver preference.
- Account page: email, password, devices (sign out remotely), subscription, billing history, data export (JSON), account deletion (with grace period and clear explanation of what is deleted/retained for legal/accounting reasons).

## 9.7 Shomer Kids
- A **Kids profile** opens a separate Kids experience (brighter theme, large artwork, simple navigation, no search of the adult catalogue).
- Only titles with `is_kids_safe = true`, approved kids review, and age rating ≤ the profile's limit appear — enforced in the query layer **and** by `decideAccess()`.
- Leaving Kids mode or opening adult profiles requires the **parental PIN** (4–6 digits, hashed with Argon2/bcrypt, rate-limited, reset via account email).
- No autoplay into non-kids content; no external links; no social sharing; no marketing notifications; **no analytics identifiers or third-party tracking** in kids profiles (only aggregate, anonymous counts).
- Parents can set daily screen-time limits (R2) and see kids' watch history.
- Do not claim that the kids space guarantees suitability; show "reviewed by Shomer editors" wording only when true.

## 9.8 Player (web: `hls.js` + a custom accessible control layer, or Vidstack; native Safari HLS fallback)
Adaptive bitrate HLS · play/pause · seek with thumbnail previews (sprite/VTT) · ±10 s · volume/mute · fullscreen · speed (0.5–2×, not for music videos if rights forbid) · quality menu (Auto, 240p–720p/1080p) · subtitles (with styling) · audio track selection · resume · next episode + autoplay countdown (preference) · skip intro/recap markers · keyboard shortcuts (space, k, j, l, f, m, c, arrows) with an on-screen help dialog · PiP · Media Session API (lock-screen metadata on mobile browsers) · error recovery with retry and a clear message · **Data Saver** caps quality at 360p · shows estimated data use per hour for the chosen quality · **visible watermark** (small, semi-transparent short account ID, moving position periodically) on premium titles · progress heartbeat every 20 s (throttled, also sent on pause/visibilitychange/unload via `sendBeacon`).

## 9.9 Watch progress
`watch_progress(profile_id, title_id, episode_id, position_s, duration_s, completed, updated_at)` — upsert, throttled. Completed when ≥ 92 % or credits marker reached. Continue Watching shows most recent incomplete items; users can remove items. `watch_history` is append-only, used for recommendations, and can be cleared by the user.

## 9.10 Gospel music experience (R1 basics, R2 full)
R1: music section, artist/ministry pages, categories (worship, praise, gospel, choir, hymns, live, acoustic, kids worship), curated playlists, mini-player, queue, shuffle, repeat, recently played, favourites.
R2: background audio and lock-screen controls in the native app; **audio-only mode** (separate audio-only HLS rendition, only when rights allow `audio_only`) — saves a lot of mobile data; user private playlists; follow artists.

## 9.11 Downloads (R2, native app)
- Eligibility via `decideAccess(action = 'download')`: rights allow download, territory allowed, plan includes downloads, device registered, under per-account and per-device limits.
- Server issues a signed, short-lived URL for a dedicated **offline MP4 rendition** (480p default, 720p option) and a **download licence** record with expiry (e.g., 30 days, and 48 h after first play — configurable per title).
- App stores files in its private sandbox (`expo-file-system`), shows progress, pause/resume, retry, cancel, delete, storage used, Wi-Fi-only option, scheduled night downloads.
- When online, the app renews or revokes licences (`POST /api/downloads/licences/sync`). Expired or revoked downloads are deleted and the user is told why.
- **Honesty requirement:** in R2, downloads are protected by app sandboxing and licence expiry, **not** by DRM. Document this in `docs/SECURITY.md`. Real DRM offline licences come in R3.
- PWA/browser: no full-film downloads. Optional offline caching of short music videos only where rights allow, clearly labelled.

## 9.12 Install / PWA
- `manifest.webmanifest` (name "Shomer", short name "Shomer", icons incl. maskable, theme/background colours, `start_url` with locale, `display: standalone`, shortcuts to Kids and Music).
- Service worker (Serwist): app-shell and static asset caching only; **never** cache video segments, playback tokens or private API responses. Update-available prompt with safe reload. Offline page.
- **Install section:** show an Install button **only** when `beforeinstallprompt` fired; otherwise show platform-specific steps (iOS Safari "Share → Add to Home Screen", Android Chrome, desktop Chrome/Edge). Show Play Store / App Store / APK download links and QR codes **only** when their URLs are configured.

## 9.13 Notifications
In-app inbox (Supabase table + Realtime). Email (Resend) for account, security, billing. Push (R2) for new episodes, followed artists, download done, payment issues, announcements. Preferences per category, quiet hours, deduplication key per notification, delivery status stored. Ask for push permission only after explaining the value (soft prompt first). Unsubscribe link in non-essential emails. **No push marketing to kids profiles.**

## 9.14 Recommendations (explainable, no fake AI)
R1/R2 rules: same genre/theme/artist/series, same original language or region, onboarding interests, editorial collections, popularity within region. Each rail states its reason ("Because you watched…"). Controls: clear history, reset recommendations. Do not claim AI unless a real model exists.

---

# 10. MONETISATION AND PAYMENTS

## 10.1 Business models (all configurable in admin; none hard-coded)
Free titles · Subscription (monthly/annual) · Rental (48 h window after first play) · Purchase · Voucher/prepaid codes · Gift subscriptions · Church/Group plans (one payer, N member accounts) · Optional donations to creators (R3, legal review required).

Suggested default plans (owner sets prices):
| Plan | Profiles | Streams at once | Max quality | Downloads | Kids |
|---|---|---|---|---|---|
| Free | 1 | 1 | 480p | No | Free kids titles only |
| Standard | 2 | 1 | 720p | 5 (R2) | Yes |
| Family | 5 | 3 | 1080p | 20 (R2) | Yes + controls |
| Church/Group | per seat | per seat | 1080p | per seat | Yes |

## 10.2 Pricing
- Prices stored per plan **per currency/country** (`plan_prices(plan_id, currency, country nullable, amount_minor)`), enabling regional pricing (e.g., XAF for Cameroon, NGN, KES, USD, EUR).
- Money stored as integer minor units + ISO-4217 code. Note XAF and XOF have **0 decimal places**; use a currency exponent table, never assume 2.

## 10.3 Providers (adapter interface)
```ts
export interface PaymentProvider {
  id: 'notchpay' | 'flutterwave' | 'paystack' | 'cinetpay' | 'paddle' | 'lemonsqueezy' | 'stripe' | 'mock';
  createCheckout(input: CheckoutInput): Promise<CheckoutResult>;      // server only
  verifyWebhook(req: Request): Promise<VerifiedEvent>;                 // signature check
  fetchPayment(reference: string): Promise<ProviderPaymentStatus>;     // reconciliation
  refund?(reference: string, amountMinor?: number): Promise<RefundResult>;
  cancelSubscription?(externalId: string): Promise<void>;
}
```
- **R1:** `notchpay` (MTN Mobile Money + Orange Money in Cameroon, XAF) and `mock`.
- **R2:** one regional aggregator for wider Africa (Flutterwave, Paystack or CinetPay — choose based on the merchant account the owner can open) and one global card option (a Merchant of Record such as Paddle or Lemon Squeezy handles international VAT/sales tax; or Stripe if the business entity is eligible). The agent must not assume eligibility — the owner confirms.
- Mobile Money has no card-style auto-renewal: implement **renewal reminders** (email/push/in-app 3 days and 1 day before expiry) and one-tap "Renew with Mobile Money". Subscriptions are period-based (`current_period_end`), with a grace period (configurable, e.g., 3 days).

## 10.4 Rules
Checkout created on the server · idempotency key per checkout · access granted **only** after a verified webhook or server-side status check (never from a client redirect) · webhook events stored with unique `(provider, event_id)` · states: `pending`, `succeeded`, `failed`, `cancelled`, `refunded`, `disputed`, `expired` · reconciliation cron for `pending` older than 10 min · billing history page · refund via provider where supported, by authorised admins, audited · `mock` provider shows a **TEST MODE** banner and can never create real entitlements in production (startup check: `PAYMENT_PROVIDER=mock` is forbidden when `APP_ENV=production`).

## 10.5 Vouchers
Admin generates batches of single-use codes (e.g., `SHMR-7KQ4-X9TD`, crypto-random, stored hashed), each granting a plan for N days. Batch metadata: distributor (church, agent), price, expiry. Redemption is rate-limited + Turnstile-protected, audited. Export batch as CSV/printable PDF cards. This lets churches and local agents sell access for cash.

## 10.6 App-store rules
- **Google Play / Apple App Store** require their own billing for many digital-content purchases inside apps, with regional exceptions. Before enabling any purchase UI in store builds, the owner must verify the current policies. Default safe approach for store builds: no purchase buttons in the app; users manage subscriptions on the website ("reader app" pattern where allowed). The direct-download Android APK from the website may include Mobile Money checkout.
- Implement a build flag `EXPO_PUBLIC_STORE_BUILD=true` that hides purchase UI.

---

# 11. ADMIN CMS, ROLES, RIGHTS, PARTNERS

## 11.1 Roles (least privilege)
| Role | Can |
|---|---|
| `super_admin` | Everything, incl. role management and configuration. Max 2–3 people. |
| `content_admin` | Create/edit titles, artwork, translations, collections; upload video; **publish** (only when DB rules allow) |
| `rights_manager` | Create/review/**approve** or block rights records; view evidence |
| `kids_reviewer` | Approve `is_kids_safe` for titles |
| `translator` | Edit/review translations and subtitles for assigned locales |
| `support_agent` | View limited account info, subscriptions, transactions (no secrets/full payment data), handle tickets, suspend with reason |
| `finance` | Plans, prices, vouchers, refunds, revenue reports |
| `analyst` | Read-only aggregated reports (no personal viewing data) |
| `partner` (R2) | Own Partner Portal only |

- Only `super_admin` grants roles. No self-promotion (enforced in RLS + server). Every role change is audited.
- **Dual control:** the person who approves a rights record cannot be the same person who publishes the title, unless `super_admin` with an explicit override reason (audited).
- **First admin bootstrap:** a one-time CLI script `pnpm admin:bootstrap --email you@example.com` run with the service-role key locally; it refuses to run if a `super_admin` already exists. No default credentials anywhere.
- Optional: require TOTP MFA (Supabase Auth MFA) for all admin roles — **on by default in production**.

## 11.2 Modules
- **Overview:** users, active subscribers, published counts per type, processing/failed jobs, watch time, top titles, revenue (if enabled), recent admin activity.
- **Content:** CRUD for films, series → seasons → episodes, kids series, music videos, artists, people, collections; statuses `draft → in_review → scheduled → published → unpublished → archived`; scheduling; featured/hero placement; age rating/advisories; territories; access rules; CSV metadata import with validation report.
- **Translations:** per-title translation grid (locale × field) with status badges; subtitle editor; machine-draft generation button (if translation provider configured).
- **Video:** upload (resumable multipart to R2), queue status (`uploading → queued → processing → ready | failed`), logs, retry, replace, preview player, thumbnail picker, intro/credits markers.
- **Rights:** records list with expiry warnings (30/7/1 days), evidence upload to private bucket (signed URL viewing only), approve/block, history.
- **Kids review:** queue of titles flagged for kids, checklist, approve/reject with notes.
- **Users & support:** search, view profiles (not watch history unless support ticket justifies it — audited), suspend/reactivate, tickets.
- **Commerce:** plans, prices per currency, vouchers, transactions, webhook event log, reconciliation, refunds.
- **Editorial:** homepage hero, rail ordering per locale/region, campaigns, curated playlists, release calendar.
- **Audit log:** append-only (`admin_audit_logs`, no UPDATE/DELETE policies), filterable.
- **Settings:** feature flags (`app_config`), enabled locales, enabled providers status (shows which env vars are missing, never their values).

## 11.3 Partner Portal (R2)
Vetted partners (invited by admins) can: create title submissions with metadata and translations, upload masters, upload rights evidence, see processing status, see **aggregated** statistics for their own titles (views, watch time by country) and revenue-share reports if configured. All submissions go through rights review, kids review (if applicable) and content review before publishing. Partners cannot publish.

---

# 12. DATA MODEL (Supabase Postgres)

## 12.1 Conventions
UUID PKs (`gen_random_uuid()`), `timestamptz` UTC, `created_at`/`updated_at` with trigger, snake_case, FKs with explicit `on delete`, indexes on every FK and filter column, enums for statuses, CHECK constraints for invariants, soft delete (`deleted_at`) only for titles/users where needed, JSONB only for truly flexible data (e.g., provider raw payloads).

## 12.2 Enums
```sql
create type app_role as enum ('super_admin','content_admin','rights_manager','kids_reviewer','translator','support_agent','finance','analyst','partner');
create type content_type as enum ('film','series','music_video','kids_film','kids_series','documentary','teaching','short','trailer');
create type content_status as enum ('draft','in_review','scheduled','published','unpublished','archived');
create type rights_status as enum ('pending','approved','blocked','expired');
create type video_status as enum ('awaiting_upload','uploading','queued','processing','ready','failed');
create type age_rating as enum ('all','7','10','13','16');
create type tx_status as enum ('pending','succeeded','failed','cancelled','refunded','disputed','expired');
create type sub_status as enum ('active','grace','expired','cancelled');
create type translation_source as enum ('original','human','machine');
create type access_action as enum ('view_metadata','stream','download','trailer','audio_only');
```

## 12.3 Tables (minimum)
**Identity:** `profiles` (1:1 auth.users: display_name, country, default_locale, status, suspended_reason) · `user_roles` (user_id, role, granted_by, granted_at, revoked_at) · `viewer_profiles` (account_id, name, avatar, is_kids, max_age_rating, ui_locale, audio_locale, subtitle_locale, autoplay, data_saver) · `parental_controls` (account_id, pin_hash, failed_attempts, locked_until, daily_limit_min) · `devices` (account_id, platform, name, push_token, last_seen_at, revoked_at)

**Catalogue:** `titles` (type, slug, original_title, original_locale, year, duration_s, age_rating, advisories[], is_kids_safe, kids_review_status, status, published_at, available_from, available_until, is_free, featured_rank, search tsvector cols) · `title_translations` · `series_seasons` (series_title_id, number) · `episodes` (season_id, number, duration_s, status, intro/credits markers) · `episode_translations` · `artists` · `artist_translations` · `people` · `title_credits` (title_id, person_id/artist_id, role, character, sort) · `genres`/`genre_translations`/`title_genres` · `themes`/`theme_translations`/`title_themes` · `countries` (ISO code, region) · `title_countries` · `languages` (BCP-47) · `title_audio_tracks` · `subtitle_tracks` (title_id/episode_id, locale, status, r2_key, source) · `artwork` (title_id, kind: poster/backdrop/logo/thumb/kids_tile, locale nullable, variants jsonb, blurhash) · `collections`/`collection_translations`/`collection_items` · `bible_references`

**Rights & availability:** `rights_records` (title_id, holder, contract_ref, evidence_path, allow_stream, allow_download, allow_trailer, allow_audio_only, allow_kids, territories_mode ('allow_list'|'worldwide_except'), territories text[], starts_at, ends_at, status, reviewed_by, reviewed_at, revenue_share jsonb) · `access_rules` (title_id, requirement: 'free'|'plan'|'rental'|'purchase', plan_ids[], price refs)

**Video:** `video_assets` (title_id or episode_id — CHECK exactly one, kind: main/trailer/audio_only/offline_mp4, provider, provider_asset_id unique, r2_prefix, status, duration_s, renditions jsonb, key_id, error) · `video_jobs` (asset_id, status, attempts, locked_by, locked_at, logs) · `encryption_keys` (key_id, key_ciphertext — encrypted with a master key held only by the media worker/server; never readable via RLS)

**Activity:** `watch_progress` · `watch_history` · `playback_sessions` (account_id, profile_id, device_id, title/episode, started_at, last_heartbeat_at, ended_at) · `list_items` · `favorites` · `playlists`/`playlist_items` · `follows` · `notifications` · `notification_prefs` · `search_queries_anon` (query hash/text, locale, result_count, day) · `download_licences` (account, device, asset, issued_at, expires_at, first_played_at, revoked_at)

**Commerce:** `plans` · `plan_prices` · `subscriptions` (account_id, plan_id, status, current_period_start/end, provider, external_ref) · `transactions` · `payment_webhook_events` (provider, event_id, payload, processed_at; UNIQUE(provider,event_id)) · `voucher_batches` · `vouchers` (code_hash unique, batch_id, redeemed_by, redeemed_at) · `rentals`/`purchases` · `group_memberships` (R2)

**Operations:** `admin_audit_logs` · `support_tickets` · `app_config` (key, value jsonb, updated_by) · `partners` / `partner_members` / `submissions` (R2)

## 12.4 Critical database rules (implement exactly; test with `pnpm db:test`)
```sql
-- Role helper
create or replace function public.has_role(r app_role) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles ur
                 where ur.user_id = auth.uid() and ur.role = r and ur.revoked_at is null);
$$;

-- Publishing guard: rights + video + kids review
create or replace function public.enforce_title_publish() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'published' and old.status is distinct from 'published' then
    if not exists (
      select 1 from rights_records r
      where r.title_id = new.id and r.status = 'approved' and r.allow_stream
        and r.starts_at <= now() and (r.ends_at is null or r.ends_at > now())
    ) then
      raise exception 'RIGHTS_NOT_APPROVED' using errcode = 'P0001';
    end if;
    if new.type in ('film','music_video','kids_film','documentary','teaching','short')
       and not exists (select 1 from video_assets v
                       where v.title_id = new.id and v.kind = 'main' and v.status = 'ready') then
      raise exception 'VIDEO_NOT_READY' using errcode = 'P0001';
    end if;
    if new.is_kids_safe and new.kids_review_status is distinct from 'approved' then
      raise exception 'KIDS_REVIEW_REQUIRED' using errcode = 'P0001';
    end if;
    new.published_at := coalesce(new.published_at, now());
  end if;
  return new;
end $$;
create trigger trg_title_publish before update on titles
  for each row execute function public.enforce_title_publish();
```
- Equivalent guard for `episodes` (checks the parent series' rights and the episode's own video).
- Dual-control check in the publish server action **and** a trigger: publisher ≠ approver of the active rights record unless override row exists in `admin_audit_logs`.
- `pg_cron` job every 15 min: unpublish titles whose rights expired; expire subscriptions past grace; expire rentals and download licences; reconcile pending payments; send renewal reminders.
- RLS on **every** table. Patterns:
  - Public catalogue tables: `select` allowed to `anon, authenticated` only where `status = 'published'` and within availability window (territory is enforced by the `catalog_*` RPCs that receive the server-determined country — clients can't call them with an arbitrary country because the RPC is only exposed through server routes using a signed claim, or the territory check is repeated in `decideAccess()` before any playback).
  - User tables: `account_id = auth.uid()` (and viewer profile belongs to the account).
  - Admin writes: `has_role('content_admin') or has_role('super_admin')` etc. per table.
  - `rights_records`, `encryption_keys`, `payment_webhook_events`, `transactions` (other users'), `admin_audit_logs`: no anon/auth read except listed roles; `encryption_keys` readable only by service role.
  - `admin_audit_logs`: insert via security-definer function only; no update/delete for anyone.
- DB tests (`pnpm db:test`) prove: anon cannot read drafts; user A cannot read user B's data; non-admin cannot write catalogue; nobody can self-grant roles; publish fails without rights/video/kids review; audit log is immutable.

---

# 13. ENTITLEMENT ENGINE (`packages/core/entitlements`)

One pure, deterministic, exhaustively tested function:
```ts
export type AccessDecision =
  | { allowed: true; maxQuality: Quality; watermark: boolean; licenceTtlHours?: number }
  | { allowed: false; reason:
      | 'NOT_PUBLISHED' | 'OUTSIDE_WINDOW' | 'TERRITORY_BLOCKED' | 'RIGHTS_FORBID_ACTION'
      | 'AGE_RESTRICTED' | 'KIDS_PROFILE_BLOCKED' | 'REQUIRES_PLAN' | 'REQUIRES_RENTAL'
      | 'REQUIRES_PURCHASE' | 'STREAM_LIMIT_REACHED' | 'DOWNLOAD_LIMIT_REACHED'
      | 'DEVICE_NOT_REGISTERED' | 'ACCOUNT_SUSPENDED' | 'STORE_BUILD_PURCHASE_HIDDEN' };

export function decideAccess(input: {
  action: 'view_metadata' | 'stream' | 'download' | 'trailer' | 'audio_only';
  now: Date;
  country: string;                 // server-determined
  title: TitleAccessFacts;         // status, window, rights, access rule, age rating, kidsSafe
  viewer: ViewerFacts | null;      // account status, profile (isKids, maxAge), subscription, rentals, purchases
  usage: UsageFacts;               // active streams, downloads per account/device
  planLimits: PlanLimits;
}): AccessDecision;
```
Every reason maps to a localised, user-friendly message and a call to action (e.g., "Subscribe", "Switch profile", "Not available in your country"). Target **100 % branch coverage** for this module.

---

# 14. API (Next.js Route Handlers; Zod-validated; JSON errors `{ error: { code, message } }`)

Public/catalogue: `GET /api/catalog` · `GET /api/catalog/[slug]` · `GET /api/search` · `GET /api/collections/[slug]` · `GET /api/artists/[slug]`
Playback: `POST /api/playback/session` (returns token + manifest URL + decision) · `POST /api/playback/heartbeat` · `POST /api/playback/end` · `POST /api/watch-progress`
Me: `GET /api/me` · `GET/POST/PATCH /api/me/profiles` · `POST /api/me/profiles/[id]/verify-pin` · `GET/POST/DELETE /api/me/list` · `GET /api/me/subscription` · `GET /api/me/billing` · `GET /api/me/devices` · `DELETE /api/me/devices/[id]` · `POST /api/me/export` · `POST /api/me/delete`
Downloads (R2): `POST /api/downloads/authorize` · `POST /api/downloads/licences/sync`
Payments: `POST /api/payments/checkout` · `POST /api/vouchers/redeem` · `POST /api/webhooks/payments/[provider]`
Admin: `POST /api/admin/uploads/create` · `POST /api/admin/uploads/complete` · `POST /api/admin/titles/[id]/publish` · `POST /api/admin/rights/[id]/approve` · `POST /api/admin/vouchers/batches` · `POST /api/admin/subtitles/[id]/approve` · … (server actions are acceptable for admin forms — choose one approach per area and record it in `DECISIONS.md`)
Internal (worker, HMAC-authenticated): `POST /api/internal/video/jobs/[id]/status`
Health: `GET /api/health` (DB reachable, config status; no secrets)

Rate limits (Upstash): auth 10/min/IP · search 60/min/IP · playback session 20/min/account · voucher redeem 5/10 min/account · PIN verify 5/15 min/profile · downloads authorize 30/hour/device.

---

# 15. VIDEO PIPELINE (`VideoProvider` adapters)

```ts
export interface VideoProvider {
  id: 'r2hls' | 'bunny' | 'mux' | 'mock';
  createUpload(input: { assetId: string; filename: string; sizeBytes: number }): Promise<UploadSession>;
  completeUpload(input: { assetId: string; uploadId: string; parts: Part[] }): Promise<void>;
  getPlayback(input: { assetId: string; claims: PlaybackClaims }): Promise<{ manifestUrl: string; token: string; expiresAt: Date }>;
  getOfflineDownload?(input: { assetId: string; quality: '480p' | '720p'; claims: PlaybackClaims }): Promise<{ url: string; expiresAt: Date }>;
  handleWebhook?(req: Request): Promise<ProviderVideoEvent>;
  deleteAsset(assetId: string): Promise<void>;
}
```

## 15.1 `r2hls` (default, free-first)
**Buckets:** `shomer-masters` (private, lifecycle: move masters to Infrequent Access after 30 days), `shomer-media` (private: `hls/{assetId}/…`, `offline/{assetId}/…`, `subs/…`), `shomer-public` (artwork, behind custom domain, long cache).

**Upload:** server creates an S3 multipart upload on R2 and returns presigned part URLs (parts of 16–64 MB, parallel 3–4, resumable — store `uploadId` + completed parts in `video_assets` so a dropped connection resumes). Validate MIME/extension and size (configurable max, e.g., 20 GB).

**Transcoder (`services/transcoder`, Node CLI, system-installed FFmpeg, optional whisper.cpp or faster-whisper — NO Docker):**
- Polls `video_jobs` via a security-definer RPC `claim_next_video_job(worker_id)` using `FOR UPDATE SKIP LOCKED`; heartbeats; retries with backoff (max 3); writes logs.
- Probes input with `ffprobe`; rejects corrupt files with a clear error.
- Ladder (H.264 High, AAC-LC stereo, 6 s segments, keyframe every 2 s, closed GOP), skip renditions above source resolution:
  | Rendition | Resolution | Video kbps | Audio kbps |
  |---|---|---|---|
  | 240p | 426×240 | 300 | 64 |
  | 360p | 640×360 | 650 | 96 |
  | 480p | 854×480 | 1100 | 96 |
  | 720p | 1280×720 | 2400 | 128 |
  | 1080p (optional, plan-gated) | 1920×1080 | 4500 | 128 |
  | audio-only (music, if allowed) | — | — | 96 |
- HLS VOD with **AES-128** encryption (random key per asset; key stored encrypted in `encryption_keys`; key URI points to the media worker).
- Also produces: thumbnail sprite + WebVTT for seek previews, poster frames, offline MP4 (480p, and 720p optional), Whisper draft captions (VTT) in the detected language.
- Illustrative command (agent must verify and adapt; use `-preset veryfast` by default, `slow` only with an explicit `--quality best` flag):
```bash
ffmpeg -i master.mp4 -filter_complex \
 "[0:v]split=3[a][b][c];[a]scale=-2:240[v240];[b]scale=-2:360[v360];[c]scale=-2:480[v480]" \
 -map "[v240]" -c:v:0 libx264 -b:v:0 300k -maxrate:v:0 350k -bufsize:v:0 600k \
 -map "[v360]" -c:v:1 libx264 -b:v:1 650k -maxrate:v:1 750k -bufsize:v:1 1300k \
 -map "[v480]" -c:v:2 libx264 -b:v:2 1100k -maxrate:v:2 1250k -bufsize:v:2 2200k \
 -map a:0 -map a:0 -map a:0 -c:a aac -b:a 96k -ac 2 \
 -preset veryfast -force_key_frames "expr:gte(t,n_forced*2)" -sc_threshold 0 \
 -f hls -hls_time 6 -hls_playlist_type vod -hls_key_info_file key.info \
 -hls_segment_filename "v%v/seg_%05d.ts" -master_pl_name master.m3u8 \
 -var_stream_map "v:0,a:0 v:1,a:1 v:2,a:2" "v%v/index.m3u8"
```
- Run options documented in `docs/VIDEO_PIPELINE.md`: (a) locally on the admin's Windows PC (`winget install Gyan.FFmpeg`, then `pnpm transcoder:run`), (b) GitHub Actions `workflow_dispatch` job on `ubuntu-latest` (`apt-get install ffmpeg`). Same Node code in both. Whisper is optional: if no Whisper binary is found, skip captions and log a warning.

**Media Worker (`apps/media-worker`, Cloudflare Worker with R2 binding):**
- Playback token: JWT (HS256, `jose`), TTL 4 h, claims `{ sub, sid (playback session), aid (asset), pfx (r2 prefix), q (max quality), wm (watermark id), exp }`.
- `GET /v/{assetId}/master.m3u8?t=…` → verify token + prefix → fetch playlist from R2 → **remove renditions above `q`** → rewrite every child URI to include the token → return with `Cache-Control: private, no-store`.
- Segment requests: verify token, stream from R2 with range support, `Cache-Control: private, max-age=…` (tokens make URLs unique).
- `GET /k/{keyId}?t=…` → verify token **and** that the playback session is active (KV/Durable-Object or a short call to the API) → return the 16-byte key, `no-store`.
- CORS restricted to Shomer origins and the app. Log abuse (many sessions per account) to the API.
- Security honesty: AES-128 HLS stops casual copying and hot-linking; it is **not** DRM. Documented in `docs/SECURITY.md`.

## 15.2 `bunny` and `mux` adapters
Implement the same interface (Bunny: Stream library API, token-authenticated URLs, webhook; Mux: direct uploads, signed playback IDs, webhooks). Selected with `VIDEO_PROVIDER`. Assets record their provider so mixed catalogues work during migrations.

## 15.3 `mock`
Uses a small, **licence-free test video** generated locally with FFmpeg (`testsrc` + tone) committed under 2 MB, or downloaded from a public-domain source documented in the README. Simulates processing delay and failures. Shows TEST MODE badge.

---

# 16. SECURITY AND PRIVACY

- RLS on all tables; service-role key only on the server and in the transcoder.
- Supabase Auth cookies via `@supabase/ssr`; secure, httpOnly, SameSite=Lax; session refresh middleware.
- Zod validation on every input; output encoding by React; no `dangerouslySetInnerHTML` without sanitising (DOMPurify).
- CSRF: same-site cookies + origin check on mutating route handlers.
- CSP (nonce-based), HSTS, X-Content-Type-Options, Referrer-Policy, Permissions-Policy, frame-ancestors none (except player embed route if added later).
- Upload validation: MIME sniffing, size limits, image re-encoding (strips EXIF/metadata).
- Signed, short-lived URLs for uploads, playback, downloads, evidence files.
- Webhook signature verification + idempotency + replay window.
- Admin MFA (TOTP) required in production; admin sessions shorter (e.g., 8 h).
- Audit logs for role changes, publish/unpublish, rights changes, refunds, voucher batches, suspensions, config changes, support access to personal data.
- Secrets scanning (gitleaks), dependency scanning (Dependabot), CodeQL, `pnpm audit` in CI.
- No personal data in logs/analytics events; Sentry `beforeSend` scrubbing.
- **Children's privacy:** kids profiles send no identifiable analytics, no third-party trackers, no ads, no push marketing; parental consent captured at kids-profile creation (account holder confirms they are the parent/guardian).
- **Privacy laws:** design for GDPR (EU users), Cameroon's personal data law, Nigeria NDPA, Kenya DPA, South Africa POPIA and similar: lawful basis, consent for analytics cookies (banner only where required, decline by default), data export, deletion, retention schedule (e.g., playback logs 13 months, webhook payloads 24 months, audit logs 5 years). The owner must get qualified legal advice before launch — the agent produces **draft** policies clearly marked "DRAFT — legal review required".
- Threat model in `docs/SECURITY.md` (account sharing, token leakage, credential stuffing, payment fraud, webhook spoofing, insider misuse, content leaks).

---

# 17. PERFORMANCE, LOW-BANDWIDTH AND RELIABILITY

- Targets on a mid-range Android over 3G/slow 4G: LCP < 2.5 s, INP < 200 ms, CLS < 0.1; initial JS < 200 KB gzip on public pages.
- Server components by default; client components only where interactive.
- Images: pre-sized WebP/AVIF variants (e.g., 160/320/640/1280 widths) + BlurHash placeholders; custom `next/image` loader pointing to R2 variants; lazy-load below the fold.
- Catalogue: cursor pagination, edge caching of public catalogue responses per locale+country (short TTL, `stale-while-revalidate`); never cache private data at the edge.
- Player startup: start at 360p (240p in Data Saver), then ABR.
- **Data Saver** (profile setting, auto-suggested when `navigator.connection.saveData` or slow `effectiveType`): caps quality, disables autoplay previews and hero video, smaller images.
- Show data estimates: "About 300 MB per hour at this quality".
- Retries with exponential backoff for provider calls; circuit-breaker style fallbacks for optional services (analytics/email failure never breaks playback).
- Cron jobs idempotent; health endpoint; uptime monitors on web, API health and media worker.
- **Backups:** nightly GitHub Action runs `supabase db dump` (schema + data), encrypts with `age`, uploads to a private R2 bucket, keeps 30 daily + 12 monthly. Quarterly restore test documented in `docs/OPERATIONS.md`. (Supabase Pro adds managed daily backups.)
- Keep Supabase free-tier projects active only through real usage; **do not** build artificial "keep-alive" traffic for production — upgrade to Pro for launch.

---

# 18. TESTING

- **Unit (Vitest):** `decideAccess()` (100 % branches), rights validity, territory logic, currency formatting incl. 0-decimal currencies, voucher code generation/validation, payment state machine, progress completion logic, locale fallback, RTL helpers.
- **Database (Vitest, `pnpm db:test`, against the hosted Supabase dev project):** every RLS rule in 12.4 tested through the real API with real test users (created via the admin API with random emails, deleted afterwards), plus direct SQL assertions via `pg` for publish triggers, dual control, audit immutability and cron functions.
- **Integration:** payment webhooks (valid/invalid signature, duplicate event, out-of-order events), video job claiming/concurrency, media worker token checks (Miniflare/`wrangler dev`), upload completion.
- **E2E (Playwright):** landing in `en`, `fr`, `ar` (RTL snapshot); sign up/in; create profiles; kids mode + PIN exit; browse/search/filter; detail page; play in mock mode; resume; My List; admin creates draft → cannot publish without rights → rights approved by another user → publish succeeds; voucher redemption; subscription gating with mock provider; PWA manifest + service worker registration; language switch persists.
- **Accessibility:** axe-core checks in Playwright on key pages (0 serious/critical violations).
- **Performance:** Lighthouse CI budget on landing and home.
- **Devices (manual checklist in `docs/OPERATIONS.md`):** desktop Chrome/Firefox/Edge/Safari, Android Chrome (real device), iOS Safari (real iPhone), Expo Android build (R2), iOS build (R3).
- CI never uses production credentials; all providers mocked.

---

# 19. CI/CD, ENVIRONMENTS AND DEPLOYMENT

## 19.1 Git
`main` protected (PR + passing CI required) · feature branches `feat/…`, `fix/…` · Conventional Commits · migrations reviewed in PRs · CODEOWNERS optional.

## 19.2 GitHub Actions
1. `ci.yml` (PRs + main): pnpm install `--frozen-lockfile` → format check → lint → typecheck → unit tests → `supabase db push` to the **dev** project (secrets) → `pnpm db:test` → Playwright (mock providers, against dev project) → build web + media worker. Use a `concurrency` group so only one CI run touches the dev database at a time. No Docker anywhere.
2. `security.yml`: CodeQL, gitleaks, `pnpm audit --prod` (fail on high/critical).
3. `deploy-staging.yml`: on merge to `main` → apply migrations to **staging** Supabase → deploy web + media worker to staging.
4. `deploy-production.yml`: on version tag `v*` with manual approval (GitHub Environment protection) → backup → migrations → deploy.
5. `backup.yml`: nightly DB dump to R2 (section 17).
6. `transcode.yml`: optional `workflow_dispatch` runner for video jobs.
7. `i18n.yml`: missing-key report per locale (warning, not failure, except `en`/`fr`).
8. Mobile (R2/R3): EAS build workflows or documented local builds.

Never run destructive migrations automatically in production; destructive changes require a two-step (expand → migrate data → contract) migration plan.

## 19.3 Environments
Local dev and CI both use the hosted **`shomer-dev`** Supabase project (Supabase free plan allows 2 active projects: `shomer-dev` + `shomer-prod`) with mock providers · Staging: added later via Supabase Pro branching or a third project · Production: `shomer-prod`. Separate credentials for each. **No Docker anywhere.**

## 19.4 Hosting
- Web: Cloudflare Workers via `@opennextjs/cloudflare` (default). If a Next.js feature is incompatible, record it in `DECISIONS.md` and either adapt or document the Vercel Pro alternative.
- Media Worker: Cloudflare Workers (`wrangler deploy`).
- Domain: `shomer.<tld>` (owner to choose; check availability and trademark). Subdomains: `media.` (worker), `img.` (public R2), `admin` stays under main domain at `/admin`.

---

# 20. ENVIRONMENT VARIABLES (`.env.example` — names only, documented)

```dotenv
# App
APP_ENV=development                 # development | staging | production
NEXT_PUBLIC_APP_URL=http://localhost:3000
NEXT_PUBLIC_APP_NAME=Shomer
NEXT_PUBLIC_DEFAULT_LOCALE=en
NEXT_PUBLIC_ENABLED_LOCALES=en,fr,ar,es,pt,de,ru,zh-Hans,zh-Hant,sw,hi,it

# Supabase
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=          # server + transcoder only

# Cloudflare R2 (S3 API)
R2_ACCOUNT_ID=
R2_ACCESS_KEY_ID=
R2_SECRET_ACCESS_KEY=
R2_BUCKET_MASTERS=shomer-masters
R2_BUCKET_MEDIA=shomer-media
R2_BUCKET_PUBLIC=shomer-public
NEXT_PUBLIC_IMAGE_BASE_URL=         # https://img.example.com

# Video
VIDEO_PROVIDER=mock                 # mock | r2hls | bunny | mux
MEDIA_WORKER_URL=                   # https://media.example.com
PLAYBACK_JWT_SECRET=                # shared by API and media worker
KEY_ENCRYPTION_MASTER_KEY=          # encrypts HLS keys at rest
INTERNAL_WORKER_HMAC_SECRET=        # transcoder -> API callbacks
BUNNY_STREAM_LIBRARY_ID=
BUNNY_STREAM_API_KEY=
BUNNY_TOKEN_AUTH_KEY=
MUX_TOKEN_ID=
MUX_TOKEN_SECRET=
MUX_WEBHOOK_SECRET=
MUX_SIGNING_KEY_ID=
MUX_SIGNING_PRIVATE_KEY=

# Transcoder
TRANSCODER_WORKER_ID=
WHISPER_MODEL=small                 # tiny | base | small | medium
TRANSLATION_PROVIDER=none           # none | libretranslate | other
LIBRETRANSLATE_URL=

# Payments
PAYMENT_PROVIDERS=mock              # comma list: mock,notchpay,flutterwave,paystack,cinetpay,paddle,lemonsqueezy,stripe
NOTCHPAY_PUBLIC_KEY=
NOTCHPAY_PRIVATE_KEY=
NOTCHPAY_WEBHOOK_HASH=
# (other providers' keys added when enabled)

# Email
RESEND_API_KEY=
EMAIL_FROM="Shomer <no-reply@example.com>"

# Push
EXPO_ACCESS_TOKEN=
WEB_PUSH_VAPID_PUBLIC_KEY=
WEB_PUSH_VAPID_PRIVATE_KEY=

# Security / abuse
NEXT_PUBLIC_TURNSTILE_SITE_KEY=
TURNSTILE_SECRET_KEY=
UPSTASH_REDIS_REST_URL=
UPSTASH_REDIS_REST_TOKEN=

# Observability
NEXT_PUBLIC_POSTHOG_KEY=
NEXT_PUBLIC_POSTHOG_HOST=
SENTRY_DSN=
NEXT_PUBLIC_SENTRY_DSN=

# Distribution (show links only when set)
NEXT_PUBLIC_ANDROID_STORE_URL=
NEXT_PUBLIC_ANDROID_APK_URL=
NEXT_PUBLIC_IOS_STORE_URL=

# Backups
BACKUP_AGE_PUBLIC_KEY=
```
Validate with Zod per **enabled feature** (e.g., R2 keys required only if `VIDEO_PROVIDER=r2hls`). Production startup fails fast with a clear message listing missing variables (names only).

---

# 21. BUILD PLAN — PHASES WITH ACCEPTANCE CRITERIA

> Each phase ends with: all checks green, `docs/PROGRESS.md` updated, a short demo script ("how to see it working") added to PROGRESS.md.

### Phase 0 — Agent setup and foundation
Tasks: inspect repo · create monorepo (pnpm, Turborepo) · strict TS, ESLint, Prettier · `CLAUDE.md`, `AGENTS.md`, `.cursor/rules/*.mdc`, `docs/PROGRESS.md`, `docs/DECISIONS.md` from section 23 templates · Next.js app with Tailwind preset + tokens · `next-intl` with `en`, `fr`, `ar` wired (RTL working) · Zod env validation · Supabase CLI initialised and **linked to the hosted `shomer-dev` project (no Docker, no `supabase start`)** · CI workflow · README quick start.
**Accept when:** `pnpm dev` shows a branded placeholder page in en/fr/ar (ar renders RTL); `pnpm lint typecheck test build` pass; CI green; agent rule files exist.

### Phase 1 — Database, RLS, roles, seed
Tasks: migrations for sections 12.2–12.4 (R1 tables; R2 tables may be created but unused) · RLS on all tables · helper functions · publish triggers · cron jobs · admin bootstrap CLI · seed (section 22) · generated types in `packages/db` (`supabase gen types typescript --linked`) · Vitest DB tests.
**Accept when:** `pnpm db:reset:dev` rebuilds the dev project from migrations + seed; `pnpm db:test` passes (incl. "cannot publish without rights", "cannot self-grant role", "user isolation"); `docs/DATABASE.md` has an ER diagram (mermaid).

### Phase 2 — Core domain + design system
Tasks: `decideAccess()` + tests · rights/territory/currency/voucher utilities + tests · `packages/ui` components (section 7.6) with `/dev/ui` gallery · fonts per locale · all 12 R1 locale files (en, fr complete; others drafted and flagged for review).
**Accept when:** 100 % branch coverage on entitlements; UI gallery renders in en/ar/zh without layout bugs; axe passes on gallery.

### Phase 3 — Public experience
Tasks: landing, home, explore, search, detail pages (film/series/episode/music/kids), artist pages, collections, legal/help pages (drafts), language switcher, SEO (metadata, hreflang, sitemap per locale, OG images), PWA manifest + service worker + install section.
**Accept when:** anonymous user can browse seeded published content in any R1 locale; drafts never appear; search finds titles by translated names and typos; Lighthouse performance ≥ 85 mobile on landing; PWA installable on Chrome; E2E tests pass.

### Phase 4 — Accounts, profiles, Kids, personalisation
Tasks: auth flows (+ Turnstile, Resend SMTP), viewer profiles, profile picker, Kids mode + PIN, My List, preferences, notifications inbox, account page (devices, export, delete request).
**Accept when:** E2E: sign up (test users created pre-confirmed via the admin API; the real verification email flow is checked once manually with Resend) → create adult + kids profile → kids profile sees only kids-safe titles → exit requires PIN → PIN lockout after 5 failures.

### Phase 5 — Admin CMS + rights + translations
Tasks: `/admin` shell with role-aware navigation, MFA requirement (prod), content CRUD incl. series/seasons/episodes, artwork upload with variant generation + BlurHash, translation grid, rights module with evidence upload, kids review queue, publishing with dual control, editorial (hero, rails), audit log viewer, settings/feature flags/provider status.
**Accept when:** E2E: content admin creates draft → publish blocked (RIGHTS_NOT_APPROVED shown in friendly language) → rights manager approves → same person cannot publish → different content admin publishes → appears on site; all actions in audit log.

### Phase 6 — Video pipeline + player
Tasks: `VideoProvider` interface + `mock` + `r2hls` · multipart resumable upload UI · transcoder CLI (system FFmpeg, no Docker) with ladder, AES-128, sprites, offline MP4, Whisper captions · media worker · playback session API with concurrency limits + heartbeats · web player (section 9.8) · subtitles editor/approval · watch progress + continue watching · music mini-player/queue (R1 basics).
**Accept when:** a real test video uploaded through admin becomes playable via R2 + worker with ABR; expired/forged tokens are rejected (tests); stream limit enforced; resume works across devices; Data Saver caps at 360p; captions draft appears only after approval.

### Phase 7 — Commerce
Tasks: plans/prices per currency, `PaymentProvider` + `mock` + `notchpay`, checkout UI (choose MTN/Orange, enter number, wait screen with status polling), webhooks + reconciliation cron, subscriptions with grace + reminders, rentals/purchases (if enabled), vouchers (batches, printable cards, redemption), billing history, refunds (admin), TEST MODE banner.
**Accept when:** sandbox NotchPay (or mock) payment unlocks plan only after verified webhook; duplicate webhooks don't double-grant; voucher can be redeemed once; prices display correctly for XAF (0 decimals), EUR, USD in fr/en/ar.

### Phase 8 — Production readiness (end of R1)
Tasks: security headers/CSP, rate limits everywhere, Sentry + PostHog (kids excluded), uptime monitors, backups workflow + restore test, staging + production deploy workflows, Lighthouse CI, accessibility pass, full docs set, launch checklist.
**Accept when:** staging deployed and passing smoke tests; restore test documented; all docs written; Definition of Done R1 (section 22.1) all checked.

### Phase 9 — R2: Expo Android app
Expo app sharing `packages/core`, `schemas`, `i18n`; auth with secure storage; home/explore/detail/kids/music; `expo-video` playback with background audio for eligible music, lock-screen controls, PiP; deep links (`shomer://` + Android App Links); share sheet; push (Expo); store build flag; signed APK on website + Play Store internal testing.

### Phase 10 — R2: Downloads, full music, partners, regional payments, recommendations v1, Web Push.

### Phase 11 — R3: iOS, DRM provider integration, live events (optional), casting, advanced recommendations.

---

# 22. SEED DATA, DEMO MODE AND DEFINITION OF DONE

## 22.1 Seed (all fictional, marked `is_demo = true`, never real titles or posters)
- 6 films (3 African settings, 3 other continents), 1 drama series (2 seasons × 3 episodes), 1 kids cartoon series (1 season × 4 episodes), 8 music videos from 4 fictional artists/choirs (African, Latin American, European, Asian styles), 2 documentaries.
- Translations for every seeded title in en + fr (+ ar, es, zh-Hans for 3 titles to test RTL/CJK).
- Genres, themes, countries, languages, collections, plans (Free/Standard/Family) with XAF/EUR/USD prices (placeholder values flagged for the owner), voucher batch (dev only).
- Artwork: generated original placeholders (gradient + title text + Shomer mark) produced by a script, never copyrighted images.
- One rights record per title (approved, demo holder "Demo Rights Holder Ltd").
- Demo mode banner when `APP_ENV != production` and demo content exists; production refuses to start with `is_demo` content published unless `ALLOW_DEMO_CONTENT=true`.

## 22.2 Definition of Done — Release 1
- [ ] Distinct Shomer brand, responsive, dark-first, RTL-correct, 12 locales (en/fr complete, others reviewed or flagged).
- [ ] Only Christian content; every published title has approved, current rights (DB-enforced).
- [ ] Anonymous browsing of permitted content; search/filters/detail pages work in all locales.
- [ ] Sign-up/verify/sign-in/reset/sign-out; profiles; Kids mode with PIN; account export/deletion request.
- [ ] Series/seasons/episodes, kids series and music videos work.
- [ ] Real playback via `r2hls` (or clearly labelled mock), ABR, subtitles, resume, Continue Watching, stream limits, Data Saver.
- [ ] Admin CMS with roles, MFA, dual control, rights, kids review, translations, video pipeline, audit log.
- [ ] Payments via verified webhooks (NotchPay) or visible TEST MODE; vouchers; billing history.
- [ ] PWA installable; install instructions accurate per platform.
- [ ] RLS/DB tests, unit, integration, E2E, axe, Lighthouse budgets pass in CI (no Docker).
- [ ] Backups automated; restore tested; monitoring live.
- [ ] Docs complete; `.env.example` complete; no secrets or unauthorised media in the repo.
- [ ] Legal pages exist as drafts marked for legal review.

---

# 23. FILES THE AGENT MUST CREATE IN PHASE 0

## 23.1 `CLAUDE.md` (and identical content in `AGENTS.md`)
```markdown
# Shomer — agent rules
- Source of truth: SPEC.md. Progress: docs/PROGRESS.md. Decisions: docs/DECISIONS.md.
- Start every session by reading those three files. Work only on the current phase.
- Commands: pnpm dev | pnpm lint | pnpm typecheck | pnpm test | pnpm test:e2e | pnpm build | pnpm db:push | pnpm db:reset:dev | pnpm db:test | pnpm db:types
- NO DOCKER. Never run `supabase start`, `supabase db diff` or anything needing Docker. Database = hosted shomer-dev project. Write migrations by hand with `supabase migration new`.
- Stack: Next.js App Router, TS strict, Tailwind v4 + shadcn/ui, next-intl, Supabase (RLS), Cloudflare R2 + Worker, Expo (R2+).
- Rules: no secrets in code; migrations only; RLS on every table; business logic in packages/core with tests;
  every UI string through i18n (en + fr required); logical CSS properties only (RTL);
  no fake data; mock providers show TEST MODE; every screen has loading/empty/error/offline states.
- Before finishing a task: lint, typecheck, test must pass. Update docs/PROGRESS.md at session end.
- Never: USING (true) on sensitive tables, client-side access decisions, caching private responses, editing applied migrations.
```

## 23.2 `.cursor/rules/`
- `00-core.mdc` (alwaysApply: true) — same content as CLAUDE.md.
- `10-frontend.mdc` (globs `apps/web/**/*.tsx`, `packages/ui/**`) — server components by default, i18n strings, logical CSS, accessibility checklist, states.
- `20-database.mdc` (globs `supabase/**`) — migration naming `YYYYMMDDHHMMSS_description.sql`, RLS required, a Vitest DB test for each policy, no Docker commands.
- `30-security.mdc` (globs `apps/web/src/app/api/**`, `apps/media-worker/**`, `services/**`) — Zod validation, auth check, rate limit, audit log, no secrets in responses.
- `40-mobile.mdc` (globs `apps/mobile/**`) — Expo conventions, secure storage, store-build flag.

## 23.3 `docs/PROGRESS.md` template
```markdown
# Progress
## Current phase: <n — name>
## Done
- [x] …
## In progress
- [ ] …
## Blocked (needs owner)
- … (what is needed, why)
## Next step
- …
## How to see it working
- …
```

---

# 24. OWNER SETUP CHECKLIST (accounts to create)

| When | Account | Notes |
|---|---|---|
| Phase 0 | GitHub repo `shomer` | Enable Dependabot, secret scanning, branch protection |
| Phase 0 | Supabase (2 projects: `shomer-dev`, `shomer-prod`) | Free to start; **Pro before public launch** |
| Phase 0 | Supabase CLI, Node LTS, Git, GitHub CLI | **No Docker needed** |
| Phase 6 | FFmpeg on Windows (`winget install Gyan.FFmpeg`) | For the transcoder CLI |
| Phase 3 | Cloudflare account + domain | Workers, R2 (needs a payment method on file even for the free tier), Turnstile |
| Phase 4 | Resend | Verify sending domain (SPF/DKIM) |
| Phase 6 | (Optional) Bunny or Mux | Only if not using `r2hls` |
| Phase 7 | NotchPay merchant account | Business documents; sandbox keys first |
| Phase 8 | Sentry, PostHog, Upstash, uptime monitor | Free tiers |
| Phase 9 | Expo account, Google Play Console | Play Console has a one-time registration fee |
| Phase 11 | Apple Developer Program | Annual fee |
| Before launch | Lawyer review | Rights contracts, terms, privacy (incl. children), refunds, taxes, store compliance |
| Before launch | Trademark search for "Shomer" | Check in target markets; check domain availability |
| Ongoing | Human translators/reviewers | At least for fr, ar, es, pt, zh |

---

# 25. FINAL REPORT FORMAT (at the end of each release)

1. What was built (by release/phase). 2. Architecture and key choices (link ADRs). 3. What works end-to-end (with demo steps). 4. What needs external credentials or paid plans. 5. Exact local commands. 6. Exact staging and production deployment steps. 7. Exact Android/iOS build steps (R2/R3). 8. Tests run and results (counts, coverage). 9. Known limitations, security caveats (e.g., "AES-128 is not DRM"), and remaining work.

---

**Start now:** read this whole file, then execute **Phase 0** only. Do not stop at a plan — implement Phase 0 fully, verify its acceptance criteria, update `docs/PROGRESS.md`, and report.
