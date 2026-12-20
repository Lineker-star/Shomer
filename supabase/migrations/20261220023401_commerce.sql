-- Commerce: plans, prices, subscriptions, transactions, webhook events, vouchers, rentals, purchases.
-- Money = integer minor units + ISO-4217 code (XAF/XOF have 0 decimals: handled in packages/core, never assume 2).

create table public.plans (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[a-z0-9_]+$'),
  name text not null,
  description text,
  max_profiles int not null default 1 check (max_profiles between 1 and 5),
  max_streams int not null default 1 check (max_streams >= 1),
  max_quality text not null default '480p' check (max_quality in ('240p','360p','480p','720p','1080p')),
  max_downloads int not null default 0 check (max_downloads >= 0),
  includes_kids boolean not null default true,
  is_active boolean not null default true,
  sort int not null default 0,
  created_at timestamptz not null default now()
);

create table public.plan_prices (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.plans(id) on delete cascade,
  currency char(3) not null check (currency ~ '^[A-Z]{3}$'),
  country text check (country is null or country ~ '^[A-Z]{2}$'),
  interval text not null default 'month' check (interval in ('month','year')),
  amount_minor bigint not null check (amount_minor >= 0),
  is_placeholder boolean not null default true,    -- owner must confirm real prices
  created_at timestamptz not null default now()
);
create unique index plan_prices_uq on public.plan_prices (plan_id, currency, coalesce(country, ''), interval);

create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references auth.users(id) on delete cascade,
  plan_id uuid not null references public.plans(id),
  status public.sub_status not null default 'active',
  current_period_start timestamptz not null default now(),
  current_period_end timestamptz not null,
  provider text,
  external_ref text,
  cancel_at_period_end boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint sub_period check (current_period_end > current_period_start)
);
create index subscriptions_account_idx on public.subscriptions (account_id);
create index subscriptions_plan_idx on public.subscriptions (plan_id);
create index subscriptions_period_idx on public.subscriptions (current_period_end) where status in ('active','grace');
create trigger trg_subscriptions_updated before update on public.subscriptions
  for each row execute function public.set_updated_at();

create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references auth.users(id) on delete restrict,
  subscription_id uuid references public.subscriptions(id) on delete set null,
  provider text not null,
  provider_reference text,
  idempotency_key text not null unique,
  kind text not null default 'subscription' check (kind in ('subscription','rental','purchase','voucher','refund')),
  status public.tx_status not null default 'pending',
  amount_minor bigint not null check (amount_minor >= 0),
  currency char(3) not null check (currency ~ '^[A-Z]{3}$'),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index transactions_provider_ref_uq on public.transactions (provider, provider_reference) where provider_reference is not null;
create index transactions_account_idx on public.transactions (account_id, created_at desc);
create index transactions_subscription_idx on public.transactions (subscription_id);
create index transactions_pending_idx on public.transactions (created_at) where status = 'pending';
create trigger trg_transactions_updated before update on public.transactions
  for each row execute function public.set_updated_at();

create table public.payment_webhook_events (
  id uuid primary key default gen_random_uuid(),
  provider text not null,
  event_id text not null,
  payload jsonb not null,
  received_at timestamptz not null default now(),
  processed_at timestamptz,
  error text,
  unique (provider, event_id)
);

