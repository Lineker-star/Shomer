-- Foundation: extensions, enums (SPEC 12.2), identity core, role helpers, immutable audit log.

create extension if not exists pg_trgm with schema extensions;
create extension if not exists unaccent with schema extensions;
create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------- enums
create type public.app_role as enum ('super_admin','content_admin','rights_manager','kids_reviewer','translator','support_agent','finance','analyst','partner');
create type public.content_type as enum ('film','series','music_video','kids_film','kids_series','documentary','teaching','short','trailer');
create type public.content_status as enum ('draft','in_review','scheduled','published','unpublished','archived');
create type public.rights_status as enum ('pending','approved','blocked','expired');
create type public.video_status as enum ('awaiting_upload','uploading','queued','processing','ready','failed');
create type public.age_rating as enum ('all','7','10','13','16');
create type public.tx_status as enum ('pending','succeeded','failed','cancelled','refunded','disputed','expired');
create type public.sub_status as enum ('active','grace','expired','cancelled');
create type public.translation_source as enum ('original','human','machine');
create type public.access_action as enum ('view_metadata','stream','download','trailer','audio_only');
-- additional enums used by the schema
create type public.kids_review_status as enum ('none','pending','approved','rejected');
create type public.access_requirement as enum ('free','plan','rental','purchase');
create type public.video_kind as enum ('main','trailer','audio_only','offline_mp4');
create type public.subtitle_status as enum ('draft_machine','in_review','approved','rejected');
create type public.artwork_kind as enum ('poster','backdrop','logo','thumb','kids_tile');
create type public.account_status as enum ('active','suspended');

-- ---------------------------------------------------------------- generic helpers
create or replace function public.set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ---------------------------------------------------------------- identity core
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text check (display_name is null or char_length(display_name) between 1 and 80),
  country text check (country is null or country ~ '^[A-Z]{2}$'),
  default_locale text not null default 'en',
  status public.account_status not null default 'active',
  suspended_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger trg_profiles_updated before update on public.profiles
  for each row execute function public.set_updated_at();

create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.app_role not null,
  granted_by uuid references auth.users(id) on delete set null,
  granted_at timestamptz not null default now(),
  revoked_at timestamptz
);
create unique index user_roles_active_uq on public.user_roles (user_id, role) where revoked_at is null;
create index user_roles_user_idx on public.user_roles (user_id);

-- Role helpers (SPEC 12.4). SECURITY DEFINER so RLS policies can call them without recursion.
create or replace function public.has_role(r public.app_role) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles ur
                 where ur.user_id = auth.uid() and ur.role = r and ur.revoked_at is null);
$$;

create or replace function public.has_any_role(roles public.app_role[]) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles ur
                 where ur.user_id = auth.uid() and ur.role = any (roles) and ur.revoked_at is null);
$$;

