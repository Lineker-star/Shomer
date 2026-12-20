-- Phase 10: Web Push subscriptions (VAPID). Written by the server only; owners can see and delete their own.
create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique check (endpoint like 'https://%'),
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now(),
  last_success_at timestamptz
);
create index push_subscriptions_account_idx on public.push_subscriptions (account_id);

alter table public.push_subscriptions enable row level security;
create policy "push_subscriptions: owner select" on public.push_subscriptions for select to authenticated
  using (account_id = (select auth.uid()));
create policy "push_subscriptions: owner delete" on public.push_subscriptions for delete to authenticated
  using (account_id = (select auth.uid()));
revoke insert, update on public.push_subscriptions from anon, authenticated;
revoke all on public.push_subscriptions from anon;
