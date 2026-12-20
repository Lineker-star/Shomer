-- Scheduled jobs, private storage bucket for rights evidence, privilege hardening.

-- ---------------------------------------------------------------- pg_cron (every 15 minutes)
create extension if not exists pg_cron;

select cron.unschedule(jobid) from cron.job where jobname = 'shomer-maintenance';
select cron.schedule('shomer-maintenance', '*/15 * * * *', $$select public.run_maintenance()$$);

-- ---------------------------------------------------------------- storage: rights evidence (private)
insert into storage.buckets (id, name, public, file_size_limit)
values ('rights-evidence', 'rights-evidence', false, 52428800)
on conflict (id) do nothing;

create policy "rights evidence: reviewers read" on storage.objects for select to authenticated
  using (bucket_id = 'rights-evidence' and public.has_any_role(array['rights_manager','super_admin']::public.app_role[]));
create policy "rights evidence: reviewers upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'rights-evidence' and public.has_any_role(array['rights_manager','super_admin']::public.app_role[]));
create policy "rights evidence: reviewers update" on storage.objects for update to authenticated
  using (bucket_id = 'rights-evidence' and public.has_any_role(array['rights_manager','super_admin']::public.app_role[]))
  with check (bucket_id = 'rights-evidence' and public.has_any_role(array['rights_manager','super_admin']::public.app_role[]));

-- ---------------------------------------------------------------- baseline config (non-secret flags)
insert into public.app_config (key, value, is_public, description) values
  ('subscription.grace_days', '3'::jsonb, false, 'Days an expired subscription keeps access (grace)'),
  ('brand.localizedName', 'null'::jsonb, true, 'Optional localised wordmark; default: Latin wordmark everywhere'),
  ('features.partner_portal', 'false'::jsonb, true, 'Release 2 feature flag')
on conflict (key) do nothing;

-- ---------------------------------------------------------------- privilege hardening
-- Clients never need these table-level privileges; RLS governs the rest.
revoke truncate, references, trigger on all tables in schema public from anon, authenticated;
revoke insert, update, delete on all tables in schema public from anon;
-- Anonymous users never execute helper/maintenance functions that were not explicitly granted.
alter default privileges in schema public revoke execute on functions from public, anon;
