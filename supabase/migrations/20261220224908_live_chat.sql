-- Live chat: messages and bans are written by the server only (it checks the viewer's live session first).
alter table public.live_events add column chat_enabled boolean not null default false;

create table public.live_chat_messages (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.live_events(id) on delete cascade,
  account_id uuid references auth.users(id) on delete set null,
  display_name text not null check (char_length(display_name) between 1 and 40),
  body text not null check (char_length(body) between 1 and 300),
  created_at timestamptz not null default now(),
  hidden_at timestamptz,
  hidden_by uuid references auth.users(id) on delete set null
);
create index live_chat_messages_event_idx on public.live_chat_messages (event_id, created_at);
create index live_chat_messages_account_idx on public.live_chat_messages (account_id);
create index live_chat_messages_hidden_by_idx on public.live_chat_messages (hidden_by);

create table public.live_chat_bans (
  event_id uuid not null references public.live_events(id) on delete cascade,
  account_id uuid not null references auth.users(id) on delete cascade,
  reason text,
  banned_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (event_id, account_id)
);
create index live_chat_bans_account_idx on public.live_chat_bans (account_id);
create index live_chat_bans_by_idx on public.live_chat_bans (banned_by);

alter table public.live_chat_messages enable row level security;
alter table public.live_chat_bans enable row level security;

create policy "live_chat_messages: staff read" on public.live_chat_messages for select to authenticated
  using (public.has_any_role(array['super_admin','content_admin']::public.app_role[]));
create policy "live_chat_messages: staff hide" on public.live_chat_messages for update to authenticated
  using (public.has_any_role(array['super_admin','content_admin']::public.app_role[]))
  with check (public.has_any_role(array['super_admin','content_admin']::public.app_role[]));
create policy "live_chat_bans: staff all" on public.live_chat_bans for all to authenticated
  using (public.has_any_role(array['super_admin','content_admin']::public.app_role[]))
  with check (public.has_any_role(array['super_admin','content_admin']::public.app_role[]));

revoke all on public.live_chat_messages, public.live_chat_bans from anon;
revoke insert, delete, truncate on public.live_chat_messages from authenticated;
revoke truncate on public.live_chat_bans from authenticated;

-- Moderation is audited.
create or replace function public.audit_chat_moderation() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_table_name = 'live_chat_bans' then
    insert into public.admin_audit_logs (actor_id, action, entity_type, entity_id, details)
    values (auth.uid(), 'live_chat.ban', 'live_event', new.event_id::text, jsonb_build_object('reason', new.reason));
  elsif new.hidden_at is not null and old.hidden_at is null then
    insert into public.admin_audit_logs (actor_id, action, entity_type, entity_id, details)
    values (auth.uid(), 'live_chat.hide', 'live_event', new.event_id::text, jsonb_build_object('message_id', new.id));
  end if;
  return new;
end $$;
create trigger trg_chat_ban_audit after insert on public.live_chat_bans
  for each row execute function public.audit_chat_moderation();
create trigger trg_chat_hide_audit after update on public.live_chat_messages
  for each row execute function public.audit_chat_moderation();