-- New auth user => profile row.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, nullif(left(coalesce(new.raw_user_meta_data ->> 'display_name', ''), 80), ''))
  on conflict (id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------- audit log (append-only)
create table public.admin_audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid,                       -- no FK: the log must survive user deletion
  action text not null,
  entity_type text,
  entity_id text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index admin_audit_logs_created_idx on public.admin_audit_logs (created_at desc);
create index admin_audit_logs_entity_idx on public.admin_audit_logs (entity_type, entity_id);
create index admin_audit_logs_actor_idx on public.admin_audit_logs (actor_id);

create or replace function public.audit_immutable() returns trigger
language plpgsql as $$
begin
  raise exception 'AUDIT_LOG_IMMUTABLE' using errcode = 'P0001';
end $$;

create trigger trg_audit_no_update before update or delete on public.admin_audit_logs
  for each row execute function public.audit_immutable();
create trigger trg_audit_no_truncate before truncate on public.admin_audit_logs
  for each statement execute function public.audit_immutable();

-- Only staff may write audit entries through this function; the override marker is reserved.
create or replace function public.log_admin_action(
  p_action text, p_entity_type text default null, p_entity_id text default null, p_details jsonb default '{}'::jsonb
) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or not public.has_any_role(array['super_admin','content_admin','rights_manager','kids_reviewer','translator','support_agent','finance']::public.app_role[]) then
    raise exception 'NOT_AUTHORISED' using errcode = '42501';
  end if;
  if p_action = 'dual_control_override' then
    raise exception 'RESERVED_ACTION' using errcode = '42501';
  end if;
  insert into public.admin_audit_logs (actor_id, action, entity_type, entity_id, details)
  values (auth.uid(), p_action, p_entity_type, p_entity_id, coalesce(p_details, '{}'::jsonb));
end $$;

-- ---------------------------------------------------------------- role-change guards + audit
create or replace function public.guard_role_change() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  -- Service role / migrations (auth.uid() is null) are trusted; the bootstrap CLI checks for an existing super_admin itself.
  if auth.uid() is not null then
    if new.user_id = auth.uid() then
      raise exception 'SELF_ROLE_CHANGE_FORBIDDEN' using errcode = '42501';
    end if;
    if not public.has_role('super_admin') then
      raise exception 'NOT_AUTHORISED' using errcode = '42501';
    end if;
    if tg_op = 'INSERT' then
      new.granted_by := auth.uid();
      new.granted_at := now();
    end if;
  end if;
  return new;
end $$;

create trigger trg_user_roles_guard before insert or update on public.user_roles
  for each row execute function public.guard_role_change();

create or replace function public.audit_role_change() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.admin_audit_logs (actor_id, action, entity_type, entity_id, details)
  values (
    auth.uid(),
    case when tg_op = 'INSERT' then 'role.grant' else 'role.update' end,
    'user_role', new.id::text,
    jsonb_build_object('user_id', new.user_id, 'role', new.role, 'revoked_at', new.revoked_at)
  );
  return new;
end $$;

create trigger trg_user_roles_audit after insert or update on public.user_roles
  for each row execute function public.audit_role_change();

-- Guard profile status changes: only support/super_admin may suspend.
create or replace function public.guard_profile_update() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null
     and (new.status is distinct from old.status or new.suspended_reason is distinct from old.suspended_reason)
     and not public.has_any_role(array['super_admin','support_agent']::public.app_role[]) then
    raise exception 'NOT_AUTHORISED' using errcode = '42501';
  end if;
  if new.id is distinct from old.id then
    raise exception 'ID_IMMUTABLE' using errcode = '42501';
  end if;
  return new;
end $$;

create trigger trg_profiles_guard before update on public.profiles
  for each row execute function public.guard_profile_update();

-- ---------------------------------------------------------------- RLS
alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;
alter table public.admin_audit_logs enable row level security;

create policy "profiles: owner select" on public.profiles for select to authenticated
  using (id = auth.uid());
create policy "profiles: support select" on public.profiles for select to authenticated
  using (public.has_any_role(array['super_admin','support_agent']::public.app_role[]));
create policy "profiles: owner update" on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());
create policy "profiles: support update" on public.profiles for update to authenticated
  using (public.has_any_role(array['super_admin','support_agent']::public.app_role[]))
  with check (public.has_any_role(array['super_admin','support_agent']::public.app_role[]));

create policy "user_roles: select own or super_admin" on public.user_roles for select to authenticated
  using (user_id = auth.uid() or public.has_role('super_admin'));
create policy "user_roles: super_admin grants" on public.user_roles for insert to authenticated
  with check (public.has_role('super_admin') and user_id <> auth.uid());
create policy "user_roles: super_admin revokes" on public.user_roles for update to authenticated
  using (public.has_role('super_admin') and user_id <> auth.uid())
  with check (public.has_role('super_admin') and user_id <> auth.uid());

create policy "audit: super_admin read" on public.admin_audit_logs for select to authenticated
  using (public.has_role('super_admin'));

-- Privileges: nobody writes the audit log directly; users never delete profiles/roles via the API.
revoke all on public.admin_audit_logs from anon, authenticated;
grant select on public.admin_audit_logs to authenticated;
revoke all on public.user_roles from anon;
revoke delete on public.user_roles from authenticated;
revoke all on public.profiles from anon;
revoke insert, delete on public.profiles from authenticated;

revoke execute on function public.log_admin_action(text, text, text, jsonb) from public, anon;
grant execute on function public.log_admin_action(text, text, text, jsonb) to authenticated;
revoke execute on function public.has_role(public.app_role) from public, anon;
grant execute on function public.has_role(public.app_role) to authenticated;
revoke execute on function public.has_any_role(public.app_role[]) from public, anon;
grant execute on function public.has_any_role(public.app_role[]) to authenticated;
