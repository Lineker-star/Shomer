-- One round trip each for creating and checking a login code (faster and race-free). Service role only.
create or replace function public.create_login_code(p_email text, p_hash text, p_expires timestamptz)
returns text
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from public.login_email_codes
              where email = p_email and created_at > now() - interval '30 seconds') then
    return 'wait';
  end if;
  update public.login_email_codes set used_at = now() where email = p_email and used_at is null;
  insert into public.login_email_codes (email, code_hash, expires_at) values (p_email, p_hash, p_expires);
  return 'ok';
end;
$$;

create or replace function public.check_login_code(p_email text, p_hash text)
returns text
language plpgsql security definer set search_path = public as $$
declare
  r public.login_email_codes%rowtype;
begin
  select * into r from public.login_email_codes
   where email = p_email and used_at is null
   order by created_at desc limit 1
   for update;
  if not found or r.expires_at < now() then return 'expired'; end if;
  if r.attempts >= 5 then return 'locked'; end if;
  update public.login_email_codes set attempts = attempts + 1 where id = r.id;
  if r.code_hash <> p_hash then return 'wrong'; end if;
  update public.login_email_codes set used_at = now() where id = r.id;
  return 'ok';
end;
$$;

revoke execute on function public.create_login_code(text, text, timestamptz) from public, anon, authenticated;
revoke execute on function public.check_login_code(text, text) from public, anon, authenticated;
grant execute on function public.create_login_code(text, text, timestamptz) to service_role;
grant execute on function public.check_login_code(text, text) to service_role;
