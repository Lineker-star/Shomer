-- Server-side maintenance (service role / no JWT) is trusted like staff; only signed-in partners are restricted.
create or replace function public.partner_submission_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select auth.uid()) is null or public.is_partner_staff() then return new; end if;
  if new.partner_id <> old.partner_id or new.review_note is distinct from old.review_note
     or new.title_id is distinct from old.title_id then
    raise exception 'PARTNER_FIELD_LOCKED' using errcode = 'P0001';
  end if;
  return new;
end $$;
