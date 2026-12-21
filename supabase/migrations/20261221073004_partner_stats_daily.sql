-- Partner statistics: per-day trend and per-title detail with names (partner sees only their own titles).
create or replace function public.partner_stats_daily(p_partner uuid, p_days int default 30)
returns table (day date, views bigint, watch_seconds bigint)
language plpgsql stable security definer set search_path = public as $$
declare d int := greatest(1, least(coalesce(p_days, 30), 365));
begin
  if not (public.owns_partner(p_partner) or public.is_partner_staff()) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  return query
    select g.day::date, count(h.id), coalesce(sum(h.seconds_watched), 0)::bigint
      from generate_series((now() at time zone 'utc')::date - (d - 1), (now() at time zone 'utc')::date, interval '1 day') as g(day)
      left join public.watch_history h
        on (h.watched_at at time zone 'utc')::date = g.day::date
       and h.title_id in (select t.id from public.titles t where t.partner_id = p_partner and t.deleted_at is null)
     group by g.day
     order by g.day;
end $$;
revoke all on function public.partner_stats_daily(uuid, int) from public, anon;
grant execute on function public.partner_stats_daily(uuid, int) to authenticated;

create or replace function public.partner_stats_titles(p_partner uuid, p_days int default 30)
returns table (title_id uuid, slug text, title text, status text, views bigint, watch_seconds bigint, viewers bigint)
language plpgsql stable security definer set search_path = public as $$
declare d int := greatest(1, least(coalesce(p_days, 30), 365));
begin
  if not (public.owns_partner(p_partner) or public.is_partner_staff()) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  return query
    select t.id, t.slug, t.original_title, t.status::text,
           count(h.id), coalesce(sum(h.seconds_watched), 0)::bigint, count(distinct h.profile_id)
      from public.titles t
      left join public.watch_history h on h.title_id = t.id and h.watched_at > now() - make_interval(days => d)
     where t.partner_id = p_partner and t.deleted_at is null
     group by t.id, t.slug, t.original_title, t.status
     order by coalesce(sum(h.seconds_watched), 0) desc, t.slug;
end $$;
revoke all on function public.partner_stats_titles(uuid, int) from public, anon;
grant execute on function public.partner_stats_titles(uuid, int) to authenticated;
