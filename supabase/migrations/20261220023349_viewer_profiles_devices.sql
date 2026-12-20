-- Viewer profiles (max 5 per account), parental controls (service-only), devices.

create table public.viewer_profiles (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  avatar text,
  is_kids boolean not null default false,
  max_age_rating public.age_rating not null default '16',
  ui_locale text not null default 'en',
  audio_locale text,
  subtitle_locale text,
  autoplay boolean not null default true,
  data_saver boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint kids_profile_age_limit check (not is_kids or max_age_rating in ('all','7','10'))
);
create index viewer_profiles_account_idx on public.viewer_profiles (account_id);
create trigger trg_viewer_profiles_updated before update on public.viewer_profiles
  for each row execute function public.set_updated_at();

create or replace function public.limit_viewer_profiles() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.viewer_profiles where account_id = new.account_id) >= 5 then
    raise exception 'PROFILE_LIMIT_REACHED' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger trg_viewer_profiles_limit before insert on public.viewer_profiles
  for each row execute function public.limit_viewer_profiles();

-- account_id is immutable
create or replace function public.keep_account_id() returns trigger
language plpgsql as $$
begin
  if new.account_id is distinct from old.account_id then
    raise exception 'ACCOUNT_ID_IMMUTABLE' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger trg_viewer_profiles_account_immutable before update on public.viewer_profiles
  for each row execute function public.keep_account_id();

-- Does the calling user own this viewer profile? SECURITY INVOKER: relies on viewer_profiles RLS.
create or replace function public.owns_profile(pid uuid) returns boolean
language sql stable as $$
  select exists (select 1 from public.viewer_profiles vp where vp.id = pid and vp.account_id = auth.uid());
$$;

-- PIN hash and lockout state: never readable from clients (server uses the service role).
create table public.parental_controls (
  account_id uuid primary key references auth.users(id) on delete cascade,
  pin_hash text not null,
  failed_attempts int not null default 0 check (failed_attempts >= 0),
  locked_until timestamptz,
  daily_limit_min int check (daily_limit_min is null or daily_limit_min between 0 and 1440),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger trg_parental_controls_updated before update on public.parental_controls
  for each row execute function public.set_updated_at();

create table public.devices (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references auth.users(id) on delete cascade,
  platform text not null check (platform in ('web','android','ios','tv','other')),
  name text,
  push_token text,
  last_seen_at timestamptz not null default now(),
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);
create index devices_account_idx on public.devices (account_id);

-- ---------------------------------------------------------------- RLS
alter table public.viewer_profiles enable row level security;
alter table public.parental_controls enable row level security;
alter table public.devices enable row level security;

create policy "viewer_profiles: owner select" on public.viewer_profiles for select to authenticated
  using (account_id = auth.uid());
create policy "viewer_profiles: owner insert" on public.viewer_profiles for insert to authenticated
  with check (account_id = auth.uid());
create policy "viewer_profiles: owner update" on public.viewer_profiles for update to authenticated
  using (account_id = auth.uid()) with check (account_id = auth.uid());
create policy "viewer_profiles: owner delete" on public.viewer_profiles for delete to authenticated
  using (account_id = auth.uid());

-- parental_controls: deliberately NO policies and no privileges for clients.
revoke all on public.parental_controls from anon, authenticated;

create policy "devices: owner select" on public.devices for select to authenticated
  using (account_id = auth.uid());
create policy "devices: owner delete" on public.devices for delete to authenticated
  using (account_id = auth.uid());

revoke all on public.viewer_profiles from anon;
revoke all on public.devices from anon;
revoke insert, update on public.devices from authenticated; -- registered/renamed by the server only
