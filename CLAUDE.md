# Shomer — agent rules

- Source of truth: SPEC.md. Progress: docs/PROGRESS.md. Decisions: docs/DECISIONS.md.
- Start every session by reading those three files. Work only on the current phase.
- Commands: pnpm dev | pnpm lint | pnpm typecheck | pnpm test | pnpm test:e2e | pnpm build | pnpm db:push | pnpm db:reset:dev | pnpm db:test | pnpm db:types
- NO DOCKER. Never run `supabase start`, `supabase db diff` or anything needing Docker. Database = hosted shomer-dev project. Write migrations by hand with `supabase migration new`. Run the CLI as `pnpm supabase ...`.
- Stack: Next.js App Router, TS strict, Tailwind v4 + shadcn/ui, next-intl, Supabase (RLS), Cloudflare R2 + Worker, Expo (R2+).
- Rules: no secrets in code; migrations only (policies use `(select auth.uid())`); RLS on every table; business logic in packages/core with tests;
  every UI string through i18n (en + fr required); logical CSS properties only (RTL);
  no fake data; mock providers show TEST MODE; every screen has loading/empty/error/offline states.
- Before finishing a task: lint, typecheck, test must pass. Update docs/PROGRESS.md at session end.
- Never: USING (true) on sensitive tables, client-side access decisions, caching private responses, editing applied migrations.
