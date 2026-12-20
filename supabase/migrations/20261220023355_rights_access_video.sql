-- Rights, access rules, video assets/jobs, encryption keys.

-- ---------------------------------------------------------------- rights
create table public.rights_records (
  id uuid primary key default gen_random_uuid(),
  title_id uuid not null references public.titles(id) on delete cascade,
  holder text not null,
  contract_ref text,
  evidence_path text,                       -- private storage path (bucket rights-evidence)
  allow_stream boolean not null default false,
  allow_download boolean not null default false,
  allow_trailer boolean not null default false,
  allow_audio_only boolean not null default false,
  allow_kids boolean not null default false,
  territories_mode text not null default 'worldwide_except'
    check (territories_mode in ('allow_list','worldwide_except')),
  territories text[] not null default '{}',
  starts_at timestamptz not null default now(),
  ends_at timestamptz,
  status public.rights_status not null default 'pending',
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  revenue_share jsonb,
  notes text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint rights_window check (ends_at is null or ends_at > starts_at)
);
create index rights_records_title_idx on public.rights_records (title_id);
create index rights_records_status_idx on public.rights_records (status);
create index rights_records_ends_idx on public.rights_records (ends_at) where ends_at is not null;
create index rights_records_reviewed_by_idx on public.rights_records (reviewed_by);
create trigger trg_rights_updated before update on public.rights_records
  for each row execute function public.set_updated_at();

-- Approval is always a separate UPDATE by a reviewer; editing an approved record voids the approval.
create or replace function public.rights_records_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then
    return new;                            -- service role / migrations are trusted
  end if;
  if tg_op = 'INSERT' then
    new.status := 'pending';
    new.reviewed_by := null;
    new.reviewed_at := null;
    new.created_by := auth.uid();
    return new;
  end if;
  if new.status is distinct from old.status and new.status in ('approved','blocked') then
    if new.status = 'approved' and new.evidence_path is null then
      raise exception 'EVIDENCE_REQUIRED' using errcode = 'P0001';
    end if;
    new.reviewed_by := auth.uid();
    new.reviewed_at := now();
  elsif old.status = 'approved' and new.status = 'approved'
        and (new.title_id, new.holder, new.contract_ref, new.evidence_path, new.allow_stream, new.allow_download,
             new.allow_trailer, new.allow_audio_only, new.allow_kids, new.territories_mode, new.territories,
             new.starts_at, new.ends_at)
            is distinct from
            (old.title_id, old.holder, old.contract_ref, old.evidence_path, old.allow_stream, old.allow_download,
             old.allow_trailer, old.allow_audio_only, old.allow_kids, old.territories_mode, old.territories,
             old.starts_at, old.ends_at) then
    new.status := 'pending';
    new.reviewed_by := null;
    new.reviewed_at := null;
  end if;
  return new;
end $$;
create trigger trg_rights_guard before insert or update on public.rights_records
  for each row execute function public.rights_records_guard();

create or replace function public.audit_rights_change() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' or new.status is distinct from old.status then
    insert into public.admin_audit_logs (actor_id, action, entity_type, entity_id, details)
    values (auth.uid(), 'rights.' || new.status::text, 'rights_record', new.id::text,
            jsonb_build_object('title_id', new.title_id));
  end if;
  return new;
end $$;
create trigger trg_rights_audit after insert or update on public.rights_records
  for each row execute function public.audit_rights_change();

-- ---------------------------------------------------------------- access rules
create table public.access_rules (
  id uuid primary key default gen_random_uuid(),
  title_id uuid not null references public.titles(id) on delete cascade,
  requirement public.access_requirement not null default 'plan',
  plan_ids uuid[] not null default '{}',
  rental_hours int check (rental_hours is null or rental_hours > 0),
  price_refs jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (title_id)
);

-- ---------------------------------------------------------------- video
create table public.encryption_keys (
  key_id uuid primary key default gen_random_uuid(),
  key_ciphertext text not null,            -- encrypted with KEY_ENCRYPTION_MASTER_KEY (never stored in the DB)
  created_at timestamptz not null default now()
);

