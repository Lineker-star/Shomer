-- Passwordless sign-in: a 6-digit code emailed to the visitor. Server-only table (service role).
create table public.login_email_codes (
  id uuid primary key default gen_random_uuid(),
  email text not null check (char_length(email) <= 254),
  code_hash text not null,
  expires_at timestamptz not null,
  attempts int not null default 0,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create index login_email_codes_email_idx on public.login_email_codes (email, created_at desc);
alter table public.login_email_codes enable row level security;
revoke all on public.login_email_codes from anon, authenticated;
