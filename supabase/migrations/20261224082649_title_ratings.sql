-- Netflix-style ratings: dislike (-1), like (1), love (2), one per viewer profile and title.
create table public.title_ratings (
  profile_id uuid not null references public.viewer_profiles(id) on delete cascade,
  title_id uuid not null references public.titles(id) on delete cascade,
  rating smallint not null check (rating in (-1, 1, 2)),
  updated_at timestamptz not null default now(),
  primary key (profile_id, title_id)
);
create index title_ratings_title_idx on public.title_ratings (title_id);
create trigger trg_title_ratings_updated before update on public.title_ratings
  for each row execute function public.set_updated_at();

alter table public.title_ratings enable row level security;
create policy "title_ratings: owner select" on public.title_ratings for select to authenticated
  using (public.owns_profile(profile_id));
create policy "title_ratings: owner insert" on public.title_ratings for insert to authenticated
  with check (public.owns_profile(profile_id));
create policy "title_ratings: owner update" on public.title_ratings for update to authenticated
  using (public.owns_profile(profile_id)) with check (public.owns_profile(profile_id));
create policy "title_ratings: owner delete" on public.title_ratings for delete to authenticated
  using (public.owns_profile(profile_id));
revoke all on public.title_ratings from anon;
