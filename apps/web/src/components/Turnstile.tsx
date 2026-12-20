import Script from "next/script";
import { turnstileSiteKey } from "@/lib/turnstile";

/** Cloudflare Turnstile widget; renders nothing until NEXT_PUBLIC_TURNSTILE_SITE_KEY is configured. */
export function Turnstile() {
  const siteKey = turnstileSiteKey();
  if (!siteKey) return null;
  return (
    <>
      <Script
        src="https://challenges.cloudflare.com/turnstile/v0/api.js"
        strategy="afterInteractive"
      />
      <div className="cf-turnstile" data-sitekey={siteKey} />
    </>
  );
}
