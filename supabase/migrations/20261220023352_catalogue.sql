-- Catalogue: titles, translations, seasons/episodes, artists, credits, taxonomy, artwork, collections.

-- Role-group helpers used by catalogue policies.
create or replace function public.is_catalog_writer() returns boolean
language sql stable security definer set search_path = public as $$
  select public.has_any_role(array['content_admin','super_admin']::public.app_role[]);
$$;
create or replace function public.is_catalog_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select public.has_any_role(array['content_admin','super_admin','rights_manager','kids_reviewer','translator']::public.app_role[]);
$$;
create or replace function public.is_translator_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select public.has_any_role(array['translator','content_admin','super_admin']::public.app_role[]);
$$;
revoke execute on function public.is_catalog_writer(), public.is_catalog_staff(), public.is_translator_staff() from public, anon;
grant execute on function public.is_catalog_writer(), public.is_catalog_staff(), public.is_translator_staff() to authenticated;

-- ---------------------------------------------------------------- reference data
create table public.countries (
  code text primary key check (code ~ '^[A-Z]{2}$'),
  name text not null,
  region text
);
create table public.languages (
  code text primary key,                 -- BCP-47
  english_name text not null,
  native_name text not null,
  dir text not null default 'ltr' check (dir in ('ltr','rtl'))
);
create table public.genres (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  sort int not null default 0
);
create table public.genre_translations (
  genre_id uuid not null references public.genres(id) on delete cascade,
  locale text not null,
  name text not null,
  primary key (genre_id, locale)
);
create table public.themes (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  sort int not null default 0
);
create table public.theme_translations (
  theme_id uuid not null references public.themes(id) on delete cascade,
  locale text not null,
  name text not null,
  primary key (theme_id, locale)
);

-- ---------------------------------------------------------------- titles
create table public.titles (
  id uuid primary key default gen_random_uuid(),
  type public.content_type not null,
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  original_title text not null,
  original_locale text not null default 'en',
  year int check (year is null or year between 1900 and 2100),
  duration_s int check (duration_s is null or duration_s > 0),
  age_rating public.age_rating not null default 'all',
  advisories text[] not null default '{}',
  is_kids_safe boolean not null default false,
  kids_review_status public.kids_review_status not null default 'none',
  status public.content_status not null default 'draft',
  published_at timestamptz,
  available_from timestamptz,
  available_until timestamptz,
  is_free boolean not null default false,
  featured_rank int,
  is_demo boolean not null default false,
  search_tsv tsvector,
  created_by uuid references auth.users(id) on delete set null,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint kids_types_are_kids_safe check (type not in ('kids_film','kids_series') or is_kids_safe),
  constraint availability_window check (available_until is null or available_from is null or available_until > available_from)
);
create index titles_status_idx on public.titles (status) where deleted_at is null;
create index titles_type_idx on public.titles (type);
create index titles_featured_idx on public.titles (featured_rank) where featured_rank is not null;
create index titles_search_idx on public.titles using gin (search_tsv);
create index titles_created_by_idx on public.titles (created_by);
create trigger trg_titles_updated before update on public.titles
  for each row execute function public.set_updated_at();

create table public.title_translations (
  title_id uuid not null references public.titles(id) on delete cascade,
  locale text not null,
  title text not null,
  tagline text,
  synopsis text,
  source public.translation_source not null default 'original',
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (title_id, locale)
);
create index title_translations_trgm_idx on public.title_translations using gin (title extensions.gin_trgm_ops);
create trigger trg_title_translations_updated before update on public.title_translations
  for each row execute function public.set_updated_at();

-- Search document: all translations + original title, accent-insensitive ('simple' config works for CJK/Arabic too).
create or replace function public.refresh_title_search(tid uuid) returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  update public.titles t
     set search_tsv = to_tsvector('simple', extensions.unaccent(
           coalesce(t.original_title, '') || ' ' ||
           coalesce((select string_agg(tr.title || ' ' || coalesce(tr.tagline, '') || ' ' || coalesce(tr.synopsis, ''), ' ')
                       from public.title_translations tr where tr.title_id = t.id), '')))
   where t.id = tid;
end $$;
revoke execute on function public.refresh_title_search(uuid) from public, anon, authenticated;

create or replace function public.trg_title_translations_search() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public.refresh_title_search(coalesce(new.title_id, old.title_id));
  return null;
end $$;
create trigger trg_title_translations_search after insert or update or delete on public.title_translations
  for each row execute function public.trg_title_translations_search();

create or replace function public.trg_titles_search() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public.refresh_title_search(new.id);
  return null;
