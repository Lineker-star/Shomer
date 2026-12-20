-- Phase 7: atomic, idempotent commerce operations. All run as the server (service role) only.

-- Extend (or start) a subscription by N days for a plan. Returns the subscription id.
create or replace function public.grant_subscription(
  p_account uuid, p_plan uuid, p_days int, p_provider text, p_ref text
) returns uuid
language plpgsql security definer set search_path = public as $$
declare s public.subscriptions; v_id uuid;
begin
  if p_days <= 0 then raise exception 'INVALID_DURATION' using errcode = 'P0001'; end if;
  -- Lock the account's latest live subscription for this plan so concurrent grants queue up.
  select * into s from public.subscriptions
   where account_id = p_account and plan_id = p_plan and status in ('active','grace')
   order by current_period_end desc limit 1 for update;
  if found then
    update public.subscriptions
       set current_period_end = greatest(current_period_end, now()) + make_interval(days => p_days),
           status = 'active', cancel_at_period_end = false,
           provider = coalesce(p_provider, provider), external_ref = coalesce(p_ref, external_ref)
     where id = s.id returning id into v_id;
  else
    -- A new plan replaces any other live subscription of the account (one live plan at a time).
    update public.subscriptions set status = 'cancelled', current_period_end = least(current_period_end, now() + interval '1 second')
     where account_id = p_account and status in ('active','grace') and plan_id <> p_plan;
    insert into public.subscriptions (account_id, plan_id, status, current_period_start, current_period_end, provider, external_ref)
    values (p_account, p_plan, 'active', now(), now() + make_interval(days => p_days), p_provider, p_ref)
    returning id into v_id;
  end if;
  return v_id;
end $$;
revoke execute on function public.grant_subscription(uuid, uuid, int, text, text) from public, anon, authenticated;

-- Turn a pending (or just-expired) transaction into its entitlement exactly once.
-- Returns false when it was already fulfilled, so duplicate webhooks never grant twice.
create or replace function public.fulfil_transaction(p_tx uuid, p_provider_ref text default null) returns boolean
language plpgsql security definer set search_path = public as $$
declare t public.transactions; v_sub uuid;
begin
  update public.transactions
     set status = 'succeeded', provider_reference = coalesce(provider_reference, p_provider_ref)
   where id = p_tx and status in ('pending','expired')
   returning * into t;
  if not found then return false; end if;

  if t.kind = 'subscription' then
    v_sub := public.grant_subscription(
      t.account_id, (t.metadata->>'plan_id')::uuid, coalesce((t.metadata->>'days')::int, 30), t.provider, t.provider_reference);
    update public.transactions set subscription_id = v_sub where id = t.id;
  elsif t.kind = 'rental' then
    -- Window to start watching; the 48 h clock starts at first play.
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

-- Mark an unfinished transaction failed / cancelled / expired (never touches a succeeded one).
create or replace function public.close_transaction(p_tx uuid, p_status public.tx_status) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if p_status not in ('failed','cancelled','expired') then raise exception 'INVALID_STATUS' using errcode = 'P0001'; end if;
  update public.transactions set status = p_status where id = p_tx and status = 'pending';
  return found;
end $$;
revoke execute on function public.close_transaction(uuid, public.tx_status) from public, anon, authenticated;

-- Refund: revoke what the transaction granted, mark it refunded and audit it, atomically.
create or replace function public.refund_transaction(p_tx uuid, p_actor uuid, p_reason text) returns boolean
language plpgsql security definer set search_path = public as $$
declare t public.transactions;
begin
  if p_reason is null or char_length(trim(p_reason)) < 5 then raise exception 'REASON_REQUIRED' using errcode = 'P0001'; end if;
  update public.transactions set status = 'refunded' where id = p_tx and status = 'succeeded' returning * into t;
  if not found then return false; end if;
  if t.kind = 'subscription' and t.subscription_id is not null then
    update public.subscriptions set status = 'cancelled', current_period_end = now() + interval '1 second' where id = t.subscription_id;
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

-- Single-use voucher redemption (hash lookup, row lock). The plaintext code never reaches the database.
create or replace function public.redeem_voucher(p_account uuid, p_code_hash text) returns uuid
language plpgsql security definer set search_path = public as $$
declare v public.vouchers; b public.voucher_batches; v_sub uuid;
begin
  select * into v from public.vouchers where code_hash = p_code_hash for update;
  if not found then raise exception 'VOUCHER_INVALID' using errcode = 'P0001'; end if;
  if v.redeemed_at is not null then raise exception 'VOUCHER_USED' using errcode = 'P0001'; end if;
  select * into b from public.voucher_batches where id = v.batch_id;
  if b.expires_at is not null and b.expires_at <= now() then raise exception 'VOUCHER_EXPIRED' using errcode = 'P0001'; end if;
  update public.vouchers set redeemed_by = p_account, redeemed_at = now() where id = v.id;
  v_sub := public.grant_subscription(p_account, b.plan_id, b.duration_days, 'voucher', v.id::text);
  insert into public.transactions (account_id, subscription_id, provider, provider_reference, idempotency_key, kind, status, amount_minor, currency, metadata)
  values (p_account, v_sub, 'voucher', v.id::text, 'voucher:' || v.id::text, 'voucher', 'succeeded',
          coalesce(b.price_minor, 0), coalesce(b.currency, 'XAF'), jsonb_build_object('batch_id', b.id, 'days', b.duration_days));
  return v_sub;
end $$;
revoke execute on function public.redeem_voucher(uuid, text) from public, anon, authenticated;

-- Scheduled maintenance: grace / expiry transitions and renewal reminders (3 days and 1 day before the period ends).
create or replace function public.billing_maintenance(p_grace_days int default 3) returns jsonb
language plpgsql security definer set search_path = public as $$
declare to_grace int; to_expired int; reminders int := 0; n int;
begin
  update public.subscriptions set status = 'grace'
   where status = 'active' and current_period_end <= now() and not cancel_at_period_end;
  get diagnostics to_grace = row_count;
  update public.subscriptions set status = 'expired'
   where (status = 'active' and cancel_at_period_end and current_period_end <= now())
      or (status = 'grace' and current_period_end + make_interval(days => p_grace_days) <= now());
  get diagnostics to_expired = row_count;

  insert into public.notifications (account_id, category, payload, dedupe_key)
  select s.account_id, 'billing',
         jsonb_build_object('key', case when s.current_period_end - now() <= interval '1 day' then 'renewal1d' else 'renewal3d' end,
                            'ends', s.current_period_end),
         'renewal:' || s.id::text || ':' || (case when s.current_period_end - now() <= interval '1 day' then '1d' else '3d' end)
           || ':' || to_char(s.current_period_end, 'YYYYMMDD')
    from public.subscriptions s
   where s.status = 'active' and not s.cancel_at_period_end
     and s.current_period_end > now() and s.current_period_end - now() <= interval '3 days'
  on conflict (account_id, dedupe_key) do nothing;
  get diagnostics n = row_count; reminders := n;
  return jsonb_build_object('to_grace', to_grace, 'to_expired', to_expired, 'reminders', reminders);
end $$;
revoke execute on function public.billing_maintenance(int) from public, anon, authenticated;
