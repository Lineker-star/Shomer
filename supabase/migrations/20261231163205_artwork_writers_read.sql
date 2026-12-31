-- Storage checks SELECT as well when a file is replaced (upsert) or removed. Without this policy
-- every staff upload of a cover or an artist photo was refused, and removals silently did nothing.
create policy "artwork: writers read" on storage.objects for select to authenticated
  using (bucket_id = 'artwork' and (select public.is_catalog_writer()));
