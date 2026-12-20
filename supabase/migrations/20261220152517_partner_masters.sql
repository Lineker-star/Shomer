-- Partner master uploads: private bucket, written only through short-lived signed upload URLs issued by the server.
alter table public.partner_submissions
  add column master_path text,
  add column master_size bigint check (master_size is null or master_size > 0),
  add constraint partner_submissions_master_path_chk
    check (master_path is null or master_path like 'partners/' || partner_id::text || '/%');

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('partner-masters', 'partner-masters', false, 5368709120,
        array['video/mp4','video/quicktime','video/x-matroska'])
on conflict (id) do nothing;
-- No storage.objects policies on purpose: only the service role (signed URLs after an ownership check) can read or write.
