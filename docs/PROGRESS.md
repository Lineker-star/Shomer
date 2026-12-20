# Progress

## Current phase: 0 — Agent setup and foundation

## Done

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

- [ ] Owner: link Supabase CLI to `shomer-dev` (see below)

## Blocked (needs owner)

- Create the `shomer-dev` Supabase project, then run `pnpm supabase login` and
  `pnpm supabase link --project-ref <ref>`. Needed before Phase 1 (`pnpm db:push`).
- Create the GitHub repository `shomer`, push, enable Dependabot / secret scanning, then branch protection after the first green CI run.

## Next step

- Phase 1 — Database, RLS, roles, seed (hand-written migrations, Vitest DB tests against shomer-dev).

## How to see it working

- `pnpm install`
- `pnpm dev` then open http://localhost:3000/en, /fr and /ar (Arabic is right-to-left)
- `pnpm lint && pnpm typecheck && pnpm test && pnpm build`
