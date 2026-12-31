-- On-time scheduled jobs. GitHub's scheduler runs hours late, so the database calls the app's maintenance endpoint itself.
-- Authentication: each call carries a random single-use ticket created here and checked back here; no shared secret is stored.
create extension if not exists pg_net;

create table public.cron_tickets (
  token_hash text primary key,
  created_at timestamptz not null default now(),
  used_at timestamptz
);
comment on table public.cron_tickets is 'Single-use tickets for scheduled calls to the app. Hash only; no client access.';
alter table public.cron_tickets enable row level security;
revoke all on table public.cron_tickets from public, anon, authenticated;

insert into public.app_config (key, value, is_public, description) values
  ('cron.site_url', '"https://shomerr.site"'::jsonb, false, 'Address the database calls for scheduled jobs; null switches the calls off')
on conflict (key) do nothing;

create or replace function public.call_app_maintenance() returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_url text;
  v_token text := encode(extensions.gen_random_bytes(32), 'hex');
begin
  select value #>> '{}' into v_url from public.app_config where key = 'cron.site_url';
  if v_url is null or v_url !~ '^https://' then return; end if;
  delete from public.cron_tickets where created_at < now() - interval '1 day';
  insert into public.cron_tickets (token_hash) values (encode(sha256(convert_to(v_token, 'UTF8')), 'hex'));
  perform net.http_post(
    url := rtrim(v_url, '/') || '/api/billing/maintenance',
    headers := jsonb_build_object('Content-Type', 'application/json', 'X-Cron-Ticket', v_token),
    body := '{}'::jsonb,
    timeout_milliseconds := 55000
  );
end $$;
revoke all on function public.call_app_maintenance() from public, anon, authenticated;

create or replace function public.use_cron_ticket(p_token text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  update public.cron_tickets set used_at = now()
   where token_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex')
     and used_at is null and created_at > now() - interval '5 minutes';
  return found;
end $$;
revoke all on function public.use_cron_ticket(text) from public, anon, authenticated;
grant execute on function public.use_cron_ticket(text) to service_role;

select cron.unschedule(jobid) from cron.job where jobname = 'shomer-app-maintenance';
select cron.schedule('shomer-app-maintenance', '*/5 * * * *', $$select public.call_app_maintenance()$$);
