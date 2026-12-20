-- Phase 12: promo codes, gift subscriptions, group (church) seats. All writes go through server-only functions.

alter table public.plans add column seats int not null default 0 check (seats between 0 and 50);

-- ------------------------------------------------------------------ promo codes
create table public.promo_codes (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-Z0-9_-]{3,24}$'),
  percent_off int check (percent_off between 1 and 90),
  amount_off_minor bigint check (amount_off_minor > 0),
  currency char(3) check (currency is null or currency ~ '^[A-Z]{3}$'),
  plan_id uuid references public.plans(id) on delete cascade,
  max_redemptions int check (max_redemptions is null or max_redemptions > 0),
  redeemed_count int not null default 0,
  expires_at timestamptz,
  is_active boolean not null default true,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint promo_one_kind check ((percent_off is not null) <> (amount_off_minor is not null)),
  constraint promo_amount_currency check (amount_off_minor is null or currency is not null)
);
create index promo_codes_plan_idx on public.promo_codes (plan_id);
create index promo_codes_created_by_idx on public.promo_codes (created_by);

create table public.promo_redemptions (
  id uuid primary key default gen_random_uuid(),
  promo_id uuid not null references public.promo_codes(id) on delete cascade,
  account_id uuid not null references auth.users(id) on delete cascade,
  transaction_id uuid references public.transactions(id) on delete set null,
  discount_minor bigint not null check (discount_minor > 0),
  created_at timestamptz not null default now(),
  unique (promo_id, account_id)
);
create index promo_redemptions_account_idx on public.promo_redemptions (account_id);
create index promo_redemptions_tx_idx on public.promo_redemptions (transaction_id);

-- Price a promo for one checkout. Raises PROMO_* codes; never writes (redemption is recorded on fulfilment).
create or replace function public.quote_promo(p_code text, p_account uuid, p_plan uuid, p_currency text, p_amount bigint)
returns table (promo_id uuid, discount_minor bigint)
language plpgsql security definer set search_path = public as $$
declare p public.promo_codes; d bigint;
begin
  select * into p from public.promo_codes where code = upper(trim(p_code));
  if not found or not p.is_active then raise exception 'PROMO_INVALID' using errcode = 'P0001'; end if;
  if p.expires_at is not null and p.expires_at <= now() then raise exception 'PROMO_EXPIRED' using errcode = 'P0001'; end if;
  if p.max_redemptions is not null and p.redeemed_count >= p.max_redemptions then
    raise exception 'PROMO_EXHAUSTED' using errcode = 'P0001'; end if;
  if p.plan_id is not null and p.plan_id is distinct from p_plan then
    raise exception 'PROMO_NOT_APPLICABLE' using errcode = 'P0001'; end if;
  if exists (select 1 from public.promo_redemptions r where r.promo_id = p.id and r.account_id = p_account) then
    raise exception 'PROMO_USED' using errcode = 'P0001'; end if;
  if p.percent_off is not null then
    d := (p_amount * p.percent_off) / 100;
  else
    if p.currency is distinct from p_currency then raise exception 'PROMO_NOT_APPLICABLE' using errcode = 'P0001'; end if;
    d := p.amount_off_minor;
  end if;
  if d <= 0 or d >= p_amount then raise exception 'PROMO_NOT_APPLICABLE' using errcode = 'P0001'; end if;
  return query select p.id, d;
end $$;
revoke execute on function public.quote_promo(text, uuid, uuid, text, bigint) from public, anon, authenticated;

-- ------------------------------------------------------------------ gifts
create table public.gifts (
  id uuid primary key default gen_random_uuid(),
  purchaser_id uuid references auth.users(id) on delete set null,
  transaction_id uuid references public.transactions(id) on delete set null,
  plan_id uuid not null references public.plans(id),
  days int not null check (days > 0),
  code text not null unique,
  message text check (message is null or char_length(message) <= 200),
  status text not null default 'pending' check (status in ('pending','paid','redeemed','void')),
  redeemed_by uuid references auth.users(id) on delete set null,
  redeemed_at timestamptz,
  subscription_id uuid references public.subscriptions(id) on delete set null,
  created_at timestamptz not null default now()
);
create index gifts_purchaser_idx on public.gifts (purchaser_id);
create index gifts_tx_idx on public.gifts (transaction_id);
create index gifts_plan_idx on public.gifts (plan_id);
create index gifts_redeemed_by_idx on public.gifts (redeemed_by);
create index gifts_sub_idx on public.gifts (subscription_id);

