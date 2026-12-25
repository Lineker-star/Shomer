-- "New on Shomerr" announcements: when staff publish a title, every account gets an in-app notification
-- (unless they turned in-app Announcements off). Push delivery honours the push preference separately.

create or replace function public.notify_new_title(p_title_id uuid) returns integer
language plpgsql security definer set search_path = public as $$
declare
  t record;
  n integer;
begin
  select id, slug, original_title, status, is_kids_safe into t from public.titles where id = p_title_id;
  if not found or t.status <> 'published' then
    return 0;
  end if;
  insert into public.notifications (account_id, category, payload, dedupe_key)
  select p.id, 'announcements',
         jsonb_build_object('key', 'newTitle', 'slug', t.slug, 'name', t.original_title, 'title_id', t.id),
         'title:' || t.id::text
    from public.profiles p
   where not exists (
     select 1 from public.notification_prefs np
      where np.account_id = p.id and np.category = 'announcements' and np.in_app = false
   )
  on conflict (account_id, dedupe_key) do nothing;
  get diagnostics n = row_count;
  return n;
end $$;

revoke all on function public.notify_new_title(uuid) from public, anon, authenticated;
grant execute on function public.notify_new_title(uuid) to service_role;

-- Cheap unread badge for the app header and tab bar (RLS already limits rows to the caller).
create index if not exists notifications_unread_idx on public.notifications (account_id) where read_at is null;
