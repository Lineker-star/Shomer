-- Hardening from the Supabase database advisors (applied after the first push of phase 1).

-- 1. Fixed search_path on helper functions.
alter function public.set_updated_at() set search_path = public;
alter function public.audit_immutable() set search_path = public;
alter function public.app_config_stamp() set search_path = public;
alter function public.keep_account_id() set search_path = public;
alter function public.title_visible(uuid) set search_path = public;
alter function public.owns_profile(uuid) set search_path = public;

-- 2. Trigger functions must not be callable through the REST API (/rest/v1/rpc/...).
revoke execute on function
  public.handle_new_user(),
  public.guard_role_change(),
  public.audit_role_change(),
  public.guard_profile_update(),
  public.limit_viewer_profiles(),
  public.rights_records_guard(),
  public.audit_rights_change(),
  public.audit_config_change(),
  public.enforce_title_publish(),
  public.enforce_kids_review_actor(),
  public.audit_title_status(),
  public.enforce_episode_publish(),
  public.enforce_season_parent(),
  public.trg_title_translations_search(),
  public.trg_titles_search()
from public, anon, authenticated;

-- 3. RLS performance: evaluate auth.uid() once per statement, not once per row.
do $$
declare
  r record;
  new_qual text;
  new_check text;
begin
  for r in
    select schemaname, tablename, policyname, qual, with_check
      from pg_policies
     where schemaname = 'public'
       and ((qual like '%auth.uid()%' and qual not ilike '%select auth.uid()%')
         or (with_check like '%auth.uid()%' and with_check not ilike '%select auth.uid()%'))
  loop
    new_qual := replace(r.qual, 'auth.uid()', '(select auth.uid())');
    new_check := replace(r.with_check, 'auth.uid()', '(select auth.uid())');
    if r.qual is not null and r.with_check is not null then
      execute format('alter policy %I on %I.%I using (%s) with check (%s)', r.policyname, r.schemaname, r.tablename, new_qual, new_check);
    elsif r.qual is not null then
      execute format('alter policy %I on %I.%I using (%s)', r.policyname, r.schemaname, r.tablename, new_qual);
    else
      execute format('alter policy %I on %I.%I with check (%s)', r.policyname, r.schemaname, r.tablename, new_check);
    end if;
  end loop;
end $$;
