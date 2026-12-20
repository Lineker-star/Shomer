-- Phase 5: public bucket for catalogue artwork (generated variants only). Writers = content admins / super admins.
-- R2 replaces this in production through the same ArtworkStore interface; the bucket keeps dev and CI self-contained.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('artwork', 'artwork', true, 10485760, array['image/webp'])
on conflict (id) do nothing;

-- Public buckets serve objects without a SELECT policy; listing stays closed. Only catalogue writers may write.
create policy "artwork: writers insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'artwork' and public.is_catalog_writer());
create policy "artwork: writers update" on storage.objects for update to authenticated
  using (bucket_id = 'artwork' and public.is_catalog_writer())
  with check (bucket_id = 'artwork' and public.is_catalog_writer());
create policy "artwork: writers delete" on storage.objects for delete to authenticated
  using (bucket_id = 'artwork' and public.is_catalog_writer());
