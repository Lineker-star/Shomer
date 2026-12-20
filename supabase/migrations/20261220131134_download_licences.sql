-- Phase 10: offline download licences (SPEC 9.11). Issued, renewed and revoked by the server only.
create table public.download_licences (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references auth.users(id) on delete cascade,
  device_id uuid not null references public.devices(id) on delete cascade,
  title_id uuid not null references public.titles(id) on delete cascade,
  episode_id uuid references public.episodes(id) on delete cascade,
  status text not null default 'active' check (status in ('active','revoked','expired')),
  issued_at timestamptz not null default now(),
  expires_at timestamptz not null,
  last_synced_at timestamptz not null default now(),
  revoked_reason text,
  check (expires_at > issued_at)
);

-- One live licence per device and item.
create unique index download_licences_one_active
  on public.download_licences (device_id, title_id, coalesce(episode_id, '00000000-0000-0000-0000-000000000000'::uuid))
  where status = 'active';
create index download_licences_account_idx on public.download_licences (account_id, status);

alter table public.download_licences enable row level security;
-- Owners may read their own licences; nobody but the service role writes (limits and rights are checked server-side).
create policy "download_licences: owner select" on public.download_licences for select to authenticated
  using (account_id = (select auth.uid()));
revoke insert, update, delete on public.download_licences from anon, authenticated;
revoke all on public.download_licences from anon;
