import "server-only";
import { scrub, scrubString, shouldTrack } from "@shomer/core";

/**
 * Error reporting (Sentry envelope API) and product analytics (PostHog capture API) over plain fetch: no SDK in the
 * bundle, every payload scrubbed first, kids profiles never tracked, silent no-op when not configured.
 */
function parseDsn(dsn: string) {
  try {
    const u = new URL(dsn);
    const project = u.pathname.replace(/^\/+/, "");
    if (!u.username || !project) return null;
    return { key: u.username, endpoint: `${u.protocol}//${u.host}/api/${project}/envelope/` };
  } catch {
    return null;
  }
}

export async function reportError(err: unknown, context?: Record<string, unknown>): Promise<void> {
  const dsn = process.env.SENTRY_DSN;
  const parsed = dsn ? parseDsn(dsn) : null;
  if (!parsed) return;
  const e = err instanceof Error ? err : new Error(String(err));
  const eventId = crypto.randomUUID().replaceAll("-", "");
  const event = {
    event_id: eventId,
    timestamp: Date.now() / 1000,
    platform: "node",
    level: "error",
    environment: process.env.APP_ENV ?? "development",
    exception: { values: [{ type: e.name, value: scrubString(e.message), stacktrace: undefined }] },
    extra: scrub(context ?? {}),
  };
  const body =
    `${JSON.stringify({ event_id: eventId, sent_at: new Date().toISOString() })}\n` +
    `${JSON.stringify({ type: "event" })}\n${JSON.stringify(event)}`;
  try {
    await fetch(parsed.endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-sentry-envelope",
        "X-Sentry-Auth": `Sentry sentry_version=7, sentry_key=${parsed.key}, sentry_client=shomer/1`,
      },
      body,
      signal: AbortSignal.timeout(2000),
    });
  } catch {
    /* reporting must never throw */
  }
}

export async function track(
  event: string,
  distinctId: string,
  props: Record<string, unknown>,
  ctx: { isKids?: boolean | null; consent?: boolean } | null,
): Promise<void> {
  const key = process.env.NEXT_PUBLIC_POSTHOG_KEY;
  const host = process.env.NEXT_PUBLIC_POSTHOG_HOST;
  if (!key || !host || !shouldTrack(ctx)) return;
  try {
    await fetch(`${host.replace(/\/$/, "")}/capture/`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        api_key: key,
        event,
        distinct_id: distinctId,
        properties: scrub(props),
      }),
      signal: AbortSignal.timeout(2000),
    });
  } catch {
    /* analytics must never throw */
  }
}
