-- Shared rate limiter: serverless instances do not share memory, so per-instance counters are easy to bypass.
-- One atomic upsert per hit; service role only (no client access).

create table public.rate_limits (
  key text primary key,
  count integer not null,
  reset_at timestamptz not null
);
alter table public.rate_limits enable row level security;
revoke all on public.rate_limits from public, anon, authenticated;

create or replace function public.rate_limit_hit(p_key text, p_limit integer, p_window_ms integer)
returns table (ok boolean, retry_after_s integer)
language plpgsql security definer set search_path = public as $$
declare
  c integer;
  r timestamptz;
begin
  insert into public.rate_limits as rl (key, count, reset_at)
  values (left(p_key, 200), 1, now() + make_interval(secs => p_window_ms / 1000.0))
  on conflict (key) do update
    set count = case when rl.reset_at <= now() then 1 else rl.count + 1 end,
        reset_at = case when rl.reset_at <= now() then now() + make_interval(secs => p_window_ms / 1000.0) else rl.reset_at end
  returning rl.count, rl.reset_at into c, r;
  if random() < 0.02 then
    delete from public.rate_limits where reset_at < now() - interval '1 hour';
  end if;
  return query select c <= p_limit, greatest(1, ceil(extract(epoch from (r - now())))::integer);
end $$;

revoke all on function public.rate_limit_hit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.rate_limit_hit(text, integer, integer) to service_role;
