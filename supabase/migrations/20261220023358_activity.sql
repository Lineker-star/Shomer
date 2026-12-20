-- Viewer activity: progress, history, sessions, lists, favourites, playlists, follows, notifications.

create table public.watch_progress (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.viewer_profiles(id) on delete cascade,
  title_id uuid not null references public.titles(id) on delete cascade,
  episode_id uuid references public.episodes(id) on delete cascade,
  episode_key uuid generated always as (coalesce(episode_id, title_id)) stored,
  position_s int not null default 0 check (position_s >= 0),
  duration_s int check (duration_s is null or duration_s > 0),
  completed boolean not null default false,
  updated_at timestamptz not null default now(),
  unique (profile_id, episode_key)
);
create index watch_progress_title_idx on public.watch_progress (title_id);
create index watch_progress_episode_idx on public.watch_progress (episode_id);
create index watch_progress_recent_idx on public.watch_progress (profile_id, updated_at desc);
create trigger trg_watch_progress_updated before update on public.watch_progress
  for each row execute function public.set_updated_at();

create table public.watch_history (
  id bigint generated always as identity primary key,
  profile_id uuid not null references public.viewer_profiles(id) on delete cascade,
  title_id uuid not null references public.titles(id) on delete cascade,
  episode_id uuid references public.episodes(id) on delete set null,
  seconds_watched int not null default 0 check (seconds_watched >= 0),
  watched_at timestamptz not null default now()
);
create index watch_history_profile_idx on public.watch_history (profile_id, watched_at desc);
create index watch_history_title_idx on public.watch_history (title_id);
create index watch_history_episode_idx on public.watch_history (episode_id);

create table public.playback_sessions (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references auth.users(id) on delete cascade,
  profile_id uuid not null references public.viewer_profiles(id) on delete cascade,
  device_id uuid references public.devices(id) on delete set null,
  title_id uuid not null references public.titles(id) on delete cascade,
  episode_id uuid references public.episodes(id) on delete set null,
  started_at timestamptz not null default now(),
  last_heartbeat_at timestamptz not null default now(),
  ended_at timestamptz
);
create index playback_sessions_account_idx on public.playback_sessions (account_id) where ended_at is null;
create index playback_sessions_profile_idx on public.playback_sessions (profile_id);
create index playback_sessions_device_idx on public.playback_sessions (device_id);
create index playback_sessions_title_idx on public.playback_sessions (title_id);
create index playback_sessions_episode_idx on public.playback_sessions (episode_id);

create table public.list_items (
  profile_id uuid not null references public.viewer_profiles(id) on delete cascade,
  title_id uuid not null references public.titles(id) on delete cascade,
  added_at timestamptz not null default now(),
  primary key (profile_id, title_id)
);
create index list_items_title_idx on public.list_items (title_id);

