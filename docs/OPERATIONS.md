# Operations

## Environments

| Env        | Database                          | Notes                                                              |
| ---------- | --------------------------------- | ------------------------------------------------------------------ |
| dev        | hosted `dxfmsyhvecanyhrywucp`     | Used by CI and local dev; reset with `pnpm db:reset:dev` (guarded) |
| staging    | separate Supabase project (owner) | Deployed on merge to `main` once `DEPLOY_ENABLED=true`             |
| production | separate Supabase project (owner) | Deployed on `v*` tag after manual approval (GitHub Environment)    |

Never point production at the dev project. `APP_ENV=production` enables MFA enforcement and refuses mock providers.

## First deploy (owner checklist)

1. Create staging + production Supabase projects; set repo secrets `STAGING_/PRODUCTION_SUPABASE_PROJECT_REF`, `..._DB_PASSWORD`, `SUPABASE_ACCESS_TOKEN`.
2. Create Cloudflare account: R2 buckets (masters, media, keys, backups), Worker, API token → `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`.
3. Web hosting: Cloudflare Workers via `@opennextjs/cloudflare` (SPEC 19.4). The adapter is added at first deploy and any incompatible
   feature recorded in `DECISIONS.md`; the fallback is Vercel Pro (Hobby forbids commercial use).
4. Create GitHub Environments `staging` and `production` (production: required reviewers). Set repo variable `DEPLOY_ENABLED=true`.
5. Set app env (see `.env.example`): Supabase keys, `PLAYBACK_JWT_SECRET` (identical in web + worker), `CRON_SECRET`, `VIDEO_PROVIDER=r2hls`,
   `MEDIA_WORKER_URL`, `PAYMENT_PROVIDERS=notchpay` + keys, Resend, Turnstile, Upstash, Sentry/PostHog.
6. `wrangler secret put PLAYBACK_JWT_SECRET` for each worker env; update `ALLOWED_ORIGIN` in `apps/media-worker/wrangler.toml`.
7. Create the first admin: `pnpm admin:bootstrap --email you@example.com`.
8. Repo secrets `APP_URL` and `CRON_SECRET` activate `billing-maintenance.yml` (hourly fallback; the database makes the 5-minute calls to the address in `app_config` key `cron.site_url`, change it when the domain changes) and `uptime.yml` (every 15 min).

## Scheduled jobs

| Job                 | Where                                                                                                      | Frequency | Failure means                                                   |
| ------------------- | ---------------------------------------------------------------------------------------------------------- | --------- | --------------------------------------------------------------- |
| Billing maintenance | pg_cron `shomer-app-maintenance` → `/api/billing/maintenance` (hourly fallback: `billing-maintenance.yml`) | 5 min     | grace/expiry and reminders delayed (idempotent, safe to re-run) |
| DB maintenance      | pg_cron (migration `maintenance`)                                                                          | hourly+   | stale heartbeats/sessions cleanup delayed                       |
| Uptime              | `uptime.yml` → `/api/health`, `/en`                                                                        | 15 min    | Site or database unreachable                                    |
| Backup              | `backup.yml`                                                                                               | nightly   | No fresh backup — fix same day                                  |

`/api/health` returns `{status, db}` only. Add an external monitor (Better Stack/UptimeRobot) on it for paging.

## Backups and restore

Nightly: `supabase db dump` (schema + data) → tar+gzip → `age` encryption to `BACKUP_AGE_PUBLIC_KEY` → private R2 bucket
(`daily/` 30 kept, `monthly/` 12 kept). The **private** age key lives only in the owner's password manager, never in GitHub.
Supabase Pro adds managed daily backups/PITR — enable it before launch.

Restore test (quarterly, record the date below):

1. Download the newest object from `daily/`; `age -d -i key.txt shomer-….tar.gz.age | tar xz`.
2. Create a scratch Supabase project (never the live one). `psql "$SCRATCH_DB_URL" -f schema.sql` then `-f data.sql`.
3. Run `pnpm db:test` against it (set the env to the scratch project) and spot-check row counts for `titles`, `subscriptions`, `transactions`.
4. Delete the scratch project. Note date, backup used, duration and result here.

| Date                | Backup used | Result | By  |
| ------------------- | ----------- | ------ | --- |
| _not yet performed_ |             |        |     |

## Incident basics

- Payments stuck pending: `reconcilePending` runs in maintenance; check Admin → Transactions; do not edit rows by hand — use refund/close actions (audited).
- Suspected key leak: rotate in provider dashboard, update env, redeploy; `PLAYBACK_JWT_SECRET` rotation invalidates live playback tokens (viewers re-start; acceptable).
- Takedown: set rights to expired/unpublish in Admin → Rights; playback access is re-checked at every session start.
- Rollback: redeploy the previous tag; migrations are forward-only — ship a corrective migration, never edit an applied one.

## Monitoring

Errors: Sentry (`SENTRY_DSN`, server) via `instrumentation.ts`; payloads scrubbed (`@shomer/core` `scrub`). Analytics: PostHog capture API,
only adult profiles with consent, never kids (`shouldTrack`). Both are silent no-ops when unset.
