-- Operations: support tickets and app_config (feature flags).

create table public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  account_id uuid references auth.users(id) on delete set null,
  subject text not null check (char_length(subject) between 1 and 200),
  body text not null check (char_length(body) <= 5000),
  status text not null default 'open' check (status in ('open','pending','resolved','closed')),
  assigned_to uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index support_tickets_account_idx on public.support_tickets (account_id);
create index support_tickets_assigned_idx on public.support_tickets (assigned_to);
create trigger trg_support_tickets_updated before update on public.support_tickets
  for each row execute function public.set_updated_at();

create table public.app_config (
  key text primary key,
  value jsonb not null,
  is_public boolean not null default false,
  description text,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);
create index app_config_updated_by_idx on public.app_config (updated_by);

create or replace function public.app_config_stamp() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  if auth.uid() is not null then
    new.updated_by := auth.uid();
  end if;
  return new;
end $$;
create trigger trg_app_config_stamp before insert or update on public.app_config
  for each row execute function public.app_config_stamp();

create or replace function public.audit_config_change() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.admin_audit_logs (actor_id, action, entity_type, entity_id, details)
  values (auth.uid(), 'config.' || lower(tg_op), 'app_config', new.key, jsonb_build_object('is_public', new.is_public));
  return new;
end $$;
create trigger trg_app_config_audit after insert or update on public.app_config
  for each row execute function public.audit_config_change();

-- ================================================================ RLS
alter table public.support_tickets enable row level security;
create policy "tickets: owner select" on public.support_tickets for select to authenticated using (account_id = auth.uid());
create policy "tickets: owner insert" on public.support_tickets for insert to authenticated
  with check (account_id = auth.uid() and status = 'open' and assigned_to is null);
create policy "tickets: support select" on public.support_tickets for select to authenticated
  using (public.has_any_role(array['support_agent','super_admin']::public.app_role[]));
create policy "tickets: support update" on public.support_tickets for update to authenticated
  using (public.has_any_role(array['support_agent','super_admin']::public.app_role[]))
  with check (public.has_any_role(array['support_agent','super_admin']::public.app_role[]));

alter table public.app_config enable row level security;
create policy "app_config: public keys readable" on public.app_config for select to anon, authenticated using (is_public);
create policy "app_config: super_admin read all" on public.app_config for select to authenticated using (public.has_role('super_admin'));
create policy "app_config: super_admin insert" on public.app_config for insert to authenticated with check (public.has_role('super_admin'));
create policy "app_config: super_admin update" on public.app_config for update to authenticated
  using (public.has_role('super_admin')) with check (public.has_role('super_admin'));
create policy "app_config: super_admin delete" on public.app_config for delete to authenticated using (public.has_role('super_admin'));

revoke all on public.support_tickets from anon;
revoke insert, update, delete on public.app_config from anon;
