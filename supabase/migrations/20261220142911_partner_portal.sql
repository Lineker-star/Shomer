-- Phase 10: Partner Portal (SPEC 11.3). Vetted partners submit titles for review; they can never publish.

create table public.partners (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null unique references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  status text not null default 'active' check (status in ('active','suspended')),
  created_at timestamptz not null default now()
);

alter table public.titles add column partner_id uuid references public.partners(id) on delete set null;
create index titles_partner_idx on public.titles (partner_id) where partner_id is not null;

create table public.partner_submissions (
  id uuid primary key default gen_random_uuid(),
  partner_id uuid not null references public.partners(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  type public.content_type not null default 'film',
  original_locale text not null default 'en' check (original_locale ~ '^[a-zA-Z]{2,3}(-[a-zA-Z]{2,4})?$'),
  year int check (year between 1900 and 2100),
  synopsis text check (char_length(synopsis) <= 4000),
  rights_holder text not null check (char_length(rights_holder) between 1 and 200),
  rights_notes text check (char_length(rights_notes) <= 2000),
  master_link text check (char_length(master_link) <= 500),
  evidence_path text,
  status text not null default 'draft' check (status in ('draft','submitted','in_review','changes_requested','approved','rejected')),
  review_note text,
  title_id uuid references public.titles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index partner_submissions_partner_idx on public.partner_submissions (partner_id, status);
create trigger trg_partner_submissions_updated before update on public.partner_submissions
  for each row execute function public.set_updated_at();

create or replace function public.owns_partner(p_partner uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.partners
    where id = p_partner and account_id = (select auth.uid()) and status = 'active')
    and public.has_role('partner'::public.app_role);
$$;

create or replace function public.is_partner_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select public.has_any_role(array['super_admin','content_admin','rights_manager']::public.app_role[]);
$$;

alter table public.partners enable row level security;
create policy "partners: own or staff select" on public.partners for select to authenticated
  using (account_id = (select auth.uid()) or public.is_partner_staff());
create policy "partners: admins write" on public.partners for all to authenticated
  using (public.has_any_role(array['super_admin','content_admin']::public.app_role[]))
  with check (public.has_any_role(array['super_admin','content_admin']::public.app_role[]));

alter table public.partner_submissions enable row level security;
create policy "partner_submissions: own or staff select" on public.partner_submissions for select to authenticated
  using (public.owns_partner(partner_id) or public.is_partner_staff());
create policy "partner_submissions: partner insert" on public.partner_submissions for insert to authenticated
  with check (public.owns_partner(partner_id) and status in ('draft','submitted'));
create policy "partner_submissions: partner update" on public.partner_submissions for update to authenticated
  using (public.owns_partner(partner_id) and status in ('draft','changes_requested'))
  with check (public.owns_partner(partner_id) and status in ('draft','submitted'));
create policy "partner_submissions: staff update" on public.partner_submissions for update to authenticated
  using (public.is_partner_staff()) with check (public.is_partner_staff());
-- No deletes: submissions are part of the rights review trail.

-- Partners may edit their own fields and submit; review fields and the title link belong to staff.
create or replace function public.partner_submission_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if public.is_partner_staff() then return new; end if;
  if new.partner_id <> old.partner_id or new.review_note is distinct from old.review_note
     or new.title_id is distinct from old.title_id then
    raise exception 'PARTNER_FIELD_LOCKED' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger trg_partner_submission_guard before update on public.partner_submissions
  for each row execute function public.partner_submission_guard();

create or replace function public.partner_submission_insert_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_partner_staff() then
    new.review_note := null; new.title_id := null;
  end if;
  return new;
end $$;
create trigger trg_partner_submission_insert_guard before insert on public.partner_submissions
  for each row execute function public.partner_submission_insert_guard();

-- Aggregated statistics only (views = finished viewing sessions, watch time) for the partner's own titles.
create or replace function public.partner_stats(p_partner uuid)
returns table (title_id uuid, slug text, views bigint, watch_seconds bigint)
language plpgsql stable security definer set search_path = public as $$
begin
  if not (public.owns_partner(p_partner) or public.is_partner_staff()) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  return query
    select t.id, t.slug, count(h.id), coalesce(sum(h.seconds_watched), 0)::bigint
      from public.titles t
      left join public.watch_history h on h.title_id = t.id
     where t.partner_id = p_partner and t.deleted_at is null
     group by t.id, t.slug
     order by t.slug;
end $$;
revoke all on function public.partner_stats(uuid) from public, anon;
grant execute on function public.partner_stats(uuid) to authenticated;
