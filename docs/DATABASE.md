# Database (Supabase Postgres, hosted — no Docker)

Source of truth: `supabase/migrations/*.sql` (hand-written, applied with `pnpm db:push`). Never edit an applied migration; add a new one.
Dev database = hosted `shomer-dev`. Rebuild from scratch: `pnpm db:reset:dev` (migrations + `supabase/seed.sql`). Types: `pnpm db:types`. Tests: `pnpm db:test`.

## Migrations

| File                                              | Contents                                                                                                                     |
| ------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `…_foundation_identity_audit`                     | extensions, enums, `profiles`, `user_roles`, `has_role`/`has_any_role`, immutable `admin_audit_logs`, role guards            |
| `…_viewer_profiles_devices`                       | `viewer_profiles` (max 5), `parental_controls` (service-only), `devices`                                                     |
| `…_catalogue`                                     | titles, translations, seasons/episodes, artists, people, credits, taxonomy, subtitles, artwork, collections, search document |
| `…_rights_access_video`                           | `rights_records`, `access_rules`, `video_assets`, `video_jobs`, `encryption_keys`, `claim_next_video_job`                    |
| `…_activity`                                      | progress, history, sessions, lists, favourites, playlists, follows, notifications, anon search log                           |
| `…_commerce`                                      | plans, prices, subscriptions, transactions, webhook events, vouchers, rentals, purchases                                     |
| `…_operations_support_config`                     | `support_tickets`, `app_config`                                                                                              |
| `…_publish_guards_functions`                      | publish/episode guards, dual control, kids review RPC, `run_maintenance`, `security_audit`                                   |
| `…_cron_storage_hardening`                        | pg_cron job (every 15 min), private `rights-evidence` bucket, privilege hardening                                            |
| `…_advisor_hardening`, `…_revoke_rls_auto_enable` | fixes from the Supabase advisors                                                                                             |

## ER diagram (core)

```mermaid
erDiagram
  auth_users ||--|| profiles : "1:1"
  auth_users ||--o{ user_roles : has
  auth_users ||--o{ viewer_profiles : owns
  auth_users ||--o| parental_controls : "PIN (service only)"
  auth_users ||--o{ devices : registers
  titles ||--o{ title_translations : has
  titles ||--o{ series_seasons : "series only"
  series_seasons ||--o{ episodes : has
  episodes ||--o{ episode_translations : has
  titles ||--o{ rights_records : "needs approved"
  titles ||--o{ video_assets : has
  episodes ||--o{ video_assets : has
  video_assets ||--o{ video_jobs : queued
  video_assets }o--o| encryption_keys : "HLS key"
  titles ||--o{ title_credits : has
  artists ||--o{ title_credits : performs
  titles }o--o{ genres : title_genres
  titles }o--o{ themes : title_themes
  titles }o--o{ countries : title_countries
  titles ||--o{ subtitle_tracks : has
  titles ||--o{ artwork : has
  collections ||--o{ collection_items : has
  titles ||--o{ collection_items : in
  titles ||--o| access_rules : "free/plan/rental/purchase"
  viewer_profiles ||--o{ watch_progress : has
  viewer_profiles ||--o{ watch_history : has
  viewer_profiles ||--o{ list_items : has
  viewer_profiles ||--o{ favorites : has
  viewer_profiles ||--o{ follows : has
  auth_users ||--o{ playback_sessions : streams
  auth_users ||--o{ notifications : receives
  auth_users ||--o{ subscriptions : pays
  plans ||--o{ plan_prices : priced
  plans ||--o{ subscriptions : of
  subscriptions ||--o{ transactions : billed
  voucher_batches ||--o{ vouchers : contains
  plans ||--o{ voucher_batches : grants
  auth_users ||--o{ rentals : rents
  auth_users ||--o{ purchases : buys
```

## Critical rules (all covered by `pnpm db:test`)

- **RLS on every table**; `security_audit()` fails the test suite if a public table lacks RLS, a sensitive table has `USING (true)`, or `anon` has write grants.
- **Publishing guard** (`enforce_title_publish`, `enforce_episode_publish`): approved + current rights, ready video (film-like types), approved kids review + kids rights for kids-safe titles. Errors: `RIGHTS_NOT_APPROVED`, `VIDEO_NOT_READY`, `KIDS_REVIEW_REQUIRED`, `RIGHTS_FORBID_KIDS`.
- **Dual control**: the approver of the active rights record cannot publish (`DUAL_CONTROL_VIOLATION`) unless a `super_admin` logged an audited `override_dual_control(title, reason)` in the last 15 minutes.
- **Roles**: only `super_admin` grants/revokes, never to themselves; every change is audited. First admin: `pnpm admin:bootstrap --email …` (refuses if one exists).
- **Audit log**: append-only (`AUDIT_LOG_IMMUTABLE` for UPDATE/DELETE/TRUNCATE, even for the service role); clients cannot insert.
- **Server-only writes**: video assets/jobs (so nobody can mark a video "ready"), subscriptions, transactions, rentals, purchases, playback sessions, vouchers, webhook events, notifications.
- **Secrets never readable by clients**: `encryption_keys`, `parental_controls` (PIN hash), no privileges at all.
- **Maintenance** (`run_maintenance`, pg_cron every 15 min): expires rights, unpublishes titles without valid rights, moves subscriptions to grace/expired, closes stale playback sessions. Email reminders, payment reconciliation and download-licence expiry arrive with Phases 6–10 (Edge Functions).

## Conventions for new migrations

- Create with `pnpm supabase migration new <name>`; RLS on every new table; write `(select auth.uid())` (not bare `auth.uid()`) in policies.
- Revoke `EXECUTE` from `public, anon` on every new `SECURITY DEFINER` function that is not meant to be called from the API.
- Add a Vitest test in `packages/db/tests` for every policy/trigger.