create table public.video_assets (
  id uuid primary key default gen_random_uuid(),
  title_id uuid references public.titles(id) on delete cascade,
  episode_id uuid references public.episodes(id) on delete cascade,
  kind public.video_kind not null default 'main',
  provider text not null default 'mock' check (provider in ('r2hls','bunny','mux','mock')),
  provider_asset_id text unique,
  r2_prefix text,
  status public.video_status not null default 'awaiting_upload',
  source_filename text,
  size_bytes bigint check (size_bytes is null or size_bytes >= 0),
  upload_id text,
  upload_parts jsonb not null default '[]'::jsonb,
  duration_s int check (duration_s is null or duration_s > 0),
  renditions jsonb not null default '[]'::jsonb,
  key_id uuid references public.encryption_keys(key_id) on delete set null,
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint video_one_parent check ((title_id is not null)::int + (episode_id is not null)::int = 1)
);
create index video_assets_title_idx on public.video_assets (title_id);
create index video_assets_episode_idx on public.video_assets (episode_id);
create index video_assets_key_idx on public.video_assets (key_id);
create index video_assets_status_idx on public.video_assets (status);
create trigger trg_video_assets_updated before update on public.video_assets
  for each row execute function public.set_updated_at();

create table public.video_jobs (
  id uuid primary key default gen_random_uuid(),
  asset_id uuid not null references public.video_assets(id) on delete cascade,
  status text not null default 'queued' check (status in ('queued','processing','done','failed')),
  attempts int not null default 0,
  run_after timestamptz not null default now(),
  locked_by text,
  locked_at timestamptz,
  logs text not null default '',
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index video_jobs_asset_idx on public.video_jobs (asset_id);
create index video_jobs_claim_idx on public.video_jobs (created_at) where status = 'queued';
create trigger trg_video_jobs_updated before update on public.video_jobs
  for each row execute function public.set_updated_at();

-- Worker claims the next job without races (FOR UPDATE SKIP LOCKED). Max 3 attempts.
create or replace function public.claim_next_video_job(p_worker_id text) returns public.video_jobs
language plpgsql security definer set search_path = public as $$
declare j public.video_jobs;
begin
  select * into j from public.video_jobs
   where status = 'queued' and run_after <= now() and attempts < 3
   order by created_at
   for update skip locked
   limit 1;
  if not found then
    return null;
  end if;
  update public.video_jobs
     set status = 'processing', locked_by = p_worker_id, locked_at = now(), attempts = attempts + 1
   where id = j.id
   returning * into j;
  update public.video_assets set status = 'processing' where id = j.asset_id;
  return j;
end $$;
revoke execute on function public.claim_next_video_job(text) from public, anon, authenticated;
grant execute on function public.claim_next_video_job(text) to service_role;

-- ================================================================ RLS
alter table public.rights_records enable row level security;
create policy "rights: reviewers read" on public.rights_records for select to authenticated
  using (public.has_any_role(array['rights_manager','super_admin']::public.app_role[]));
create policy "rights: reviewers insert" on public.rights_records for insert to authenticated
  with check (public.has_any_role(array['rights_manager','super_admin']::public.app_role[]));
create policy "rights: reviewers update" on public.rights_records for update to authenticated
  using (public.has_any_role(array['rights_manager','super_admin']::public.app_role[]))
  with check (public.has_any_role(array['rights_manager','super_admin']::public.app_role[]));

alter table public.access_rules enable row level security;
create policy "access_rules: visible with title" on public.access_rules for select to anon, authenticated
  using (public.title_visible(title_id));
create policy "access_rules: writers insert" on public.access_rules for insert to authenticated
  with check (public.has_any_role(array['content_admin','finance','super_admin']::public.app_role[]));
create policy "access_rules: writers update" on public.access_rules for update to authenticated
  using (public.has_any_role(array['content_admin','finance','super_admin']::public.app_role[]))
  with check (public.has_any_role(array['content_admin','finance','super_admin']::public.app_role[]));
create policy "access_rules: writers delete" on public.access_rules for delete to authenticated
  using (public.has_any_role(array['content_admin','finance','super_admin']::public.app_role[]));

-- encryption_keys: no policies, no privileges. Service role only.
alter table public.encryption_keys enable row level security;
revoke all on public.encryption_keys from anon, authenticated;

-- video_assets / video_jobs: admins may READ status; all writes go through the server (service role),
-- so nobody can mark an asset "ready" by hand and bypass the publishing guard.
alter table public.video_assets enable row level security;
create policy "video_assets: admins read" on public.video_assets for select to authenticated
  using (public.is_catalog_writer());
alter table public.video_jobs enable row level security;
create policy "video_jobs: admins read" on public.video_jobs for select to authenticated
  using (public.is_catalog_writer());
revoke insert, update, delete on public.video_assets, public.video_jobs from anon, authenticated;
revoke all on public.rights_records from anon;