end $$;
create trigger trg_titles_search_ins after insert on public.titles
  for each row execute function public.trg_titles_search();
create trigger trg_titles_search_upd after update of original_title on public.titles
  for each row when (old.original_title is distinct from new.original_title)
  execute function public.trg_titles_search();

-- Is this title visible to the calling role? SECURITY INVOKER: relies on titles RLS (published only for the public).
create or replace function public.title_visible(tid uuid) returns boolean
language sql stable as $$
  select exists (select 1 from public.titles t where t.id = tid);
$$;

-- ---------------------------------------------------------------- series structure
create table public.series_seasons (
  id uuid primary key default gen_random_uuid(),
  series_title_id uuid not null references public.titles(id) on delete cascade,
  number int not null check (number > 0),
  created_at timestamptz not null default now(),
  unique (series_title_id, number)
);
create table public.episodes (
  id uuid primary key default gen_random_uuid(),
  season_id uuid not null references public.series_seasons(id) on delete cascade,
  number int not null check (number > 0),
  duration_s int check (duration_s is null or duration_s > 0),
  status public.content_status not null default 'draft',
  intro_start_s int, intro_end_s int, credits_start_s int,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (season_id, number),
  constraint intro_order check (intro_end_s is null or intro_start_s is null or intro_end_s > intro_start_s)
);
create trigger trg_episodes_updated before update on public.episodes
  for each row execute function public.set_updated_at();
create table public.episode_translations (
  episode_id uuid not null references public.episodes(id) on delete cascade,
  locale text not null,
  title text not null,
  synopsis text,
  source public.translation_source not null default 'original',
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  primary key (episode_id, locale)
);