create or replace function public.redeem_gift(p_account uuid, p_code text) returns uuid
language plpgsql security definer set search_path = public as $$
declare g public.gifts; v_sub uuid;
begin
  select * into g from public.gifts where code = upper(trim(p_code)) for update;
  if not found or g.status in ('pending','void') then raise exception 'GIFT_INVALID' using errcode = 'P0001'; end if;
  if g.status = 'redeemed' then raise exception 'GIFT_USED' using errcode = 'P0001'; end if;
  v_sub := public.grant_subscription(p_account, g.plan_id, g.days, 'gift', g.id::text);
  update public.gifts set status = 'redeemed', redeemed_by = p_account, redeemed_at = now(), subscription_id = v_sub where id = g.id;
  insert into public.transactions (account_id, subscription_id, provider, provider_reference, idempotency_key, kind, status, amount_minor, currency, metadata)
  values (p_account, v_sub, 'gift', g.id::text, 'gift:' || g.id::text, 'voucher', 'succeeded', 0, 'XAF',
          jsonb_build_object('gift_id', g.id, 'days', g.days));
  return v_sub;
end $$;
revoke execute on function public.redeem_gift(uuid, text) from public, anon, authenticated;

-- ------------------------------------------------------------------ group seats
create table public.group_seats (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  invite_code text not null unique,
  member_id uuid references auth.users(id) on delete set null,
  member_subscription_id uuid references public.subscriptions(id) on delete set null,
  status text not null default 'open' check (status in ('open','active','revoked')),
  claimed_at timestamptz,
  created_at timestamptz not null default now()
);
create index group_seats_owner_idx on public.group_seats (owner_id);
create index group_seats_member_idx on public.group_seats (member_id);
create index group_seats_msub_idx on public.group_seats (member_subscription_id);
create unique index group_seats_one_active_member on public.group_seats (member_id) where status = 'active';

create or replace function public.owner_group_sub(p_owner uuid) returns public.subscriptions
language sql stable security definer set search_path = public as $$
  select s.* from public.subscriptions s join public.plans p on p.id = s.plan_id
   where s.account_id = p_owner and s.status in ('active','grace') and s.current_period_end > now() and p.seats > 0
     and s.provider is distinct from 'group'
   order by s.current_period_end desc limit 1;
$$;
revoke execute on function public.owner_group_sub(uuid) from public, anon, authenticated;

create or replace function public.create_group_seat(p_owner uuid) returns text
language plpgsql security definer set search_path = public as $$
declare s public.subscriptions; cap int; used int; v_code text;
begin
  s := public.owner_group_sub(p_owner);
  if s.id is null then raise exception 'NO_GROUP_PLAN' using errcode = 'P0001'; end if;
  select seats into cap from public.plans where id = s.plan_id;
  select count(*) into used from public.group_seats where owner_id = p_owner and status <> 'revoked';
  if used >= cap then raise exception 'SEAT_LIMIT' using errcode = 'P0001'; end if;
  v_code := 'GRP-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 16));
  insert into public.group_seats (owner_id, invite_code) values (p_owner, v_code);
  return v_code;
end $$;
revoke execute on function public.create_group_seat(uuid) from public, anon, authenticated;

create or replace function public.claim_group_seat(p_account uuid, p_code text) returns uuid
language plpgsql security definer set search_path = public as $$
declare g public.group_seats; s public.subscriptions; v_sub uuid;
begin
  select * into g from public.group_seats where invite_code = upper(trim(p_code)) for update;
  if not found or g.status = 'revoked' then raise exception 'SEAT_INVALID' using errcode = 'P0001'; end if;
  if g.status = 'active' then raise exception 'SEAT_TAKEN' using errcode = 'P0001'; end if;
  if g.owner_id = p_account then raise exception 'SEAT_OWN' using errcode = 'P0001'; end if;
  if exists (select 1 from public.group_seats where member_id = p_account and status = 'active') then
    raise exception 'SEAT_ALREADY_MEMBER' using errcode = 'P0001'; end if;
  s := public.owner_group_sub(g.owner_id);
  if s.id is null then raise exception 'NO_GROUP_PLAN' using errcode = 'P0001'; end if;
  insert into public.subscriptions (account_id, plan_id, status, current_period_start, current_period_end, provider, external_ref)
  values (p_account, s.plan_id, 'active', now(), s.current_period_end, 'group', g.id::text)
  returning id into v_sub;
  update public.group_seats set status = 'active', member_id = p_account, member_subscription_id = v_sub, claimed_at = now() where id = g.id;
  return v_sub;
