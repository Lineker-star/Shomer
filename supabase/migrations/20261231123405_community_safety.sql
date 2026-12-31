-- Community safety: report a post/comment, block its author, staff moderation queue. Required by the app stores for
-- user-generated content, and the protections live in the database so the mobile app gets them too.

create table public.content_reports (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references auth.users(id) on delete cascade,
  post_id uuid references public.community_posts(id) on delete cascade,
  comment_id uuid references public.title_comments(id) on delete cascade,
  reason text not null check (reason in ('spam','abuse','hate','sexual','false_teaching','other')),
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by uuid references auth.users(id) on delete set null,
  resolution text check (resolution in ('kept','removed')),
  constraint report_one_target check ((post_id is not null)::int + (comment_id is not null)::int = 1),
  unique (account_id, post_id),
  unique (account_id, comment_id)
);
create index content_reports_post_idx on public.content_reports (post_id);
create index content_reports_comment_idx on public.content_reports (comment_id);
create index content_reports_resolved_by_idx on public.content_reports (resolved_by);
create index content_reports_open_idx on public.content_reports (created_at desc) where resolved_at is null;

create table public.account_blocks (
  account_id uuid not null references auth.users(id) on delete cascade,
  blocked_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (account_id, blocked_id),
  check (account_id <> blocked_id)
);
create index account_blocks_blocked_idx on public.account_blocks (blocked_id);

-- No direct client access: everything goes through the functions below (account ids are never revealed).
alter table public.content_reports enable row level security;
alter table public.account_blocks enable row level security;
revoke all on public.content_reports, public.account_blocks from anon, authenticated;

-- ---------------------------------------------------------------- viewer actions
create or replace function public.report_content(p_kind text, p_id uuid, p_reason text) returns text
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  n int;
begin
  if uid is null then raise exception 'NOT_AUTHORISED' using errcode = '42501'; end if;
  if p_kind not in ('post','comment') then raise exception 'INVALID' using errcode = '22023'; end if;
  if (select count(*) from public.content_reports r
       where r.account_id = uid and r.created_at > now() - interval '1 hour') >= 20 then
    raise exception 'RATE_LIMITED' using errcode = '54000';
  end if;
  if p_kind = 'post' then
    if not exists (select 1 from public.community_posts where id = p_id) then return 'gone'; end if;
    insert into public.content_reports (account_id, post_id, reason) values (uid, p_id, p_reason)
      on conflict (account_id, post_id) do nothing;
  else
    if not exists (select 1 from public.title_comments where id = p_id) then return 'gone'; end if;
    insert into public.content_reports (account_id, comment_id, reason) values (uid, p_id, p_reason)
      on conflict (account_id, comment_id) do nothing;
  end if;
  -- Three different people: hidden until staff decide. Content that staff already reviewed and kept is never auto-hidden.
  select count(*) into n from public.content_reports r
   where (r.post_id = p_id or r.comment_id = p_id) and r.resolved_at is null;
  if n >= 3 and not exists (select 1 from public.content_reports r
       where (r.post_id = p_id or r.comment_id = p_id) and r.resolution = 'kept') then
    if p_kind = 'post' then
      update public.community_posts set hidden_at = coalesce(hidden_at, now()) where id = p_id;
    else
      update public.title_comments set hidden_at = coalesce(hidden_at, now()) where id = p_id;
    end if;
  end if;
  return 'ok';
end $$;

create or replace function public.block_author(p_kind text, p_id uuid) returns text
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  target uuid;
begin
  if uid is null then raise exception 'NOT_AUTHORISED' using errcode = '42501'; end if;
  if p_kind = 'post' then
    select account_id into target from public.community_posts where id = p_id;
  elsif p_kind = 'comment' then
    select account_id into target from public.title_comments where id = p_id;
  else
    raise exception 'INVALID' using errcode = '22023';
  end if;
  if target is null then return 'gone'; end if;
  if target = uid then return 'self'; end if;
  insert into public.account_blocks (account_id, blocked_id) values (uid, target) on conflict do nothing;
  return 'ok';
end $$;

create or replace function public.my_block_count() returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from public.account_blocks where account_id = (select auth.uid());
$$;

create or replace function public.clear_my_blocks() returns void
language sql security definer set search_path = public as $$
  delete from public.account_blocks where account_id = (select auth.uid());
$$;

-- ---------------------------------------------------------------- staff
create or replace function public.moderation_queue()
returns table (kind text, id uuid, name text, body text, created_at timestamptz, hidden boolean,
               reports bigint, reasons text[], last_report timestamptz, context text)
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null or not public.has_any_role(array['super_admin','content_admin']::public.app_role[]) then
    raise exception 'NOT_AUTHORISED' using errcode = '42501';
  end if;
  return query
    select 'post'::text, p.id, vp.name, p.body, p.created_at, p.hidden_at is not null,
           count(*), array_agg(distinct r.reason), max(r.created_at), null::text
      from public.content_reports r
      join public.community_posts p on p.id = r.post_id
      join public.viewer_profiles vp on vp.id = p.profile_id
     where r.resolved_at is null
     group by p.id, vp.name
    union all
    select 'comment'::text, c.id, vp.name, c.body, c.created_at, c.hidden_at is not null,
           count(*), array_agg(distinct r.reason), max(r.created_at), t.original_title
      from public.content_reports r
      join public.title_comments c on c.id = r.comment_id
      join public.viewer_profiles vp on vp.id = c.profile_id
      join public.titles t on t.id = c.title_id
     where r.resolved_at is null
     group by c.id, vp.name, t.original_title
    order by 7 desc, 9 desc
    limit 100;
end $$;