create table public.voucher_batches (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  distributor text,
  plan_id uuid not null references public.plans(id),
  duration_days int not null check (duration_days > 0),
  price_minor bigint check (price_minor is null or price_minor >= 0),
  currency char(3) check (currency is null or currency ~ '^[A-Z]{3}$'),
  expires_at timestamptz,
  is_dev boolean not null default false,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index voucher_batches_plan_idx on public.voucher_batches (plan_id);
create index voucher_batches_created_by_idx on public.voucher_batches (created_by);

create table public.vouchers (
  id uuid primary key default gen_random_uuid(),
  batch_id uuid not null references public.voucher_batches(id) on delete cascade,
  code_hash text not null unique,          -- hash only; the plaintext code is shown once at generation
  redeemed_by uuid references auth.users(id) on delete set null,
  redeemed_at timestamptz,
  created_at timestamptz not null default now(),
  constraint voucher_redeem_pair check (redeemed_by is null or redeemed_at is not null)
);
create index vouchers_batch_idx on public.vouchers (batch_id);
create index vouchers_redeemed_by_idx on public.vouchers (redeemed_by);

create table public.rentals (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references auth.users(id) on delete cascade,
  title_id uuid not null references public.titles(id) on delete cascade,
  transaction_id uuid references public.transactions(id) on delete set null,
  first_played_at timestamptz,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index rentals_account_idx on public.rentals (account_id);
create index rentals_title_idx on public.rentals (title_id);
create index rentals_transaction_idx on public.rentals (transaction_id);

create table public.purchases (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references auth.users(id) on delete cascade,
  title_id uuid not null references public.titles(id) on delete cascade,
  transaction_id uuid references public.transactions(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (account_id, title_id)
);
create index purchases_title_idx on public.purchases (title_id);
create index purchases_transaction_idx on public.purchases (transaction_id);

-- ================================================================ RLS
alter table public.plans enable row level security;
create policy "plans: public reads active" on public.plans for select to anon, authenticated using (is_active);
create policy "plans: finance reads all" on public.plans for select to authenticated
  using (public.has_any_role(array['finance','super_admin']::public.app_role[]));
create policy "plans: finance insert" on public.plans for insert to authenticated
  with check (public.has_any_role(array['finance','super_admin']::public.app_role[]));
create policy "plans: finance update" on public.plans for update to authenticated
  using (public.has_any_role(array['finance','super_admin']::public.app_role[]))
  with check (public.has_any_role(array['finance','super_admin']::public.app_role[]));

alter table public.plan_prices enable row level security;
create policy "plan_prices: public reads active" on public.plan_prices for select to anon, authenticated
  using (exists (select 1 from public.plans p where p.id = plan_id and p.is_active));
create policy "plan_prices: finance insert" on public.plan_prices for insert to authenticated
  with check (public.has_any_role(array['finance','super_admin']::public.app_role[]));
create policy "plan_prices: finance update" on public.plan_prices for update to authenticated
  using (public.has_any_role(array['finance','super_admin']::public.app_role[]))
  with check (public.has_any_role(array['finance','super_admin']::public.app_role[]));
create policy "plan_prices: finance delete" on public.plan_prices for delete to authenticated
  using (public.has_any_role(array['finance','super_admin']::public.app_role[]));

-- Subscriptions / transactions / rentals / purchases: owners read their own; finance reads all; ONLY the server writes.
do $$
declare t text;
begin
  foreach t in array array['subscriptions','transactions','rentals','purchases'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy %I on public.%I for select to authenticated using (account_id = auth.uid())', t || ': owner select', t);
    execute format('create policy %I on public.%I for select to authenticated using (public.has_any_role(array[''finance'',''super_admin'']::public.app_role[]))', t || ': finance select', t);
    execute format('revoke insert, update, delete on public.%I from authenticated', t);
  end loop;
end $$;
-- Support agents may see subscription status (not payments).
create policy "subscriptions: support select" on public.subscriptions for select to authenticated
  using (public.has_role('support_agent'));

alter table public.payment_webhook_events enable row level security;
create policy "webhook_events: finance read" on public.payment_webhook_events for select to authenticated
  using (public.has_any_role(array['finance','super_admin']::public.app_role[]));
revoke insert, update, delete on public.payment_webhook_events from authenticated;

alter table public.voucher_batches enable row level security;
create policy "voucher_batches: finance read" on public.voucher_batches for select to authenticated
  using (public.has_any_role(array['finance','super_admin']::public.app_role[]));
alter table public.vouchers enable row level security;
create policy "vouchers: finance read" on public.vouchers for select to authenticated
  using (public.has_any_role(array['finance','super_admin']::public.app_role[]));
revoke insert, update, delete on public.voucher_batches, public.vouchers from authenticated;

revoke all on public.subscriptions, public.transactions, public.rentals, public.purchases,
              public.payment_webhook_events, public.voucher_batches, public.vouchers from anon;
