-- Phase 16: staff upload bucket (private, signed uploads only) and daily activity series for the admin dashboard.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('staff-masters', 'staff-masters', false, 5368709120,
        array['video/mp4','video/quicktime','video/x-matroska','audio/mpeg','audio/wav','audio/x-wav','audio/mp4','audio/x-m4a','audio/flac'])
on conflict (id) do nothing;
-- No storage.objects policies on purpose: only the service role (signed URLs after a role check) can read or write.

create or replace function public.admin_daily(p_days int default 30)
returns table (day date, plays bigint, signups bigint)
language plpgsql stable security definer set search_path = public as $$
declare d int := greatest(1, least(coalesce(p_days, 30), 180));
begin
  if auth.uid() is null or not public.has_any_role(array['super_admin','content_admin','rights_manager','kids_reviewer','translator','support_agent','finance','analyst']::public.app_role[]) then
    raise exception 'NOT_AUTHORISED' using errcode = '42501';
  end if;
  return query
    select g.day::date,
           (select count(*) from public.playback_sessions s where (s.started_at at time zone 'utc')::date = g.day::date),
           (select count(*) from public.profiles p where (p.created_at at time zone 'utc')::date = g.day::date)
      from generate_series((now() at time zone 'utc')::date - (d - 1), (now() at time zone 'utc')::date, interval '1 day') as g(day)
     order by g.day;
end $$;
revoke all on function public.admin_daily(int) from public, anon;
grant execute on function public.admin_daily(int) to authenticated;
