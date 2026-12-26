-- Easy publishing: no rights-approval gate, no dual control, and an uploaded video is playable as is (no conversion).
-- Kids-safety review stays (it protects children, and only applies to titles flagged kids-safe).

-- How a video asset is delivered: 'hls' (converted) or 'direct' (the original uploaded file, played as is).
alter table public.video_assets
  add column if not exists delivery text not null default 'hls' check (delivery in ('hls','direct'));

create or replace function public.enforce_title_publish() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'published' and (tg_op = 'INSERT' or old.status is distinct from 'published') then
    if new.type in ('film','music_video','kids_film','documentary','teaching','short')
       and not exists (select 1 from public.video_assets v
                       where v.title_id = new.id and v.kind = 'main' and v.status = 'ready') then
      raise exception 'VIDEO_NOT_READY' using errcode = 'P0001';
    end if;
    if new.is_kids_safe and new.kids_review_status is distinct from 'approved' then
      raise exception 'KIDS_REVIEW_REQUIRED' using errcode = 'P0001';
    end if;
    new.published_at := coalesce(new.published_at, now());
  end if;
  return new;
end $$;

create or replace function public.enforce_episode_publish() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'published' and (tg_op = 'INSERT' or old.status is distinct from 'published') then
    if not exists (select 1 from public.video_assets v
                   where v.episode_id = new.id and v.kind = 'main' and v.status = 'ready') then
      raise exception 'VIDEO_NOT_READY' using errcode = 'P0001';
    end if;
    new.published_at := coalesce(new.published_at, now());
  end if;
  return new;
end $$;

-- Maintenance no longer unpublishes titles for lacking an approved rights record.
create or replace function public.run_maintenance() returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  grace_days int;
  n_rights int; n_grace int; n_expired int; n_sessions int;
begin
  select coalesce((select (value #>> '{}')::int from public.app_config where key = 'subscription.grace_days'), 3) into grace_days;

  update public.rights_records set status = 'expired'
   where status = 'approved' and ends_at is not null and ends_at <= now();
  get diagnostics n_rights = row_count;

  update public.subscriptions set status = 'grace'
   where status = 'active' and current_period_end < now();
  get diagnostics n_grace = row_count;

  update public.subscriptions set status = 'expired'
   where status in ('active','grace') and current_period_end + make_interval(days => grace_days) < now();
  get diagnostics n_expired = row_count;

  update public.playback_sessions set ended_at = now()
   where ended_at is null and last_heartbeat_at < now() - interval '2 minutes';
  get diagnostics n_sessions = row_count;

  return jsonb_build_object('rights_expired', n_rights, 'titles_unpublished', 0,
                            'subscriptions_grace', n_grace, 'subscriptions_expired', n_expired,
                            'sessions_closed', n_sessions);
end $$;
revoke execute on function public.run_maintenance() from public, anon, authenticated;
grant execute on function public.run_maintenance() to service_role;
