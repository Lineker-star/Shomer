# Verify shomerr.site in Resend (customer emails)

Why: until the domain is verified, Resend only delivers to the Resend account owner's own address. Verifying lets Shomerr send from `no-reply@shomerr.site` to anyone (admin codes now; account emails once Supabase is pointed at Resend).

DNS for shomerr.site is served by the registrar's DNS parking (`*.dns-parking.com`), so records are added in the registrar's DNS panel (the same place the Vercel records were added).

## 1. Add the domain in Resend

1. resend.com → Domains → Add Domain → `shomerr.site`, region closest to your users.
2. Resend shows 3–4 records (usually: one TXT `resend._domainkey` (DKIM), one MX `send` and one TXT `send` (SPF/return path), and optionally a DMARC TXT). Keep that page open.

## 2. Add the records at your DNS host

Copy each record exactly: type, name (host) and value. If the panel appends `.shomerr.site` itself, enter only the part before it (e.g. `resend._domainkey`, `send`). Do not remove the existing Vercel A/CNAME records.

## 3. Verify

Back in Resend click **Verify DNS Records**. It can take minutes to a few hours. Status turns **Verified**.

## 4. Create a sending API key

Resend → API Keys → Create → permission **Sending access**, domain `shomerr.site`. Put it in `RESEND_API_KEY` (Vercel production env and `apps/web/.env.local`). `EMAIL_FROM` is already `Shomerr <no-reply@shomerr.site>`.

## 5. Make Supabase account emails (sign-up confirmation, password reset) come from Shomerr

Supabase dashboard → Project Settings → Authentication → SMTP Settings → enable custom SMTP:
host `smtp.resend.com`, port `465`, username `resend`, password = the Resend API key, sender `no-reply@shomerr.site`, sender name `Shomerr`.

Safety net: if the Resend send fails for the admin 2FA code (for example the domain is not verified yet), the app retries with Resend's sandbox sender, which still reaches the Resend account owner.
