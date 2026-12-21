-- Phase 13: kids screen-time limits, admin overview, popular rail, search-miss log, support replies.

-- ------------------------------------------------------------------ screen time (kids)
alter table public.viewer_profiles
  add column daily_limit_min int check (daily_limit_min is null or daily_limit_min between 10 and 600);

-- Seconds this profile has watched today (UTC day), from its playback sessions. Server-only.
create or replace function public.profile_screen_seconds(p_profile uuid) returns int
language sql stable security definer set search_path = public as $$
  select coalesce(sum(greatest(0, extract(epoch from (coalesce(ended_at, last_heartbeat_at) - started_at)))), 0)::int
    from public.playback_sessions
   where profile_id = p_profile and started_at >= date_trunc('day', now() at time zone 'utc') at time zone 'utc';
$$;
revoke execute on function public.profile_screen_seconds(uuid) from public, anon, authenticated;

-- ------------------------------------------------------------------ admin overview
create or replace function public.admin_overview() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare r jsonb;
begin
  if auth.uid() is null or not public.has_any_role(array['super_admin','content_admin','rights_manager','kids_reviewer','translator','support_agent','finance','analyst']::public.app_role[]) then
    raise exception 'NOT_AUTHORISED' using errcode = '42501';
  end if;
  select jsonb_build_object(
    'accounts', (select count(*) from public.profiles),
    'subscribers', (select count(distinct account_id) from public.subscriptions where status in ('active','grace') and current_period_end > now()),
    'sessions_30d', (select count(*) from public.playback_sessions where started_at > now() - interval '30 days'),
    'watch_seconds_30d', (select coalesce(sum(greatest(0, extract(epoch from (coalesce(ended_at, last_heartbeat_at) - started_at)))), 0)::bigint
                            from public.playback_sessions where started_at > now() - interval '30 days'),
    'by_type', (select coalesce(jsonb_object_agg(type, n), '{}'::jsonb)
                  from (select type::text, count(*) n from public.titles where status = 'published' and deleted_at is null group by type) x),
    'top_titles', (select coalesce(jsonb_agg(jsonb_build_object('title', title, 'seconds', secs, 'views', views) order by secs desc), '[]'::jsonb)
                     from (select t.original_title as title, count(*) views,
                                  sum(greatest(0, extract(epoch from (coalesce(s.ended_at, s.last_heartbeat_at) - s.started_at))))::bigint secs
                             from public.playback_sessions s join public.titles t on t.id = s.title_id
                            where s.started_at > now() - interval '30 days'
                            group by t.original_title order by secs desc limit 5) y)
  ) into r;
  return r;
end $$;
revoke execute on function public.admin_overview() from public, anon;
grant execute on function public.admin_overview() to authenticated;

-- ------------------------------------------------------------------ popular this week (real data only, k-anonymous)
create or replace function public.popular_titles(p_days int default 7, p_min_viewers int default 3)
returns table (title_id uuid, viewers bigint)
language sql stable security definer set search_path = public as $$
  select s.title_id, count(distinct s.profile_id) as viewers
    from public.playback_sessions s
    join public.viewer_profiles vp on vp.id = s.profile_id and vp.is_kids = false
    join public.titles t on t.id = s.title_id and t.status = 'published' and t.deleted_at is null
   where s.started_at > now() - make_interval(days => greatest(1, least(p_days, 30)))
     and coalesce(s.ended_at, s.last_heartbeat_at) - s.started_at >= interval '60 seconds'
   group by s.title_id
  having count(distinct s.profile_id) >= greatest(p_min_viewers, 3)
   order by viewers desc
   limit 20;
$$;
grant execute on function public.popular_titles(int, int) to anon, authenticated;

-- ------------------------------------------------------------------ searches that found nothing (anonymous)
create table public.search_misses (
  id bigint generated always as identity primary key,
  query text not null check (char_length(query) between 1 and 100),
  locale text not null,
  created_at timestamptz not null default now()
);
create index search_misses_created_idx on public.search_misses (created_at desc);
alter table public.search_misses enable row level security;
create policy "search_misses: staff read" on public.search_misses for select to authenticated
  using (public.has_any_role(array['super_admin','content_admin','analyst']::public.app_role[]));
revoke all on public.search_misses from anon;
revoke insert, update, delete, truncate on public.search_misses from authenticated;

-- ------------------------------------------------------------------ support replies
create table public.support_replies (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.support_tickets(id) on delete cascade,
  author_id uuid references auth.users(id) on delete set null,
  is_staff boolean not null default false,
  body text not null check (char_length(body) between 1 and 5000),
  created_at timestamptz not null default now()
);
create index support_replies_ticket_idx on public.support_replies (ticket_id, created_at);
create index support_replies_author_idx on public.support_replies (author_id);
alter table public.support_replies enable row level security;
create policy "support_replies: owner read" on public.support_replies for select to authenticated
  using (exists (select 1 from public.support_tickets t where t.id = ticket_id and t.account_id = (select auth.uid())));
create policy "support_replies: owner write" on public.support_replies for insert to authenticated
  with check (is_staff = false and author_id = (select auth.uid())
              and exists (select 1 from public.support_tickets t where t.id = ticket_id and t.account_id = (select auth.uid()) and t.status <> 'closed'));
create policy "support_replies: staff read" on public.support_replies for select to authenticated
  using (public.has_any_role(array['support_agent','super_admin']::public.app_role[]));
create policy "support_replies: staff write" on public.support_replies for insert to authenticated
  with check (is_staff = true and author_id = (select auth.uid())
              and public.has_any_role(array['support_agent','super_admin']::public.app_role[]));
revoke all on public.support_replies from anon;
revoke update, delete, truncate on public.support_replies from authenticated;