create or replace function public.moderate_content(p_kind text, p_id uuid, p_decision text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or not public.has_any_role(array['super_admin','content_admin']::public.app_role[]) then
    raise exception 'NOT_AUTHORISED' using errcode = '42501';
  end if;
  if p_kind not in ('post','comment') or p_decision not in ('kept','removed') then
    raise exception 'INVALID' using errcode = '22023';
  end if;
  if p_kind = 'post' then
    update public.community_posts set hidden_at = case when p_decision = 'removed' then coalesce(hidden_at, now()) end where id = p_id;
    update public.content_reports set resolved_at = now(), resolved_by = auth.uid(), resolution = p_decision
     where post_id = p_id and resolved_at is null;
  else
    update public.title_comments set hidden_at = case when p_decision = 'removed' then coalesce(hidden_at, now()) end where id = p_id;
    update public.content_reports set resolved_at = now(), resolved_by = auth.uid(), resolution = p_decision
     where comment_id = p_id and resolved_at is null;
  end if;
  insert into public.admin_audit_logs (actor_id, action, entity_type, entity_id, details)
  values (auth.uid(), 'content.' || p_decision, p_kind, p_id::text, '{}'::jsonb);
end $$;

revoke execute on function public.report_content(text, uuid, text), public.block_author(text, uuid),
  public.my_block_count(), public.clear_my_blocks(), public.moderation_queue(),
  public.moderate_content(text, uuid, text) from public, anon;
grant execute on function public.report_content(text, uuid, text), public.block_author(text, uuid),
  public.my_block_count(), public.clear_my_blocks(), public.moderation_queue(),
  public.moderate_content(text, uuid, text) to authenticated;

-- ---------------------------------------------------------------- title comments get the wall's guards (they were app-only)
create or replace function public.guard_title_comment() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.body ~* '(https?://|www\.|\.[a-z]{2,}/|@\w+\.\w+)' then
    raise exception 'LINKS_NOT_ALLOWED' using errcode = '22023';
  end if;
  if exists (select 1 from public.viewer_profiles vp where vp.id = new.profile_id and vp.is_kids) then
    raise exception 'KIDS_CANNOT_POST' using errcode = '42501';
  end if;
  if (select count(*) from public.title_comments c
       where c.account_id = new.account_id and c.created_at > now() - interval '1 hour') >= 10 then
    raise exception 'RATE_LIMITED' using errcode = '54000';
  end if;
  return new;
end $$;
revoke execute on function public.guard_title_comment() from public, anon, authenticated;
create trigger trg_guard_title_comment before insert on public.title_comments
  for each row execute function public.guard_title_comment();

-- ---------------------------------------------------------------- feeds skip authors the reader blocked
create or replace function public.title_comments_list(p_title uuid, p_profile uuid default null, p_limit int default 50)
returns table (id uuid, name text, avatar text, body text, created_at timestamptz, likes bigint, mine boolean, liked boolean)
language sql stable security definer set search_path = public as $$
  select c.id, vp.name, vp.avatar, c.body, c.created_at,
         (select count(*) from public.comment_likes l where l.comment_id = c.id),
         (c.account_id = (select auth.uid())),
         (p_profile is not null and public.owns_profile(p_profile)
            and exists (select 1 from public.comment_likes l where l.comment_id = c.id and l.profile_id = p_profile))
    from public.title_comments c
    join public.viewer_profiles vp on vp.id = c.profile_id
   where c.title_id = p_title and c.hidden_at is null
     and not exists (select 1 from public.account_blocks b
                      where b.account_id = (select auth.uid()) and b.blocked_id = c.account_id)
   order by c.created_at desc
   limit greatest(1, least(coalesce(p_limit, 50), 100));
$$;

create or replace function public.community_feed(p_kind text default null, p_profile uuid default null, p_limit int default 30)
returns table (id uuid, kind text, name text, avatar text, body text, created_at timestamptz, likes bigint,
               mine boolean, liked boolean, title_slug text, title_name text)
language sql stable security definer set search_path = public as $$
  select p.id, p.kind, vp.name, vp.avatar, p.body, p.created_at,
         (select count(*) from public.post_likes l where l.post_id = p.id),
         (p.account_id = (select auth.uid())),
         (p_profile is not null and public.owns_profile(p_profile)
            and exists (select 1 from public.post_likes l where l.post_id = p.id and l.profile_id = p_profile)),
         t.slug, t.original_title
    from public.community_posts p
    join public.viewer_profiles vp on vp.id = p.profile_id
    left join public.titles t on t.id = p.title_id and t.status = 'published' and t.deleted_at is null
   where p.hidden_at is null and (p_kind is null or p.kind = p_kind)
     and not exists (select 1 from public.account_blocks b
                      where b.account_id = (select auth.uid()) and b.blocked_id = p.account_id)
   order by p.created_at desc
   limit greatest(1, least(coalesce(p_limit, 30), 60));
$$;

create or replace function public.community_recent_comments(p_limit int default 8)
returns table (id uuid, name text, avatar text, body text, created_at timestamptz, title_slug text, title_name text)
language sql stable security definer set search_path = public as $$
  select c.id, vp.name, vp.avatar, c.body, c.created_at, t.slug, t.original_title
    from public.title_comments c
    join public.viewer_profiles vp on vp.id = c.profile_id
    join public.titles t on t.id = c.title_id and t.status = 'published' and t.deleted_at is null and t.is_kids_safe = false
   where c.hidden_at is null
     and not exists (select 1 from public.account_blocks b
                      where b.account_id = (select auth.uid()) and b.blocked_id = c.account_id)
   order by c.created_at desc
   limit greatest(1, least(coalesce(p_limit, 8), 20));
$$;
