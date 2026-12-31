-- Catalogue management: scheduled publishing, "coming soon", campaigns, home page order, explore facets.

-- ------------------------------------------------------------ publish at a chosen date
alter table public.titles
  add column if not exists publish_at timestamptz,
  add column if not exists publish_error text,
  add column if not exists announce boolean not null default false;
alter table public.episodes
  add column if not exists publish_at timestamptz,
  add column if not exists publish_error text;
comment on column public.titles.announce is 'Show the scheduled title under "Coming soon" before it is published';

create index if not exists titles_publish_at_idx on public.titles (publish_at) where status = 'scheduled';
create index if not exists episodes_publish_at_idx on public.episodes (publish_at) where status = 'scheduled';

-- A scheduled row always has a date; any other status has none.
create or replace function public.keep_schedule_fields() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.status = 'scheduled' then
    if new.publish_at is null then
      raise exception 'PUBLISH_DATE_REQUIRED' using errcode = 'P0001';
    end if;
    if tg_op = 'UPDATE' and (old.status is distinct from new.status or old.publish_at is distinct from new.publish_at) then
      new.publish_error := null;
    end if;
  else
    new.publish_at := null;
    new.publish_error := null;
  end if;
  return new;
end $$;
revoke all on function public.keep_schedule_fields() from public, anon, authenticated;

create trigger trg_title_schedule before insert or update on public.titles
  for each row execute function public.keep_schedule_fields();
create trigger trg_episode_schedule before insert or update on public.episodes
  for each row execute function public.keep_schedule_fields();

-- Publishes everything that is due. The usual guards apply (ready video, kids review): a refused row stays scheduled, keeps
-- the reason for the admin page, and is tried again on the next run, so fixing the cause is enough.
create or replace function public.publish_due() returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  r record;
  n_titles int := 0; n_episodes int := 0; n_refused int := 0;
begin
  for r in select id from public.titles
            where status = 'scheduled' and publish_at <= now() and deleted_at is null
            order by publish_at for update skip locked loop
    begin
      update public.titles set status = 'published' where id = r.id;
      n_titles := n_titles + 1;
    exception when others then
      n_refused := n_refused + 1;
      update public.titles set publish_error = left(sqlerrm, 200)
       where id = r.id and publish_error is distinct from left(sqlerrm, 200);
      continue;
    end;
    begin
      perform public.notify_new_title(r.id);
    exception when others then null; -- announcements never block publishing
    end;
  end loop;

  for r in select id from public.episodes
            where status = 'scheduled' and publish_at <= now()
            order by publish_at for update skip locked loop
    begin
      update public.episodes set status = 'published' where id = r.id;
      n_episodes := n_episodes + 1;
    exception when others then
      n_refused := n_refused + 1;
      update public.episodes set publish_error = left(sqlerrm, 200)
       where id = r.id and publish_error is distinct from left(sqlerrm, 200);
    end;
  end loop;
  return jsonb_build_object('titles', n_titles, 'episodes', n_episodes, 'refused', n_refused);
end $$;
revoke all on function public.publish_due() from public, anon, authenticated;
grant execute on function public.publish_due() to service_role;

select cron.schedule('shomer-publish-due', '* * * * *', $$select public.publish_due()$$);
-- The scheduler keeps a row per run for ever; a week is enough to investigate a problem.
select cron.schedule('shomer-cron-history', '17 3 * * *',
  $$delete from cron.job_run_details where end_time < now() - interval '7 days'$$);

-- Scheduled titles are invisible to visitors (RLS). This returns only what a "Coming soon" card shows, and only for titles
-- the staff chose to announce.
create or replace function public.coming_soon(p_limit int default 12)
returns table (slug text, type text, original_title text, original_locale text, publish_at timestamptz,
               age_rating text, kids_approved boolean, is_demo boolean, translations jsonb, poster jsonb)
language sql stable security definer set search_path = public as $$
  select t.slug, t.type::text, t.original_title, t.original_locale, t.publish_at, t.age_rating::text,
         t.is_kids_safe and t.kids_review_status = 'approved', t.is_demo,
         coalesce((select jsonb_agg(jsonb_build_object('locale', x.locale, 'title', x.title, 'tagline', x.tagline))
                     from public.title_translations x where x.title_id = t.id), '[]'::jsonb),
         (select a.variants from public.artwork a where a.title_id = t.id and a.kind = 'poster' limit 1)
    from public.titles t
   where t.status = 'scheduled' and t.announce and t.deleted_at is null and t.publish_at > now()
   order by t.publish_at
   limit least(greatest(p_limit, 1), 50);
$$;
revoke all on function public.coming_soon(int) from public;
grant execute on function public.coming_soon(int) to anon, authenticated, service_role;

