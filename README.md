# Shomer

_Guarding hearts. Transforming lives._ A global Christian streaming platform. Full specification: [SPEC.md](SPEC.md).

## Quick start (Windows, PowerShell — no Docker)

Requirements: Node 22+, pnpm 11+, Git.

```powershell
pnpm install
Copy-Item .env.example apps/web/.env.local   # then fill values (never commit it)
pnpm dev                                     # http://localhost:3000/en  /fr  /ar
```

Checks: `pnpm lint; pnpm typecheck; pnpm test; pnpm build`

## Supabase (hosted, no Docker)

Database = hosted `shomer-dev` project. Use the CLI through pnpm:

```powershell
pnpm supabase login
pnpm supabase link --project-ref YOUR_PROJECT_REF
pnpm db:push        # apply migrations
pnpm db:types       # regenerate packages/db types
```

Never run `supabase start`, `supabase db diff` or `supabase test db` (they need Docker).

## Layout

See SPEC.md section 6. Progress: [docs/PROGRESS.md](docs/PROGRESS.md). Decisions: [docs/DECISIONS.md](docs/DECISIONS.md).

## Database commands (hosted shomer-dev, no Docker)

| Command                                        | What it does                                                                                    |
| ---------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `pnpm db:push`                                 | apply new migrations to the linked project                                                      |
| `pnpm db:reset:dev`                            | rebuild dev DB from migrations + `supabase/seed.sql` (refuses unless linked to the dev project) |
| `pnpm db:types`                                | regenerate `packages/db/src/database.types.ts`                                                  |
| `pnpm db:test`                                 | Vitest RLS/trigger tests against the dev project                                                |
| `pnpm admin:bootstrap --email you@example.com` | create the first `super_admin` (refuses if one exists)                                          |

See [docs/DATABASE.md](docs/DATABASE.md).
