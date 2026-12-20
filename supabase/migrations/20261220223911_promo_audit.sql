-- Every promo code change by staff is audited (promo codes move money).
create or replace function public.audit_promo_change() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.admin_audit_logs (actor_id, action, entity_type, entity_id, details)
  values (auth.uid(), 'promo.' || lower(tg_op), 'promo_code', new.id::text,
          jsonb_build_object('code', new.code, 'percent_off', new.percent_off, 'amount_off_minor', new.amount_off_minor,
                             'is_active', new.is_active, 'max_redemptions', new.max_redemptions));
  return new;
end $$;
create trigger trg_promo_audit after insert or update on public.promo_codes
  for each row execute function public.audit_promo_change();
