-- Engagement and per-title revenue for the admin Reports page (finance, analyst, super admin).
create or replace function public.admin_engagement(p_days int default 30)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  d int := greatest(1, least(coalesce(p_days, 30), 365));
  since timestamptz := now() - make_interval(days => d);
begin
  if auth.uid() is null or not public.has_any_role(array['super_admin','finance','analyst']::public.app_role[]) then
    raise exception 'NOT_AUTHORISED' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'dau', (select count(distinct account_id) from public.playback_sessions where started_at >= now() - interval '1 day'),
    'wau', (select count(distinct account_id) from public.playback_sessions where started_at >= now() - interval '7 days'),
    'mau', (select count(distinct account_id) from public.playback_sessions where started_at >= now() - interval '30 days'),
    'viewers', (select count(distinct account_id) from public.playback_sessions where started_at >= since),
    'plays', (select count(*) from public.playback_sessions where started_at >= since),
    'avg_minutes', coalesce((
      select round((avg(extract(epoch from (last_heartbeat_at - started_at))) / 60)::numeric, 1)
        from public.playback_sessions
       where started_at >= since and last_heartbeat_at > started_at + interval '10 seconds'), 0),
    'cohorts', coalesce((
      select jsonb_agg(jsonb_build_object('week', c.wk, 'size', c.size, 'w1', c.w1, 'w2', c.w2, 'w3', c.w3, 'w4', c.w4) order by c.wk)
        from (
          select w.wk,
                 count(distinct p.id) as size,
                 count(distinct p.id) filter (where exists (select 1 from public.playback_sessions s where s.account_id = p.id and s.started_at >= w.wk + interval '7 days' and s.started_at < w.wk + interval '14 days')) as w1,
                 count(distinct p.id) filter (where exists (select 1 from public.playback_sessions s where s.account_id = p.id and s.started_at >= w.wk + interval '14 days' and s.started_at < w.wk + interval '21 days')) as w2,
                 count(distinct p.id) filter (where exists (select 1 from public.playback_sessions s where s.account_id = p.id and s.started_at >= w.wk + interval '21 days' and s.started_at < w.wk + interval '28 days')) as w3,
                 count(distinct p.id) filter (where exists (select 1 from public.playback_sessions s where s.account_id = p.id and s.started_at >= w.wk + interval '28 days' and s.started_at < w.wk + interval '35 days')) as w4
            from (select date_trunc('week', now()) - make_interval(weeks => g) as wk from generate_series(0, 7) g) w
            left join public.profiles p on p.created_at >= w.wk and p.created_at < w.wk + interval '7 days'
           group by w.wk) c), '[]'::jsonb),
    'title_revenue', coalesce((
      select jsonb_agg(jsonb_build_object('title', x.title, 'currency', x.currency, 'amount_minor', x.amt, 'sales', x.n) order by x.amt desc)
        from (
          select t.original_title as title, tx.currency, sum(tx.amount_minor) as amt, count(*) as n
            from (select title_id, transaction_id from public.purchases
                  union all select title_id, transaction_id from public.rentals) pr
            join public.transactions tx on tx.id = pr.transaction_id and tx.status = 'succeeded' and tx.created_at >= since
            join public.titles t on t.id = pr.title_id
           group by t.id, t.original_title, tx.currency
           order by sum(tx.amount_minor) desc limit 10) x), '[]'::jsonb)
  );
end $$;
revoke all on function public.admin_engagement(int) from public, anon;
grant execute on function public.admin_engagement(int) to authenticated;