create table public.favorites (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.viewer_profiles(id) on delete cascade,
  title_id uuid references public.titles(id) on delete cascade,
  artist_id uuid references public.artists(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint favorite_one_target check ((title_id is not null)::int + (artist_id is not null)::int = 1)
);
create unique index favorites_profile_title_uq on public.favorites (profile_id, title_id) where title_id is not null;
create unique index favorites_profile_artist_uq on public.favorites (profile_id, artist_id) where artist_id is not null;
create index favorites_title_idx on public.favorites (title_id);
create index favorites_artist_idx on public.favorites (artist_id);

create table public.playlists (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index playlists_account_idx on public.playlists (account_id);
create trigger trg_playlists_updated before update on public.playlists
  for each row execute function public.set_updated_at();
create table public.playlist_items (
  playlist_id uuid not null references public.playlists(id) on delete cascade,
  title_id uuid not null references public.titles(id) on delete cascade,
  position int not null default 0,
  primary key (playlist_id, title_id)
);
create index playlist_items_title_idx on public.playlist_items (title_id);

create table public.follows (
  profile_id uuid not null references public.viewer_profiles(id) on delete cascade,
  artist_id uuid references public.artists(id) on delete cascade,
  series_title_id uuid references public.titles(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint follow_one_target check ((artist_id is not null)::int + (series_title_id is not null)::int = 1)
);
create unique index follows_artist_uq on public.follows (profile_id, artist_id) where artist_id is not null;
create unique index follows_series_uq on public.follows (profile_id, series_title_id) where series_title_id is not null;
create index follows_artist_idx on public.follows (artist_id);
create index follows_series_idx on public.follows (series_title_id);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references auth.users(id) on delete cascade,
  category text not null,
  payload jsonb not null default '{}'::jsonb,   -- message key + params (localised at render time)
  dedupe_key text,
  delivery jsonb not null default '{}'::jsonb,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  unique (account_id, dedupe_key)
);
create index notifications_account_idx on public.notifications (account_id, created_at desc);

create table public.notification_prefs (
  account_id uuid not null references auth.users(id) on delete cascade,
  category text not null,
  in_app boolean not null default true,
  email boolean not null default true,
  push boolean not null default false,
  quiet_hours_start smallint check (quiet_hours_start between 0 and 23),
  quiet_hours_end smallint check (quiet_hours_end between 0 and 23),
  primary key (account_id, category)
);

create table public.search_queries_anon (
  id bigint generated always as identity primary key,
  query text not null check (char_length(query) <= 200),
  locale text,
  result_count int not null default 0,
  day date not null default current_date
);
create index search_queries_anon_day_idx on public.search_queries_anon (day);

-- ================================================================ RLS
-- Profile-scoped tables: the caller must own the viewer profile.
do $$
declare t text;
begin
  foreach t in array array['watch_progress','list_items','favorites','follows'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy %I on public.%I for select to authenticated using (public.owns_profile(profile_id))', t || ': owner select', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (public.owns_profile(profile_id))', t || ': owner insert', t);
    execute format('create policy %I on public.%I for update to authenticated using (public.owns_profile(profile_id)) with check (public.owns_profile(profile_id))', t || ': owner update', t);
    execute format('create policy %I on public.%I for delete to authenticated using (public.owns_profile(profile_id))', t || ': owner delete', t);
  end loop;
end $$;

-- watch_history is append-only for users: they may add rows and clear their history, never edit it.
alter table public.watch_history enable row level security;
create policy "watch_history: owner select" on public.watch_history for select to authenticated using (public.owns_profile(profile_id));
create policy "watch_history: owner insert" on public.watch_history for insert to authenticated with check (public.owns_profile(profile_id));
create policy "watch_history: owner delete" on public.watch_history for delete to authenticated using (public.owns_profile(profile_id));
revoke update on public.watch_history from authenticated;

-- Playback sessions are created/closed by the server; users can only read their own.
alter table public.playback_sessions enable row level security;
create policy "playback_sessions: owner select" on public.playback_sessions for select to authenticated using (account_id = auth.uid());
revoke insert, update, delete on public.playback_sessions from authenticated;

alter table public.playlists enable row level security;
create policy "playlists: owner select" on public.playlists for select to authenticated using (account_id = auth.uid());
create policy "playlists: owner insert" on public.playlists for insert to authenticated with check (account_id = auth.uid());
create policy "playlists: owner update" on public.playlists for update to authenticated using (account_id = auth.uid()) with check (account_id = auth.uid());
create policy "playlists: owner delete" on public.playlists for delete to authenticated using (account_id = auth.uid());

alter table public.playlist_items enable row level security;
create policy "playlist_items: owner select" on public.playlist_items for select to authenticated
  using (exists (select 1 from public.playlists p where p.id = playlist_id));
create policy "playlist_items: owner insert" on public.playlist_items for insert to authenticated
  with check (exists (select 1 from public.playlists p where p.id = playlist_id));
create policy "playlist_items: owner update" on public.playlist_items for update to authenticated
  using (exists (select 1 from public.playlists p where p.id = playlist_id))
  with check (exists (select 1 from public.playlists p where p.id = playlist_id));
create policy "playlist_items: owner delete" on public.playlist_items for delete to authenticated
  using (exists (select 1 from public.playlists p where p.id = playlist_id));

alter table public.notifications enable row level security;
create policy "notifications: owner select" on public.notifications for select to authenticated using (account_id = auth.uid());
create policy "notifications: owner update" on public.notifications for update to authenticated
  using (account_id = auth.uid()) with check (account_id = auth.uid());
create policy "notifications: owner delete" on public.notifications for delete to authenticated using (account_id = auth.uid());
revoke insert on public.notifications from authenticated;

alter table public.notification_prefs enable row level security;
create policy "notification_prefs: owner select" on public.notification_prefs for select to authenticated using (account_id = auth.uid());
create policy "notification_prefs: owner insert" on public.notification_prefs for insert to authenticated with check (account_id = auth.uid());
create policy "notification_prefs: owner update" on public.notification_prefs for update to authenticated
  using (account_id = auth.uid()) with check (account_id = auth.uid());
create policy "notification_prefs: owner delete" on public.notification_prefs for delete to authenticated using (account_id = auth.uid());

alter table public.search_queries_anon enable row level security;
create policy "search_queries_anon: analysts read" on public.search_queries_anon for select to authenticated
  using (public.has_any_role(array['analyst','super_admin']::public.app_role[]));
revoke all on public.search_queries_anon from anon;
revoke insert, update, delete on public.search_queries_anon from authenticated;
