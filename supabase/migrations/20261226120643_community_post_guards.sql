-- Server-side guards for the community wall, so the mobile app (which writes through the API directly) gets
-- the same protection as the website: no links, at most 10 posts an hour, no Kids profiles.

create or replace function public.guard_community_post() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.body ~* '(https?://|www\.|\.[a-z]{2,}/|@\w+\.\w+)' then
    raise exception 'LINKS_NOT_ALLOWED' using errcode = '22023';
  end if;
  if exists (select 1 from public.viewer_profiles vp where vp.id = new.profile_id and vp.is_kids) then
    raise exception 'KIDS_CANNOT_POST' using errcode = '42501';
  end if;
  if (select count(*) from public.community_posts p
       where p.account_id = new.account_id and p.created_at > now() - interval '1 hour') >= 10 then
    raise exception 'RATE_LIMITED' using errcode = '54000';
  end if;
  return new;
end $$;

create trigger trg_guard_community_post before insert on public.community_posts
  for each row execute function public.guard_community_post();
