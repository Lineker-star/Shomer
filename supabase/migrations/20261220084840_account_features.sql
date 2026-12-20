-- Phase 4: guardian consent for kids profiles, account deletion requests.

alter table public.viewer_profiles
  add column guardian_confirmed_at timestamptz;

-- A kids profile may only exist with recorded guardian consent (SPEC 16: parental consent at kids-profile creation).
update public.viewer_profiles set guardian_confirmed_at = created_at where is_kids and guardian_confirmed_at is null;
alter table public.viewer_profiles
  add constraint kids_profile_needs_guardian_consent check (not is_kids or guardian_confirmed_at is not null);

-- Deletion is requested by the account holder (owner UPDATE policy on profiles) and executed by a
-- maintenance job after a 30-day grace period.
alter table public.profiles
  add column deletion_requested_at timestamptz;
