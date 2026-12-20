import "server-only";
import { getEnv } from "@/env";

export function turnstileSiteKey(): string | undefined {
  return getEnv().NEXT_PUBLIC_TURNSTILE_SITE_KEY;
}

/** When Turnstile is not configured (local dev) the check is skipped; once a secret is set it is mandatory. */
export async function verifyTurnstile(token: string | null, ip: string): Promise<boolean> {
  const secret = getEnv().TURNSTILE_SECRET_KEY;
  if (!secret) return true;
  if (!token) return false;
  try {
    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      body: new URLSearchParams({ secret, response: token, remoteip: ip }),
      signal: AbortSignal.timeout(5000),
    });
    const json = (await res.json()) as { success?: boolean };
    return json.success === true;
  } catch {
    return false;
  }
}
