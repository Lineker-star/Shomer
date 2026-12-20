-- Publishing guards (SPEC 12.4), dual control, kids review, maintenance, security audit.

-- Is there a currently valid, approved rights record allowing streaming?
create or replace function public.title_has_valid_rights(p_title_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.rights_records r
    where r.title_id = p_title_id and r.status = 'approved' and r.allow_stream
      and r.starts_at <= now() and (r.ends_at is null or r.ends_at > now()));
$$;
revoke execute on function public.title_has_valid_rights(uuid) from public, anon, authenticated;

-- Dual control: the person who approved the active rights record may not publish, unless a super_admin
-- recorded an audited override (see override_dual_control) within the last 15 minutes.
create or replace function public.assert_dual_control(p_title_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then
    return;                                  -- service role / cron: trusted server path
  end if;
  if exists (
    select 1 from public.rights_records r
    where r.title_id = p_title_id and r.status = 'approved' and r.allow_stream
      and r.starts_at <= now() and (r.ends_at is null or r.ends_at > now())
      and r.reviewed_by = auth.uid()
  ) then
    if not (public.has_role('super_admin') and exists (
      select 1 from public.admin_audit_logs a
      where a.actor_id = auth.uid() and a.action = 'dual_control_override'
        and a.entity_type = 'title' and a.entity_id = p_title_id::text
        and a.created_at > now() - interval '15 minutes')) then
      raise exception 'DUAL_CONTROL_VIOLATION' using errcode = 'P0001';
    end if;
  end if;
end $$;
revoke execute on function public.assert_dual_control(uuid) from public, anon, authenticated;

create or replace function public.override_dual_control(p_title_id uuid, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.has_role('super_admin') then
    raise exception 'NOT_AUTHORISED' using errcode = '42501';
  end if;
  if p_reason is null or char_length(trim(p_reason)) < 10 then
    raise exception 'REASON_REQUIRED' using errcode = 'P0001';
  end if;
  insert into public.admin_audit_logs (actor_id, action, entity_type, entity_id, details)
  values (auth.uid(), 'dual_control_override', 'title', p_title_id::text, jsonb_build_object('reason', trim(p_reason)));
end $$;
revoke execute on function public.override_dual_control(uuid, text) from public, anon;
grant execute on function public.override_dual_control(uuid, text) to authenticated;

-- Publishing guard: rights + video + kids review + dual control.
create or replace function public.enforce_title_publish() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'published' and (tg_op = 'INSERT' or old.status is distinct from 'published') then
    if not public.title_has_valid_rights(new.id) then
      raise exception 'RIGHTS_NOT_APPROVED' using errcode = 'P0001';
    end if;
    if new.type in ('film','music_video','kids_film','documentary','teaching','short')
       and not exists (select 1 from public.video_assets v
                       where v.title_id = new.id and v.kind = 'main' and v.status = 'ready') then
      raise exception 'VIDEO_NOT_READY' using errcode = 'P0001';
    end if;
    if new.is_kids_safe then
      if new.kids_review_status is distinct from 'approved' then
        raise exception 'KIDS_REVIEW_REQUIRED' using errcode = 'P0001';
      end if;
      if not exists (select 1 from public.rights_records r
                     where r.title_id = new.id and r.status = 'approved' and r.allow_stream and r.allow_kids
                       and r.starts_at <= now() and (r.ends_at is null or r.ends_at > now())) then
        raise exception 'RIGHTS_FORBID_KIDS' using errcode = 'P0001';
      end if;
    end if;
    perform public.assert_dual_control(new.id);
    new.published_at := coalesce(new.published_at, now());
  end if;
  return new;
end $$;
create trigger trg_title_publish before insert or update on public.titles
  for each row execute function public.enforce_title_publish();

-- Only kids reviewers (or super_admin) may approve kids-safety.
create or replace function public.enforce_kids_review_actor() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null
     and new.kids_review_status = 'approved'
     and (tg_op = 'INSERT' or old.kids_review_status is distinct from 'approved')
     and not public.has_any_role(array['kids_reviewer','super_admin']::public.app_role[]) then
    raise exception 'KIDS_REVIEW_FORBIDDEN' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger trg_title_kids_review before insert or update on public.titles
  for each row execute function public.enforce_kids_review_actor();

-- Kids reviewers decide through this function (they have no direct write access to titles).
create or replace function public.review_kids_title(p_title_id uuid, p_decision text, p_notes text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.has_any_role(array['kids_reviewer','super_admin']::public.app_role[]) then
    raise exception 'NOT_AUTHORISED' using errcode = '42501';
  end if;
  if p_decision not in ('approved','rejected') then
    raise exception 'INVALID_DECISION' using errcode = 'P0001';
  end if;
  update public.titles
     set kids_review_status = p_decision::public.kids_review_status,
         is_kids_safe = (p_decision = 'approved')
   where id = p_title_id;
  if not found then
    raise exception 'TITLE_NOT_FOUND' using errcode = 'P0002';
  end if;
  insert into public.admin_audit_logs (actor_id, action, entity_type, entity_id, details)
  values (auth.uid(), 'kids_review.' || p_decision, 'title', p_title_id::text, jsonb_build_object('notes', p_notes));
end $$;
revoke execute on function public.review_kids_title(uuid, text, text) from public, anon;
grant execute on function public.review_kids_title(uuid, text, text) to authenticated;

-- Audit publish / unpublish transitions.
create or replace function public.audit_title_status() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (tg_op = 'INSERT' and new.status = 'published') or (tg_op = 'UPDATE' and new.status is distinct from old.status) then
    insert into public.admin_audit_logs (actor_id, action, entity_type, entity_id, details)
    values (auth.uid(), 'title.' || new.status::text, 'title', new.id::text,
            jsonb_build_object('slug', new.slug, 'from', case when tg_op = 'UPDATE' then old.status::text end));
  end if;
  return new;
end $$;
create trigger trg_title_audit after insert or update on public.titles
  for each row execute function public.audit_title_status();

-- Episodes: parent series needs valid rights; the episode needs its own ready video.
create or replace function public.enforce_episode_publish() returns trigger
language plpgsql security definer set search_path = public as $$
declare parent_id uuid;
begin
  if new.status = 'published' and (tg_op = 'INSERT' or old.status is distinct from 'published') then
    select s.series_title_id into parent_id from public.series_seasons s where s.id = new.season_id;
    if parent_id is null or not public.title_has_valid_rights(parent_id) then
      raise exception 'RIGHTS_NOT_APPROVED' using errcode = 'P0001';
    end if;
    if not exists (select 1 from public.video_assets v
                   where v.episode_id = new.id and v.kind = 'main' and v.status = 'ready') then
      raise exception 'VIDEO_NOT_READY' using errcode = 'P0001';
    end if;
    perform public.assert_dual_control(parent_id);
    new.published_at := coalesce(new.published_at, now());
  end if;
  return new;
end $$;
create trigger trg_episode_publish before insert or update on public.episodes
  for each row execute function public.enforce_episode_publish();

-- Seasons only belong to series titles.
create or replace function public.enforce_season_parent() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.titles t where t.id = new.series_title_id and t.type in ('series','kids_series')) then
    raise exception 'SEASON_PARENT_NOT_SERIES' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger trg_season_parent before insert or update of series_title_id on public.series_seasons
  for each row execute function public.enforce_season_parent();

-- ---------------------------------------------------------------- scheduled maintenance (DB-only parts)
create or replace function public.run_maintenance() returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  grace_days int;
  n_rights int; n_titles int; n_grace int; n_expired int; n_sessions int;
begin
  select coalesce((select (value #>> '{}')::int from public.app_config where key = 'subscription.grace_days'), 3) into grace_days;

  update public.rights_records set status = 'expired'
   where status = 'approved' and ends_at is not null and ends_at <= now();
  get diagnostics n_rights = row_count;

  update public.titles t set status = 'unpublished'
   where t.status = 'published' and not public.title_has_valid_rights(t.id);
  get diagnostics n_titles = row_count;

  update public.subscriptions set status = 'grace'
   where status = 'active' and current_period_end < now();
  get diagnostics n_grace = row_count;

  update public.subscriptions set status = 'expired'
   where status in ('active','grace') and current_period_end + make_interval(days => grace_days) < now();
  get diagnostics n_expired = row_count;

  update public.playback_sessions set ended_at = now()
   where ended_at is null and last_heartbeat_at < now() - interval '2 minutes';
  get diagnostics n_sessions = row_count;

  return jsonb_build_object('rights_expired', n_rights, 'titles_unpublished', n_titles,
                            'subscriptions_grace', n_grace, 'subscriptions_expired', n_expired,
                            'sessions_closed', n_sessions);
end $$;
revoke execute on function public.run_maintenance() from public, anon, authenticated;
grant execute on function public.run_maintenance() to service_role;

-- ---------------------------------------------------------------- security self-audit (used by DB tests)
create or replace function public.security_audit() returns table (kind text, object text)
language sql stable security definer set search_path = public, pg_catalog as $$
  select 'no_rls'::text, c.relname::text
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity
  union all
  select 'open_policy', p.tablename || '.' || p.policyname
    from pg_policies p
   where p.schemaname = 'public' and p.qual = 'true'
     and p.tablename in ('rights_records','encryption_keys','payment_webhook_events','transactions','subscriptions',
                         'voucher_batches','vouchers','admin_audit_logs','user_roles','profiles','viewer_profiles',
                         'parental_controls','devices','watch_progress','watch_history','notifications',
                         'support_tickets','playback_sessions','rentals','purchases','video_assets','video_jobs')
  union all
  select 'anon_write', g.table_name || ':' || g.privilege_type
    from information_schema.role_table_grants g
   where g.table_schema = 'public' and g.grantee = 'anon'
     and g.privilege_type in ('INSERT','UPDATE','DELETE','TRUNCATE');
$$;
revoke execute on function public.security_audit() from public, anon, authenticated;
grant execute on function public.security_audit() to service_role;
