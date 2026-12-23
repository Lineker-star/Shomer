-- One report call for the admin Reports page (finance, analyst, super admin). Amounts stay in minor units per currency.
create or replace function public.admin_report(p_days int default 30)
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
    'days', d,
    'revenue_by_day', coalesce((
      select jsonb_agg(jsonb_build_object('day', day, 'currency', currency, 'amount_minor', amt, 'count', n) order by day)
        from (select (created_at at time zone 'utc')::date as day, currency, sum(amount_minor) as amt, count(*) as n
                from public.transactions where status = 'succeeded' and created_at >= since
               group by 1, 2) x), '[]'::jsonb),
    'revenue_by_kind', coalesce((
      select jsonb_agg(jsonb_build_object('kind', kind, 'currency', currency, 'amount_minor', amt, 'count', n) order by amt desc)
        from (select kind, currency, sum(amount_minor) as amt, count(*) as n
                from public.transactions where status = 'succeeded' and created_at >= since group by 1, 2) x), '[]'::jsonb),
    'revenue_by_provider', coalesce((
      select jsonb_agg(jsonb_build_object('provider', provider, 'currency', currency, 'amount_minor', amt, 'count', n) order by amt desc)
        from (select provider, currency, sum(amount_minor) as amt, count(*) as n
                from public.transactions where status = 'succeeded' and created_at >= since group by 1, 2) x), '[]'::jsonb),
    'refunds', coalesce((
      select jsonb_agg(jsonb_build_object('currency', currency, 'amount_minor', amt, 'count', n))
        from (select currency, sum(amount_minor) as amt, count(*) as n
                from public.transactions where status = 'refunded' and created_at >= since group by 1) x), '[]'::jsonb),
    'subscribers_by_plan', coalesce((
      select jsonb_agg(jsonb_build_object('plan', p.name, 'active', n, 'cancelling', c) order by n desc)
        from (select plan_id, count(*) filter (where status in ('active','grace')) as n,
                     count(*) filter (where status in ('active','grace') and cancel_at_period_end) as c
                from public.subscriptions group by plan_id) s join public.plans p on p.id = s.plan_id), '[]'::jsonb),
    'new_subscriptions', (select count(*) from public.subscriptions where created_at >= since),
    'plays_by_type', coalesce((
      select jsonb_agg(jsonb_build_object('type', type, 'plays', n) order by n desc)
        from (select t.type, count(*) as n
                from public.playback_sessions s join public.titles t on t.id = s.title_id
               where s.started_at >= since group by 1) x), '[]'::jsonb),
    'top_titles', coalesce((
      select jsonb_agg(jsonb_build_object('title', title, 'plays', n) order by n desc)
        from (select t.original_title as title, count(*) as n
                from public.playback_sessions s join public.titles t on t.id = s.title_id
               where s.started_at >= since group by t.id, t.original_title order by n desc limit 10) x), '[]'::jsonb),
    'titles_by_status', coalesce((
      select jsonb_agg(jsonb_build_object('status', status, 'n', n))
        from (select status, count(*) as n from public.titles where deleted_at is null group by 1) x), '[]'::jsonb),
    'new_accounts', (select count(*) from public.profiles where created_at >= since)
  );
end $$;
revoke all on function public.admin_report(int) from public, anon;
grant execute on function public.admin_report(int) to authenticated;