end $$;
revoke execute on function public.claim_group_seat(uuid, text) from public, anon, authenticated;

create or replace function public.revoke_group_seat(p_owner uuid, p_seat uuid) returns boolean
language plpgsql security definer set search_path = public as $$
declare g public.group_seats;
begin
  select * into g from public.group_seats where id = p_seat and owner_id = p_owner for update;
  if not found or g.status = 'revoked' then return false; end if;
  update public.group_seats set status = 'revoked' where id = g.id;
  if g.member_subscription_id is not null then
    update public.subscriptions set status = 'cancelled', current_period_end = now() + interval '1 second'
     where id = g.member_subscription_id;
  end if;
  return true;
end $$;
revoke execute on function public.revoke_group_seat(uuid, uuid) from public, anon, authenticated;

-- Members follow the owner's plan: same end date while it lives, cancelled when it does not.
create or replace function public.sync_group_seats() returns int
language plpgsql security definer set search_path = public as $$
declare g public.group_seats; s public.subscriptions; n int := 0;
begin
  for g in select * from public.group_seats where status = 'active' loop
    s := public.owner_group_sub(g.owner_id);
    if s.id is null then
      update public.group_seats set status = 'revoked' where id = g.id;
      update public.subscriptions set status = 'cancelled', current_period_end = now() + interval '1 second'
       where id = g.member_subscription_id and status in ('active','grace');
      n := n + 1;
    else
      update public.subscriptions set status = 'active', plan_id = s.plan_id, current_period_end = s.current_period_end
       where id = g.member_subscription_id and (current_period_end <> s.current_period_end or plan_id <> s.plan_id)
         and status in ('active','grace');
      if found then n := n + 1; end if;
    end if;
  end loop;
  return n;
end $$;
revoke execute on function public.sync_group_seats() from public, anon, authenticated;

-- ------------------------------------------------------------------ fulfilment / refund learn about promos and gifts
create or replace function public.fulfil_transaction(p_tx uuid, p_provider_ref text default null) returns boolean
language plpgsql security definer set search_path = public as $$
declare t public.transactions; v_sub uuid; v_promo uuid; v_gift uuid;
begin
  update public.transactions
     set status = 'succeeded', provider_reference = coalesce(provider_reference, p_provider_ref)
   where id = p_tx and status in ('pending','expired')
   returning * into t;
  if not found then return false; end if;

  if t.kind = 'subscription' then
    if t.metadata ? 'gift_id' then
      -- A gift is paid by the buyer and redeemed by someone else: nothing is granted to the payer.
      v_gift := (t.metadata->>'gift_id')::uuid;
      update public.gifts set status = 'paid', transaction_id = t.id where id = v_gift and status = 'pending';
    else
      v_sub := public.grant_subscription(
        t.account_id, (t.metadata->>'plan_id')::uuid, coalesce((t.metadata->>'days')::int, 30), t.provider, t.provider_reference);
      update public.transactions set subscription_id = v_sub where id = t.id;
      perform public.sync_group_seats();
    end if;
    if t.metadata ? 'promo_id' then
      v_promo := (t.metadata->>'promo_id')::uuid;
      insert into public.promo_redemptions (promo_id, account_id, transaction_id, discount_minor)
      values (v_promo, t.account_id, t.id, coalesce((t.metadata->>'discount_minor')::bigint, 1))
      on conflict (promo_id, account_id) do nothing;
      if found then update public.promo_codes set redeemed_count = redeemed_count + 1 where id = v_promo; end if;
    end if;
  elsif t.kind = 'rental' then
    insert into public.rentals (account_id, title_id, transaction_id, expires_at)
    values (t.account_id, (t.metadata->>'title_id')::uuid, t.id, now() + interval '30 days');
  elsif t.kind = 'purchase' then
    insert into public.purchases (account_id, title_id, transaction_id)
    values (t.account_id, (t.metadata->>'title_id')::uuid, t.id)
    on conflict (account_id, title_id) do nothing;
  end if;
  return true;
