# Security

Reporting: email the address in `/.well-known/security.txt` (set it before launch). Do not open public issues for vulnerabilities.

## Threat model (summary)

| Asset                       | Threat                                     | Control                                                                                                                                                                                   |
| --------------------------- | ------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Accounts                    | Credential stuffing, enumeration           | Supabase Auth, generic sign-in errors, per-IP rate limit (Upstash Redis when configured), Turnstile on sensitive forms, password min length                                               |
| Kids profiles               | Exposure to unreviewed content, tracking   | DB-enforced kids review + rights, PIN lockout (DB + request limit), kids profiles excluded from analytics/error context (`shouldTrack`), guardian consent recorded at creation            |
| Data (users, subscriptions) | IDOR, over-broad reads                     | RLS on every table, `(select auth.uid())` policies, no `USING (true)` on sensitive tables, DB tests per policy, access decisions only on the server (`decideAccess`)                      |
| Paid media                  | Hot-linking, token sharing, stream sharing | HMAC playback tokens (4 h) in the media URL path, per-plan concurrent-stream limit from heartbeats, device caps, signed URLs never cached by shared caches                                |
| Payments                    | Forged/duplicated/wrong-amount webhooks    | Signature verification (HMAC), idempotent `fulfil_transaction`, server-side prices only, amount + currency match before grant, mock providers refused in production                       |
| Admin                       | Privilege misuse, single-person approvals  | Role-gated modules, MFA (aal2) enforced in production, dual control on publishing/rights, append-only audit log, service-role key server-only                                             |
| Vouchers                    | Brute force, CSV injection                 | Codes stored hashed, single-use row lock, redeem rate limit (user + IP) + Turnstile, CSV export neutralises formula prefixes                                                              |
| Secrets                     | Leakage                                    | Env only, validated at startup (names only in errors), gitleaks in CI, `.env*` gitignored, scrubbed error payloads                                                                        |
| Web app                     | XSS, clickjacking, MIME sniffing           | CSP (`frame-ancestors 'none'`, `object-src 'none'`, scoped `connect/img/media-src`), `nosniff`, `X-Frame-Options: DENY`, strict Referrer-Policy, HSTS, Permissions-Policy, React escaping |

## Headers and CSP

Defined in `apps/web/src/lib/security-headers.ts` (unit tested) and applied by `next.config.ts`. Scripts allow `'self'` and `'unsafe-inline'`
(Next.js bootstrap data) — see ADR-0032 for why a nonce is not used yet and the plan to move to one. `'unsafe-eval'` is development only.
Private API responses are `Cache-Control: no-store`.

## "AES-128 is not DRM"

HLS AES-128 only stops casual downloading: the key is delivered to any authorised player, so a determined user with a legitimate
session can record the stream or fetch the key. It is a deterrent, not copy protection. Studio-grade protection needs a DRM
licence service (Widevine/FairPlay/PlayReady) and is out of scope for R1. Content owners' contracts must be read with this in mind.
Mitigations we do provide: short-lived tokens, stream limits, per-session audit, takedown by rights expiry.

## Offline downloads are not DRM (R2)

Downloads (native app) are protected by the app's private sandbox, a server-issued **licence** (default 30 days, shortened to 48 h
after first play, per-account and per-device limits from the plan) and a **sync** that renews or revokes licences whenever the app is
online. A licence that has not synced for 30 days stops playing; a device clock set backwards forces a sync. A user with a rooted
device can copy the file out of the sandbox. Real offline DRM licences are an R3 item (Widevine/FairPlay). Rights holders must agree
to this level of protection before `allow_download` is enabled for their titles.

## Known limits (accepted for R1)

- Voucher codes use unsalted SHA-256 over 40-bit codes; redemption is rate limited. A server-side pepper is a cheap hardening (Phase 10).
- NotchPay signature header/field names are written from its documentation and must be verified against its sandbox before launch.
- In-memory rate limiting is the fallback when Redis is unreachable (per instance, not global).
- Account deletion is a request flow with a retention window; legal retention periods need counsel review.

## CI controls

CodeQL, gitleaks and `pnpm audit --prod --audit-level high` run in `security.yml` (also weekly). Dependabot is configured. Enable
GitHub secret scanning + push protection and branch protection in repo settings (owner action).

## DRM (R3, unverified)

Titles flagged `drm_required` use a vendor licence server (see ADR-0049). Without a configured provider they are refused in production. Offline copies of protected titles are not allowed. Casting is disabled for them. Live-event stream URLs are returned only to authorised sessions but are not individually token-protected once handed out; use the provider’s signed/expiring playback URLs for premium events.
