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

## Next step

- Phase 2 — Core domain (`decideAccess()` + tests, rights/territory/currency/voucher utilities) and design system (`packages/ui`, `/dev/ui`).

## How to see it working

- `pnpm install`
- `pnpm dev` then open http://localhost:3000/en, /fr and /ar (Arabic is right-to-left)
- `pnpm lint && pnpm typecheck && pnpm test && pnpm build`
- Database: `pnpm db:reset:dev` (rebuild dev DB + seed), then `pnpm db:test` (all RLS/trigger tests), `pnpm db:types`
- Demo data check: anonymous API call `GET {SUPABASE_URL}/rest/v1/titles?select=slug&status=eq.published` with the anon key returns the 18 demo titles
