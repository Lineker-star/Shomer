-- Email one-time codes for the admin second factor. Server-only: RLS on, no policies, no client grants.
create table public.admin_email_codes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  code_hash text not null,
  expires_at timestamptz not null,
  attempts int not null default 0,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create index admin_email_codes_user_idx on public.admin_email_codes (user_id, created_at desc);
alter table public.admin_email_codes enable row level security;
revoke all on public.admin_email_codes from anon, authenticated;