-- ---------------------------------------------------------------- people, artists, credits
create table public.artists (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  kind text not null default 'artist' check (kind in ('artist','choir','ministry','band')),
  name text not null,
  country_code text references public.countries(code),
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger trg_artists_updated before update on public.artists
  for each row execute function public.set_updated_at();
create table public.artist_translations (
  artist_id uuid not null references public.artists(id) on delete cascade,
  locale text not null,
  name text,
  bio text,
  source public.translation_source not null default 'original',
  primary key (artist_id, locale)
);
create table public.people (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  verified boolean not null default false,
  created_at timestamptz not null default now()
);
create table public.title_credits (
  id uuid primary key default gen_random_uuid(),
  title_id uuid not null references public.titles(id) on delete cascade,
  person_id uuid references public.people(id) on delete cascade,
  artist_id uuid references public.artists(id) on delete cascade,
  role text not null,
  character text,
  sort int not null default 0,
  constraint credit_has_subject check ((person_id is not null)::int + (artist_id is not null)::int = 1)
);
create index title_credits_title_idx on public.title_credits (title_id);
create index title_credits_person_idx on public.title_credits (person_id);
create index title_credits_artist_idx on public.title_credits (artist_id);

-- ---------------------------------------------------------------- taxonomy links
create table public.title_genres (
  title_id uuid not null references public.titles(id) on delete cascade,
  genre_id uuid not null references public.genres(id) on delete cascade,
  primary key (title_id, genre_id)
);
create index title_genres_genre_idx on public.title_genres (genre_id);
create table public.title_themes (
  title_id uuid not null references public.titles(id) on delete cascade,
  theme_id uuid not null references public.themes(id) on delete cascade,
  primary key (title_id, theme_id)
);
create index title_themes_theme_idx on public.title_themes (theme_id);
create table public.title_countries (
  title_id uuid not null references public.titles(id) on delete cascade,
  country_code text not null references public.countries(code),
  primary key (title_id, country_code)
);
create index title_countries_country_idx on public.title_countries (country_code);
create table public.title_audio_tracks (
  id uuid primary key default gen_random_uuid(),
  title_id uuid not null references public.titles(id) on delete cascade,
  locale text not null,
  label text,
  is_original boolean not null default false,
  unique (title_id, locale)
);
create table public.bible_references (
  id uuid primary key default gen_random_uuid(),
  title_id uuid not null references public.titles(id) on delete cascade,
  reference text not null check (char_length(reference) <= 120)
);
create index bible_references_title_idx on public.bible_references (title_id);

create table public.subtitle_tracks (
  id uuid primary key default gen_random_uuid(),
  title_id uuid references public.titles(id) on delete cascade,
  episode_id uuid references public.episodes(id) on delete cascade,
  locale text not null,
  status public.subtitle_status not null default 'draft_machine',
  r2_key text,
  source public.translation_source not null default 'machine',
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  constraint subtitle_one_parent check ((title_id is not null)::int + (episode_id is not null)::int = 1)
);
create index subtitle_tracks_title_idx on public.subtitle_tracks (title_id);
create index subtitle_tracks_episode_idx on public.subtitle_tracks (episode_id);

create table public.artwork (
  id uuid primary key default gen_random_uuid(),
  title_id uuid references public.titles(id) on delete cascade,
  artist_id uuid references public.artists(id) on delete cascade,
  kind public.artwork_kind not null,
  locale text,
  r2_key text,
  variants jsonb not null default '{}'::jsonb,
  blurhash text,
  created_at timestamptz not null default now(),
  constraint artwork_has_owner check ((title_id is not null)::int + (artist_id is not null)::int = 1)
);
create index artwork_title_idx on public.artwork (title_id);
create index artwork_artist_idx on public.artwork (artist_id);

-- ---------------------------------------------------------------- collections
create table public.collections (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  kind text not null default 'editorial' check (kind in ('editorial','playlist','hero')),
  sort int not null default 0,
  is_published boolean not null default false,
  is_demo boolean not null default false,
  created_at timestamptz not null default now()
);
create table public.collection_translations (
  collection_id uuid not null references public.collections(id) on delete cascade,
  locale text not null,
  name text not null,
  description text,
  primary key (collection_id, locale)
);
create table public.collection_items (
  collection_id uuid not null references public.collections(id) on delete cascade,
  title_id uuid not null references public.titles(id) on delete cascade,
  sort int not null default 0,
  primary key (collection_id, title_id)
);
create index collection_items_title_idx on public.collection_items (title_id);

-- ================================================================ RLS
-- Titles
alter table public.titles enable row level security;
create policy "titles: public reads published" on public.titles for select to anon, authenticated
  using (status = 'published' and deleted_at is null
         and (available_from is null or available_from <= now())
         and (available_until is null or available_until > now()));
create policy "titles: staff read all" on public.titles for select to authenticated
  using (public.is_catalog_staff());
create policy "titles: writers insert" on public.titles for insert to authenticated
  with check (public.is_catalog_writer());
create policy "titles: writers update" on public.titles for update to authenticated
  using (public.is_catalog_writer()) with check (public.is_catalog_writer());
-- no delete policy: titles are soft-deleted (deleted_at)

-- Reference tables: public read, writers write.
do $$
declare t text;
begin
  foreach t in array array['countries','languages','genres','themes','artists','people'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy %I on public.%I for select to anon, authenticated using (true)', t || ': public read', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (public.is_catalog_writer())', t || ': writers insert', t);
    execute format('create policy %I on public.%I for update to authenticated using (public.is_catalog_writer()) with check (public.is_catalog_writer())', t || ': writers update', t);
    execute format('create policy %I on public.%I for delete to authenticated using (public.is_catalog_writer())', t || ': writers delete', t);
  end loop;
  -- translation tables of reference data: public read, translators write.
  foreach t in array array['genre_translations','theme_translations','artist_translations'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy %I on public.%I for select to anon, authenticated using (true)', t || ': public read', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (public.is_translator_staff())', t || ': translators insert', t);
    execute format('create policy %I on public.%I for update to authenticated using (public.is_translator_staff()) with check (public.is_translator_staff())', t || ': translators update', t);
    execute format('create policy %I on public.%I for delete to authenticated using (public.is_translator_staff())', t || ': translators delete', t);
  end loop;
  -- tables that follow title visibility, written by catalogue writers.
  foreach t in array array['title_credits','title_genres','title_themes','title_countries','title_audio_tracks','bible_references','series_seasons'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy %I on public.%I for select to anon, authenticated using (public.title_visible(%s))', t || ': visible with title', t,
                   case when t = 'series_seasons' then 'series_title_id' else 'title_id' end);
    execute format('create policy %I on public.%I for insert to authenticated with check (public.is_catalog_writer())', t || ': writers insert', t);
    execute format('create policy %I on public.%I for update to authenticated using (public.is_catalog_writer()) with check (public.is_catalog_writer())', t || ': writers update', t);
    execute format('create policy %I on public.%I for delete to authenticated using (public.is_catalog_writer())', t || ': writers delete', t);
  end loop;
end $$;

-- title_translations: visible with title, translators write.
alter table public.title_translations enable row level security;
create policy "title_translations: visible with title" on public.title_translations for select to anon, authenticated
  using (public.title_visible(title_id));
create policy "title_translations: translators insert" on public.title_translations for insert to authenticated
  with check (public.is_translator_staff());
create policy "title_translations: translators update" on public.title_translations for update to authenticated
  using (public.is_translator_staff()) with check (public.is_translator_staff());
create policy "title_translations: translators delete" on public.title_translations for delete to authenticated
  using (public.is_translator_staff());

-- Episodes
alter table public.episodes enable row level security;
create policy "episodes: public reads published" on public.episodes for select to anon, authenticated
  using (status = 'published' and exists (select 1 from public.series_seasons s where s.id = season_id));
create policy "episodes: staff read all" on public.episodes for select to authenticated
  using (public.is_catalog_staff());
create policy "episodes: writers insert" on public.episodes for insert to authenticated
  with check (public.is_catalog_writer());
create policy "episodes: writers update" on public.episodes for update to authenticated
  using (public.is_catalog_writer()) with check (public.is_catalog_writer());
create policy "episodes: writers delete" on public.episodes for delete to authenticated
  using (public.is_catalog_writer());

alter table public.episode_translations enable row level security;
create policy "episode_translations: visible with episode" on public.episode_translations for select to anon, authenticated
  using (exists (select 1 from public.episodes e where e.id = episode_id));
create policy "episode_translations: translators insert" on public.episode_translations for insert to authenticated
  with check (public.is_translator_staff());
create policy "episode_translations: translators update" on public.episode_translations for update to authenticated
  using (public.is_translator_staff()) with check (public.is_translator_staff());
create policy "episode_translations: translators delete" on public.episode_translations for delete to authenticated
  using (public.is_translator_staff());

-- Subtitles: viewers only ever see APPROVED tracks of visible content.
alter table public.subtitle_tracks enable row level security;
create policy "subtitle_tracks: public reads approved" on public.subtitle_tracks for select to anon, authenticated
  using (status = 'approved'
         and ((title_id is not null and public.title_visible(title_id))
              or (episode_id is not null and exists (select 1 from public.episodes e where e.id = episode_id))));
create policy "subtitle_tracks: translators read all" on public.subtitle_tracks for select to authenticated
  using (public.is_translator_staff());
create policy "subtitle_tracks: translators insert" on public.subtitle_tracks for insert to authenticated
  with check (public.is_translator_staff());
create policy "subtitle_tracks: translators update" on public.subtitle_tracks for update to authenticated
  using (public.is_translator_staff()) with check (public.is_translator_staff());
create policy "subtitle_tracks: translators delete" on public.subtitle_tracks for delete to authenticated
  using (public.is_translator_staff());

-- Artwork
alter table public.artwork enable row level security;
create policy "artwork: visible" on public.artwork for select to anon, authenticated
  using (artist_id is not null or public.title_visible(title_id));
create policy "artwork: writers insert" on public.artwork for insert to authenticated with check (public.is_catalog_writer());
create policy "artwork: writers update" on public.artwork for update to authenticated
  using (public.is_catalog_writer()) with check (public.is_catalog_writer());
create policy "artwork: writers delete" on public.artwork for delete to authenticated using (public.is_catalog_writer());

-- Collections
alter table public.collections enable row level security;
create policy "collections: public reads published" on public.collections for select to anon, authenticated
  using (is_published);
create policy "collections: staff read all" on public.collections for select to authenticated using (public.is_catalog_staff());
create policy "collections: writers insert" on public.collections for insert to authenticated with check (public.is_catalog_writer());
create policy "collections: writers update" on public.collections for update to authenticated
  using (public.is_catalog_writer()) with check (public.is_catalog_writer());
create policy "collections: writers delete" on public.collections for delete to authenticated using (public.is_catalog_writer());

alter table public.collection_translations enable row level security;
create policy "collection_translations: visible" on public.collection_translations for select to anon, authenticated
  using (exists (select 1 from public.collections c where c.id = collection_id));
create policy "collection_translations: translators insert" on public.collection_translations for insert to authenticated
  with check (public.is_translator_staff());
create policy "collection_translations: translators update" on public.collection_translations for update to authenticated
  using (public.is_translator_staff()) with check (public.is_translator_staff());
create policy "collection_translations: translators delete" on public.collection_translations for delete to authenticated
  using (public.is_translator_staff());

alter table public.collection_items enable row level security;
create policy "collection_items: visible" on public.collection_items for select to anon, authenticated
  using (exists (select 1 from public.collections c where c.id = collection_id) and public.title_visible(title_id));
create policy "collection_items: writers insert" on public.collection_items for insert to authenticated with check (public.is_catalog_writer());
create policy "collection_items: writers update" on public.collection_items for update to authenticated
  using (public.is_catalog_writer()) with check (public.is_catalog_writer());
create policy "collection_items: writers delete" on public.collection_items for delete to authenticated using (public.is_catalog_writer());
