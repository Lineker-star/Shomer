-- Phase 11 (R3): DRM flag, live events, collaborative "viewers also watched".

-- ------------------------------------------------------------ DRM
alter table public.titles add column drm_required boolean not null default false;

-- ------------------------------------------------------------ live events
create table public.live_events (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title text not null check (char_length(title) between 1 and 200),
  description text check (char_length(description) <= 4000),
  starts_at timestamptz not null,
  ends_at timestamptz,
  status text not null default 'scheduled' check (status in ('scheduled','live','ended','cancelled')),
  requirement text not null default 'free' check (requirement in ('free','plan')),
  age_rating public.age_rating not null default 'all',
  rights_confirmed boolean not null default false,
  rights_holder text check (char_length(rights_holder) <= 200),
  replay_title_id uuid references public.titles(id) on delete set null,
  is_demo boolean not null default false,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at is null or ends_at > starts_at)
);
create index live_events_status_idx on public.live_events (status, starts_at);
create trigger trg_live_events_updated before update on public.live_events
  for each row execute function public.set_updated_at();

-- The playback URL is a secret of the event: kept apart so the public table never exposes it.
create table public.live_event_streams (
  event_id uuid primary key references public.live_events(id) on delete cascade,
  provider text not null default 'external' check (provider in ('mock','external')),
  playback_url text not null check (playback_url = 'mock' or playback_url ~ '^https://'),
  updated_at timestamptz not null default now()
);

create table public.live_event_reminders (
  account_id uuid not null references auth.users(id) on delete cascade,
  event_id uuid not null references public.live_events(id) on delete cascade,
  notified_at timestamptz,
  created_at timestamptz not null default now(),
  primary key (account_id, event_id)
);

create table public.live_sessions (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.live_events(id) on delete cascade,
  account_id uuid not null references auth.users(id) on delete cascade,
  profile_id uuid references public.viewer_profiles(id) on delete set null,
  started_at timestamptz not null default now(),
  last_heartbeat_at timestamptz not null default now(),
  ended_at timestamptz
);
create index live_sessions_event_idx on public.live_sessions (event_id) where ended_at is null;
create index live_sessions_account_idx on public.live_sessions (account_id) where ended_at is null;

-- Going live needs confirmed rights and a stream.
create or replace function public.live_event_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'live' and (tg_op = 'INSERT' or old.status is distinct from 'live') then
    if not new.rights_confirmed then raise exception 'RIGHTS_NOT_CONFIRMED' using errcode = 'P0001'; end if;
    if not exists (select 1 from public.live_event_streams where event_id = new.id) then
      raise exception 'NO_STREAM' using errcode = 'P0001';
    end if;
  end if;
  return new;
end $$;
create trigger trg_live_event_guard before insert or update on public.live_events
  for each row execute function public.live_event_guard();

alter table public.live_events enable row level security;
create policy "live_events: public read" on public.live_events for select to anon, authenticated
  using (status in ('scheduled','live','ended'));
create policy "live_events: staff read all" on public.live_events for select to authenticated
  using (public.has_any_role(array['super_admin','content_admin']::public.app_role[]));
create policy "live_events: staff write" on public.live_events for all to authenticated
  using (public.has_any_role(array['super_admin','content_admin']::public.app_role[]))
  with check (public.has_any_role(array['super_admin','content_admin']::public.app_role[]));

alter table public.live_event_streams enable row level security;
create policy "live_event_streams: staff only" on public.live_event_streams for all to authenticated
  using (public.has_any_role(array['super_admin','content_admin']::public.app_role[]))
  with check (public.has_any_role(array['super_admin','content_admin']::public.app_role[]));

alter table public.live_event_reminders enable row level security;
create policy "live_event_reminders: own read" on public.live_event_reminders for select to authenticated
  using (account_id = (select auth.uid()));
create policy "live_event_reminders: own insert" on public.live_event_reminders for insert to authenticated
  with check (account_id = (select auth.uid()));
create policy "live_event_reminders: own delete" on public.live_event_reminders for delete to authenticated
  using (account_id = (select auth.uid()));

alter table public.live_sessions enable row level security; -- server only: no policies

revoke all on public.live_event_streams from anon;
revoke all on public.live_event_reminders from anon;
revoke all on public.live_sessions from anon, authenticated;
revoke insert, update, delete, truncate on public.live_events from anon;
revoke truncate on public.live_events from authenticated;
revoke truncate on public.live_event_streams from authenticated;
revoke update, truncate on public.live_event_reminders from authenticated;

insert into public.app_config (key, value, is_public, description) values
  ('features.live_events', 'false'::jsonb, true, 'Release 3 feature flag')
on conflict (key) do nothing;

-- ------------------------------------------------------------ "viewers also watched" (k-anonymous)
-- Aggregated co-viewing across non-kids profiles; a pair is only reported when at least 5 distinct profiles share it,
-- so no individual's history can be inferred. Returns published titles only.
create or replace function public.also_watched(p_title uuid, p_min int default 5)
returns table (title_id uuid, viewers bigint)
language sql stable security definer set search_path = public as $$
  select h2.title_id, count(distinct h2.profile_id) as viewers
  from public.watch_history h1
  join public.viewer_profiles vp on vp.id = h1.profile_id and vp.is_kids = false
  join public.watch_history h2 on h2.profile_id = h1.profile_id and h2.title_id <> h1.title_id
  join public.titles t on t.id = h2.title_id and t.status = 'published' and t.deleted_at is null
  where h1.title_id = p_title and h1.seconds_watched >= 60 and h2.seconds_watched >= 60
  group by h2.title_id
  having count(distinct h2.profile_id) >= greatest(p_min, 5)
  order by viewers desc
  limit 20;
$$;
revoke all on function public.also_watched(uuid, int) from public;
grant execute on function public.also_watched(uuid, int) to anon, authenticated;
