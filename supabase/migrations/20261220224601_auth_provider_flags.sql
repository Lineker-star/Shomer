-- Off until the owner has configured the provider in Supabase Auth (Google OAuth client / SMS provider).
insert into public.app_config (key, value, is_public, description) values
  ('auth.google_enabled', 'false'::jsonb, true, 'Show "Continue with Google" (needs the Google provider configured in Supabase Auth)'),
  ('auth.phone_enabled', 'false'::jsonb, true, 'Show phone-number sign-in by SMS code (needs an SMS provider configured in Supabase Auth)')
on conflict (key) do nothing;