-- ------------------------------------------------------------ campaigns and home page order
alter table public.collections
  add column if not exists starts_at timestamptz,
  add column if not exists ends_at timestamptz,
  add column if not exists home_sort int,
  add column if not exists locales text[] not null default '{}',
  add column if not exists countries text[] not null default '{}',
  add constraint collections_window_check check (starts_at is null or ends_at is null or ends_at > starts_at);
comment on column public.collections.home_sort is 'Position on the home page; null = not on the home page';
comment on column public.collections.locales is 'Site languages that see it on the home page; empty = all';
comment on column public.collections.countries is 'Visitor countries that see it on the home page; empty = all';

drop policy "collections: public reads published" on public.collections;
create policy "collections: public reads published" on public.collections for select to anon, authenticated
  using (is_published and (starts_at is null or starts_at <= now()) and (ends_at is null or ends_at > now()));

create table public.home_rails (
  key text primary key check (key ~ '^[a-z0-9_]{2,40}$'),
  sort int not null,
  is_visible boolean not null default true
);
alter table public.home_rails enable row level security;
-- Not sensitive: it is the order of the public home page.
create policy "home_rails: public read" on public.home_rails for select to anon, authenticated using (true);
create policy "home_rails: writers update" on public.home_rails for update to authenticated
  using (public.is_catalog_writer()) with check (public.is_catalog_writer());
revoke insert, update, delete, truncate on public.home_rails from anon;
revoke insert, delete, truncate on public.home_rails from authenticated;
insert into public.home_rails (key, sort) values
  ('continue', 10), ('because', 20), ('new_episodes', 30), ('local', 40), ('top10', 50), ('featured', 60), ('films', 70),
  ('series', 80), ('kids', 90), ('music', 100), ('africa', 110), ('world', 120), ('newest', 130);

-- ------------------------------------------------------------ explore filters
create or replace function public.explore_facets(p_demo boolean default true) returns jsonb
language sql stable security definer set search_path = public as $$
  with v as (
    select id, original_locale, year from public.titles
     where status = 'published' and deleted_at is null and (p_demo or not is_demo)
       and (available_from is null or available_from <= now())
       and (available_until is null or available_until > now())
  ), subs as (
    select s.locale from public.subtitle_tracks s join v on v.id = s.title_id where s.status = 'approved'
    union
    select s.locale from public.subtitle_tracks s
      join public.episodes e on e.id = s.episode_id and e.status = 'published'
      join public.series_seasons ss on ss.id = e.season_id
      join v on v.id = ss.series_title_id where s.status = 'approved'
  )
  select jsonb_build_object(
    'languages', coalesce((select jsonb_agg(l order by l) from (
        select original_locale l from v union
        select a.locale from public.title_audio_tracks a join v on v.id = a.title_id) q where l is not null), '[]'::jsonb),
    'subtitles', coalesce((select jsonb_agg(locale order by locale) from subs), '[]'::jsonb),
    'countries', coalesce((select jsonb_agg(c order by c) from (
        select distinct tc.country_code c from public.title_countries tc join v on v.id = tc.title_id) q), '[]'::jsonb),
    'themes', coalesce((select jsonb_agg(s) from (
        select distinct th.slug s from public.title_themes tt join v on v.id = tt.title_id
          join public.themes th on th.id = tt.theme_id) q), '[]'::jsonb),
    'years', coalesce((select jsonb_agg(y order by y desc) from (
        select distinct year y from v where year is not null) q), '[]'::jsonb));
$$;
revoke all on function public.explore_facets(boolean) from public;
grant execute on function public.explore_facets(boolean) to anon, authenticated, service_role;

-- Which visible titles have a file that can be saved to a device. Video rows and rights stay private: only slugs come out,
-- and the download itself is still decided per viewer.
create or replace function public.downloadable_titles() returns setof text
language sql stable security definer set search_path = public as $$
  select t.slug from public.titles t
   where t.status = 'published' and t.deleted_at is null and not t.drm_required
     and (t.available_from is null or t.available_from <= now())
     and (t.available_until is null or t.available_until > now())
     and exists (
       select 1 from public.video_assets v
        where v.kind = 'main' and v.status = 'ready' and v.delivery = 'direct'
          and (v.title_id = t.id or v.episode_id in (
            select e.id from public.episodes e join public.series_seasons s on s.id = e.season_id
             where s.series_title_id = t.id and e.status = 'published')))
     and (not exists (select 1 from public.rights_records r where r.title_id = t.id and r.status in ('approved','blocked'))
          or exists (select 1 from public.rights_records r
                      where r.title_id = t.id and r.status = 'approved' and r.allow_download
                        and r.starts_at <= now() and (r.ends_at is null or r.ends_at > now())));
$$;
revoke all on function public.downloadable_titles() from public;
grant execute on function public.downloadable_titles() to anon, authenticated, service_role;
