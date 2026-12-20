import "server-only";
import { NextResponse, type NextRequest } from "next/server";

export const apiError = (status: number, code: string, headers?: Record<string, string>) =>
  NextResponse.json(
    { error: { code } },
    { status, headers: { "Cache-Control": "no-store", ...headers } },
  );

export const apiOk = (body: unknown) =>
  NextResponse.json(body, { headers: { "Cache-Control": "no-store" } });

/** Same-origin check for state-changing JSON endpoints (cookies authenticate, so cross-site posts must fail). */
export function sameOrigin(req: NextRequest): boolean {
  // Bearer-token clients (native app) carry no ambient credentials, so there is nothing for a cross-site page to ride on.
  if (/^Bearer \S{20,}$/.test(req.headers.get("authorization") ?? "")) return true;
  const origin = req.headers.get("origin");
  return Boolean(origin) && new URL(origin!).host === req.headers.get("host");
}

/** Parses a JSON body; also accepts sendBeacon payloads (text/plain). */
export async function readJson(req: NextRequest): Promise<unknown> {
  try {
    const text = await req.text();
    return text.length > 4096 ? null : JSON.parse(text);
  } catch {
    return null;
  }
}
