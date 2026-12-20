# Decisions (ADRs)

## ADR-0001 — Spec v2.1 (no-Docker edition) is the source of truth

- Context: two spec versions existed; v2.0 required Docker (`supabase start`, `supabase test db`).
- Decision: v2.1 is `SPEC.md`. Docker is not used anywhere; the database is the hosted `shomer-dev` project.
- Consequences: DB tests are Vitest tests against the hosted dev project; migrations are hand-written.

## ADR-0002 — Tailwind v4 design tokens as a CSS theme, not a JS preset

- Context: SPEC asks for a "Tailwind preset". Tailwind v4 is CSS-first and has no JS presets.
- Decision: `packages/config/tailwind/theme.css` (`@theme` tokens) imported by apps; `tokens.mjs` for JS consumers.
- Consequences: mobile (Phase 9) will reuse `tokens.mjs`.

## ADR-0003 — Next.js 15 and TypeScript 5.9 pinned

- Context: SPEC names Next.js 15; the newest TypeScript major (7) is not supported by Next 15 tooling.
- Decision: Next `^15.5`, TypeScript `~5.9`.

## ADR-0004 — pnpm build scripts are allow-listed

- Context: pnpm 11 blocks dependency install scripts by default.
- Decision: `allowBuilds` in `pnpm-workspace.yaml` allows esbuild, sharp, supabase; denies `@parcel/watcher`, `@swc/core` (not needed).

## ADR-0005 — Supabase CLI 3.x writes `supabase/config.jsonc`

- Context: SPEC mentions `config.toml`; the installed CLI generates `config.jsonc`.
- Decision: keep the generated file. The local-stack settings in it are unused (no Docker).

## ADR-0006 — Locale routing always prefixed

- Decision: next-intl `localePrefix: "always"`, locales `en`, `fr`, `ar` in Phase 0; more added via `packages/i18n/src/locales.ts` + message file.
