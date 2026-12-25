-- Community (comments + likes), traffic analytics and the sign-up helper.

-- ---------------------------------------------------------------- comments
create table public.title_comments (
  id uuid primary key default gen_random_uuid(),
  title_id uuid not null references public.titles(id) on delete cascade,
  profile_id uuid not null references public.viewer_profiles(id) on delete cascade,
  account_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 1000),
  created_at timestamptz not null default now(),
  hidden_at timestamptz
);
create index title_comments_title_idx on public.title_comments (title_id, created_at desc);
create index title_comments_profile_idx on public.title_comments (profile_id);
create index title_comments_account_idx on public.title_comments (account_id);

create table public.comment_likes (
  comment_id uuid not null references public.title_comments(id) on delete cascade,
  profile_id uuid not null references public.viewer_profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (comment_id, profile_id)
);
create index comment_likes_profile_idx on public.comment_likes (profile_id);

alter table public.title_comments enable row level security;
alter table public.comment_likes enable row level security;
revoke all on public.title_comments, public.comment_likes from anon;
create policy "title_comments: owner insert" on public.title_comments for insert to authenticated
  with check (account_id = (select auth.uid()) and public.owns_profile(profile_id));
create policy "title_comments: owner or staff delete" on public.title_comments for delete to authenticated
  using (account_id = (select auth.uid()) or public.has_any_role(array['super_admin','content_admin']::public.app_role[]));
create policy "title_comments: owner select" on public.title_comments for select to authenticated
  using (account_id = (select auth.uid()) or public.has_any_role(array['super_admin','content_admin']::public.app_role[]));
create policy "comment_likes: owner select" on public.comment_likes for select to authenticated
  using (public.owns_profile(profile_id));
create policy "comment_likes: owner insert" on public.comment_likes for insert to authenticated
  with check (public.owns_profile(profile_id));
create policy "comment_likes: owner delete" on public.comment_likes for delete to authenticated
  using (public.owns_profile(profile_id));

-- Public read of a title's discussion: names and text only, never account ids.
create or replace function public.title_comments_list(p_title uuid, p_profile uuid default null, p_limit int default 50)
returns table (id uuid, name text, avatar text, body text, created_at timestamptz, likes bigint, mine boolean, liked boolean)
language sql stable security definer set search_path = public as $$
  select c.id, vp.name, vp.avatar, c.body, c.created_at,
         (select count(*) from public.comment_likes l where l.comment_id = c.id),
         (c.account_id = (select auth.uid())),
         (p_profile is not null and public.owns_profile(p_profile)
            and exists (select 1 from public.comment_likes l where l.comment_id = c.id and l.profile_id = p_profile))
    from public.title_comments c
    join public.viewer_profiles vp on vp.id = c.profile_id
   where c.title_id = p_title and c.hidden_at is null
   order by c.created_at desc
   limit greatest(1, least(coalesce(p_limit, 50), 100));
$$;
grant execute on function public.title_comments_list(uuid, uuid, int) to anon, authenticated;

-- ---------------------------------------------------------------- traffic
create table public.analytics_events (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  kind text not null check (kind in ('page_view','click')),
  path text not null check (char_length(path) <= 300),
  visitor text not null check (char_length(visitor) <= 64),
  account_id uuid references auth.users(id) on delete set null,
  title_slug text check (title_slug is null or char_length(title_slug) <= 120)
);
create index analytics_events_at_idx on public.analytics_events (at desc);
create index analytics_events_account_idx on public.analytics_events (account_id);
alter table public.analytics_events enable row level security;
revoke all on public.analytics_events from anon, authenticated;

create or replace function public.admin_traffic(p_days int default 30)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  d int := greatest(1, least(coalesce(p_days, 30), 365));
  since timestamptz := now() - make_interval(days => d);
begin
  if auth.uid() is null or not public.has_any_role(array['super_admin','content_admin','analyst','finance']::public.app_role[]) then
    raise exception 'NOT_AUTHORISED' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'page_views', (select count(*) from public.analytics_events where kind = 'page_view' and at >= since),
    'clicks', (select count(*) from public.analytics_events where kind = 'click' and at >= since),
    'visitors', (select count(distinct visitor) from public.analytics_events where at >= since),
    'guest_visitors', (select count(distinct visitor) from public.analytics_events e where e.at >= since
        and not exists (select 1 from public.analytics_events x where x.visitor = e.visitor and x.at >= since and x.account_id is not null)),
    'signed_in_visitors', (select count(distinct account_id) from public.analytics_events where at >= since and account_id is not null),
    'total_users', (select count(*) from public.profiles),
    'new_users', (select count(*) from public.profiles where created_at >= since),
    'streams', (select count(*) from public.playback_sessions where started_at >= since),
    'streamers', (select count(distinct account_id) from public.playback_sessions where started_at >= since),
    'downloads', (select count(*) from public.download_licences where issued_at >= since),
    'comments', (select count(*) from public.title_comments where created_at >= since),
    'ratings', (select count(*) from public.title_ratings where updated_at >= since),
    'daily', coalesce((
      select jsonb_agg(jsonb_build_object('day', g.day, 'views', coalesce(v.views, 0), 'clicks', coalesce(v.clicks, 0),
               'visitors', coalesce(v.visitors, 0), 'streams', coalesce(s.streams, 0)) order by g.day)
        from generate_series(current_date - (d - 1), current_date, interval '1 day') as g(day)
        left join (select at::date as day, count(*) filter (where kind = 'page_view') as views,
                          count(*) filter (where kind = 'click') as clicks, count(distinct visitor) as visitors
                     from public.analytics_events where at >= since group by 1) v on v.day = g.day::date
        left join (select started_at::date as day, count(*) as streams
                     from public.playback_sessions where started_at >= since group by 1) s on s.day = g.day::date), '[]'::jsonb),
    'top_pages', coalesce((
      select jsonb_agg(jsonb_build_object('path', t.path, 'views', t.n) order by t.n desc)
        from (select path, count(*) n from public.analytics_events where kind = 'page_view' and at >= since
               group by path order by n desc limit 10) t), '[]'::jsonb),
    'top_clicked', coalesce((
      select jsonb_agg(jsonb_build_object('slug', t.title_slug, 'clicks', t.n) order by t.n desc)
        from (select title_slug, count(*) n from public.analytics_events
               where kind = 'click' and title_slug is not null and at >= since
               group by title_slug order by n desc limit 10) t), '[]'::jsonb)
  );
end;
$$;
revoke execute on function public.admin_traffic(int) from public, anon;
grant execute on function public.admin_traffic(int) to authenticated;

-- ---------------------------------------------------------------- sign-up helper (service role only)
create or replace function public.auth_user_state(p_email text)
returns table (id uuid, confirmed boolean)
language sql stable security definer set search_path = public, auth as $$
  select u.id, (u.email_confirmed_at is not null) from auth.users u where lower(u.email) = lower(p_email) limit 1;
$$;
revoke execute on function public.auth_user_state(text) from public, anon, authenticated;
grant execute on function public.auth_user_state(text) to service_role;
