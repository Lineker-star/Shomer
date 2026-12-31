# Deploying the web app on Vercel

The web app is `apps/web`. `apps/web/vercel.json` sets the install and build commands for the pnpm monorepo.

## 1. Create the project

1. vercel.com → **Add New → Project** → import `Lineker-star/Shomer`.
2. **Root Directory:** `apps/web`. Leave "Include source files outside of the Root Directory" ON.
3. Framework: Next.js (detected). Node.js version: 22.x (Settings → General).
4. Add the environment variables below **before** the first deploy, then deploy.

## 2. Environment variables (Production)

Copy the values from `apps/web/.env.local` unless noted. Never paste them into chat or commit them.

| Variable                                                                                                                | Value                                                                                |
| ----------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `APP_ENV`                                                                                                               | `staging` until a real payment provider is configured (see below), then `production` |
| `NEXT_PUBLIC_APP_URL`                                                                                                   | your Vercel address, e.g. `https://shomer.vercel.app` (no trailing slash)            |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`                                | same as local                                                                        |
| `VIDEO_PROVIDER`                                                                                                        | `r2hls`                                                                              |
| `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_MASTERS`, `R2_BUCKET_MEDIA`, `R2_BUCKET_PUBLIC` | same as local                                                                        |
| `MEDIA_WORKER_URL`, `PLAYBACK_JWT_SECRET`, `KEY_ENCRYPTION_MASTER_KEY`, `INTERNAL_WORKER_HMAC_SECRET`                   | same as local (the worker already holds the same `PLAYBACK_JWT_SECRET`)              |
| `CRON_SECRET`                                                                                                           | any new 32+ character random value                                                   |
| `ADMIN_SECRET_PATH`                                                                                                     | same as local, or a new one (the secret admin link)                                  |
| `PAYMENT_PROVIDERS`                                                                                                     | a real provider list once you have one; `mock` is refused when `APP_ENV=production`  |
| `NEXT_PUBLIC_ANDROID_APK_URL`, `NEXT_PUBLIC_PLAY_STORE_URL`, `NEXT_PUBLIC_APP_STORE_URL`                                | optional, only when published (https)                                                |

Do **not** set `E2E_NO_RATELIMIT`.

## 3. After the first deploy (uses the real address)

1. **Supabase** → Authentication → URL Configuration: Site URL = your address; add `https://your-address/**` to Redirect URLs.
2. **Media worker:** set `ALLOWED_ORIGIN` in `apps/media-worker/wrangler.toml` to your address, then `cd apps/media-worker && pnpm exec wrangler deploy`.
3. **R2 CORS** (browser uploads): edit the origin list and run
   `pnpm exec wrangler r2 bucket cors set shomer-masters --file cors.json` (allowed method `PUT`, header `content-type`).
4. **Scheduled jobs:** add GitHub repository secrets `APP_URL` (your address) and `CRON_SECRET` (same value as in Vercel) so the billing and uptime workflows run.
5. Visit `https://your-address/<ADMIN_SECRET_PATH>`, sign in as an admin and test an upload.

## 4. Going live (`APP_ENV=production`)

Production refuses the mock payment provider and the mock video provider. Configure at least one real payment provider (see `docs/OWNER_CHECKLIST.md`), set `PAYMENT_PROVIDERS`, then change `APP_ENV` to `production` and redeploy. Vercel's free Hobby plan does not allow commercial use; use Pro for a paid service.

## 5. The converter

Uploaded films are converted by `services/transcoder` on a computer with FFmpeg (it starts at Windows sign-in via `scripts/install-autostart.ps1`). It needs `apps/web/.env.local` on that computer; it is not part of the Vercel deployment.

## 6. Domain shomerr.site and the emailed admin code

1. Vercel → Project → Settings → Domains: add `shomerr.site` and `www.shomerr.site`; set the DNS records Vercel shows at your domain registrar.
2. Set `NEXT_PUBLIC_APP_URL=https://shomerr.site`; redeploy. Supabase Site URL and redirect URLs: add both domains.
3. Create a free resend.com account with the admin email, create an API key, and add `RESEND_API_KEY` and `ADMIN_EMAIL_2FA=true` in Vercel. Until the domain is verified in Resend, codes can only be sent to the Resend account owner's email.
4. Set a new `ADMIN_SECRET_PATH` in Vercel (the secret door) and redeploy.
