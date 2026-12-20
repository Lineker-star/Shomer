-- Partner portal fixes: anon has no access; partners may keep editing while changes are requested.
revoke all on public.partners from anon;
revoke all on public.partner_submissions from anon;
revoke delete, truncate on public.partners from authenticated;
revoke delete, truncate on public.partner_submissions from authenticated;

drop policy "partner_submissions: partner update" on public.partner_submissions;
create policy "partner_submissions: partner update" on public.partner_submissions for update to authenticated
  using (public.owns_partner(partner_id) and status in ('draft','changes_requested'))
  with check (public.owns_partner(partner_id) and status in ('draft','changes_requested','submitted'));