end $$;
revoke execute on function public.fulfil_transaction(uuid, text) from public, anon, authenticated;

create or replace function public.refund_transaction(p_tx uuid, p_actor uuid, p_reason text) returns boolean
language plpgsql security definer set search_path = public as $$
declare t public.transactions; g public.gifts;
begin
  if p_reason is null or char_length(trim(p_reason)) < 5 then raise exception 'REASON_REQUIRED' using errcode = 'P0001'; end if;
  update public.transactions set status = 'refunded' where id = p_tx and status = 'succeeded' returning * into t;
  if not found then return false; end if;
  if t.kind = 'subscription' and t.metadata ? 'gift_id' then
    select * into g from public.gifts where id = (t.metadata->>'gift_id')::uuid for update;
    if found then
      update public.gifts set status = 'void' where id = g.id;
      if g.subscription_id is not null then
        update public.subscriptions set status = 'cancelled', current_period_end = now() + interval '1 second' where id = g.subscription_id;
      end if;
    end if;
  elsif t.kind = 'subscription' and t.subscription_id is not null then
    update public.subscriptions set status = 'cancelled', current_period_end = now() + interval '1 second' where id = t.subscription_id;
    perform public.sync_group_seats();
  elsif t.kind = 'rental' then
    delete from public.rentals where transaction_id = t.id;
  elsif t.kind = 'purchase' then
    delete from public.purchases where transaction_id = t.id;
  end if;
  insert into public.admin_audit_logs (actor_id, action, entity_type, entity_id, details)
  values (p_actor, 'transaction.refunded', 'transaction', t.id::text,
          jsonb_build_object('reason', trim(p_reason), 'amount_minor', t.amount_minor, 'currency', t.currency, 'kind', t.kind));
  return true;
end $$;
revoke execute on function public.refund_transaction(uuid, uuid, text) from public, anon, authenticated;

-- ------------------------------------------------------------------ RLS
alter table public.promo_codes enable row level security;
alter table public.promo_redemptions enable row level security;
alter table public.gifts enable row level security;
alter table public.group_seats enable row level security;

create policy "promo_codes: staff all" on public.promo_codes for all to authenticated
  using (public.has_any_role(array['super_admin','finance']::public.app_role[]))
  with check (public.has_any_role(array['super_admin','finance']::public.app_role[]));
create policy "promo_redemptions: staff read" on public.promo_redemptions for select to authenticated
  using (public.has_any_role(array['super_admin','finance']::public.app_role[]));
create policy "gifts: purchaser reads own" on public.gifts for select to authenticated
  using (purchaser_id = (select auth.uid()));
create policy "group_seats: owner or member reads" on public.group_seats for select to authenticated
  using (owner_id = (select auth.uid()) or member_id = (select auth.uid()));

revoke all on public.promo_codes, public.promo_redemptions, public.gifts, public.group_seats from anon;
revoke insert, update, delete, truncate on public.promo_redemptions, public.gifts, public.group_seats from authenticated;
revoke truncate on public.promo_codes from authenticated;

-- A group plan for churches and small organisations (placeholder prices; the owner must confirm them).
insert into public.plans (code, name, description, max_profiles, max_streams, max_quality, max_downloads, includes_kids, sort, seats)
values ('group', 'Church / Group', 'One subscription shared with up to 10 other accounts. Demo plan - owner must confirm.', 5, 3, '1080p', 20, true, 40, 10)
on conflict do nothing;
insert into public.plan_prices (plan_id, currency, interval, amount_minor, is_placeholder)
select p.id, v.currency, 'month', v.amount, true
from (values ('group','XAF',15000), ('group','EUR',2499), ('group','USD',2999)) v(code, currency, amount)
join public.plans p on p.code = v.code
on conflict do nothing;
