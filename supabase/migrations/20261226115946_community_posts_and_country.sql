-- Social + local layer: community posts (testimonies, prayer requests, recommendations, questions), and a coarse
-- country on anonymous traffic so the home page can show what is popular in the visitor's own country.

-- ---------------------------------------------------------------- country on traffic (coarse, never personal)
alter table public.analytics_events add column country text check (country is null or country ~ '^[A-Z]{2}$');
create index analytics_events_country_idx on public.analytics_events (country, at desc) where country is not null;

create or replace function public.popular_in_country(p_country text, p_days int default 14, p_limit int default 12)
returns table (title_slug text, hits bigint, visitors bigint)
language sql stable security definer set search_path = public as $$
  select e.title_slug, count(*), count(distinct e.visitor)
    from public.analytics_events e
   where e.kind = 'click' and e.title_slug is not null and e.country = upper(p_country)
     and e.at >= now() - make_interval(days => greatest(1, least(coalesce(p_days, 14), 90)))
   group by e.title_slug
  having count(distinct e.visitor) >= 2
   order by count(*) desc
   limit greatest(1, least(coalesce(p_limit, 12), 30));
$$;
grant execute on function public.popular_in_country(text, int, int) to anon, authenticated;

-- ---------------------------------------------------------------- community posts
create table public.community_posts (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.viewer_profiles(id) on delete cascade,
  account_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('testimony','prayer','recommendation','question')),
  body text not null check (char_length(body) between 1 and 600),
  title_id uuid references public.titles(id) on delete set null,
  created_at timestamptz not null default now(),
  hidden_at timestamptz
);
create index community_posts_recent_idx on public.community_posts (created_at desc) where hidden_at is null;
create index community_posts_profile_idx on public.community_posts (profile_id);
create index community_posts_account_idx on public.community_posts (account_id);
create index community_posts_title_idx on public.community_posts (title_id);

create table public.post_likes (
  post_id uuid not null references public.community_posts(id) on delete cascade,
  profile_id uuid not null references public.viewer_profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, profile_id)
);
create index post_likes_profile_idx on public.post_likes (profile_id);

alter table public.community_posts enable row level security;
alter table public.post_likes enable row level security;
revoke all on public.community_posts, public.post_likes from anon;
create policy "community_posts: owner insert" on public.community_posts for insert to authenticated
  with check (account_id = (select auth.uid()) and public.owns_profile(profile_id));
create policy "community_posts: owner or staff delete" on public.community_posts for delete to authenticated
  using (account_id = (select auth.uid()) or public.has_any_role(array['super_admin','content_admin']::public.app_role[]));
create policy "community_posts: owner select" on public.community_posts for select to authenticated
  using (account_id = (select auth.uid()) or public.has_any_role(array['super_admin','content_admin']::public.app_role[]));
create policy "post_likes: owner select" on public.post_likes for select to authenticated
  using (public.owns_profile(profile_id));
create policy "post_likes: owner insert" on public.post_likes for insert to authenticated
  with check (public.owns_profile(profile_id));
create policy "post_likes: owner delete" on public.post_likes for delete to authenticated
  using (public.owns_profile(profile_id));

-- Public read: names, avatar and text only (never account ids), Kids profiles' posts cannot exist (checked in the app and below).
create or replace function public.community_feed(p_kind text default null, p_profile uuid default null, p_limit int default 30)
returns table (id uuid, kind text, name text, avatar text, body text, created_at timestamptz, likes bigint,
               mine boolean, liked boolean, title_slug text, title_name text)
language sql stable security definer set search_path = public as $$
  select p.id, p.kind, vp.name, vp.avatar, p.body, p.created_at,
         (select count(*) from public.post_likes l where l.post_id = p.id),
         (p.account_id = (select auth.uid())),
         (p_profile is not null and public.owns_profile(p_profile)
            and exists (select 1 from public.post_likes l where l.post_id = p.id and l.profile_id = p_profile)),
         t.slug, t.original_title
    from public.community_posts p
    join public.viewer_profiles vp on vp.id = p.profile_id
    left join public.titles t on t.id = p.title_id and t.status = 'published' and t.deleted_at is null
   where p.hidden_at is null and (p_kind is null or p.kind = p_kind)
   order by p.created_at desc
   limit greatest(1, least(coalesce(p_limit, 30), 60));
$$;
grant execute on function public.community_feed(text, uuid, int) to anon, authenticated;

-- Latest discussion across all published titles (public: names + text + which title).
create or replace function public.community_recent_comments(p_limit int default 8)
returns table (id uuid, name text, avatar text, body text, created_at timestamptz, title_slug text, title_name text)
language sql stable security definer set search_path = public as $$
  select c.id, vp.name, vp.avatar, c.body, c.created_at, t.slug, t.original_title
    from public.title_comments c
    join public.viewer_profiles vp on vp.id = c.profile_id
    join public.titles t on t.id = c.title_id and t.status = 'published' and t.deleted_at is null and t.is_kids_safe = false
   where c.hidden_at is null
   order by c.created_at desc
   limit greatest(1, least(coalesce(p_limit, 8), 20));
$$;
grant execute on function public.community_recent_comments(int) to anon, authenticated;
