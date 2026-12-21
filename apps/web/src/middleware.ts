import { createServerClient } from "@supabase/ssr";
import createMiddleware from "next-intl/middleware";
import { NextResponse, type NextRequest } from "next/server";
import { routing } from "./i18n/routing";

const intl = createMiddleware(routing);

const GATE_COOKIE = "shomer-admin-gate";
const sha256 = async (v: string) =>
  [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(v)))]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");

/**
 * Optional secret admin entrance (ADMIN_SECRET_PATH). Visiting /<secret> sets a short-lived cookie and opens the admin;
 * without the cookie /<locale>/admin answers 404, so the console is not discoverable. This only hides the door:
 * every admin page and action still needs a signed-in staff role (and MFA in production).
 */
async function adminGate(req: NextRequest): Promise<NextResponse | null> {
  const secret = process.env.ADMIN_SECRET_PATH?.trim();
  if (!secret || !/^[A-Za-z0-9_-]{8,64}$/.test(secret)) return null;
  const parts = req.nextUrl.pathname.split("/").filter(Boolean);
  const locales = routing.locales as readonly string[];
  const loc = locales.includes(parts[0] ?? "") ? parts[0]! : null;
  const rest = loc ? parts.slice(1) : parts;
  const token = await sha256(`gate:${secret}`);
  if (rest.length === 1 && rest[0] === secret) {
    const res = NextResponse.redirect(new URL(`/${loc ?? routing.defaultLocale}/admin`, req.url));
    res.cookies.set(GATE_COOKIE, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 8 * 3600,
    });
    return res;
  }
  if (rest[0] === "admin" && req.cookies.get(GATE_COOKIE)?.value !== token)
    return new NextResponse("Not found", { status: 404 });
  return null;
}

/** Locale routing + Supabase session refresh (only when a session cookie exists, so anonymous traffic stays cheap). */
export default async function middleware(req: NextRequest) {
  const gated = await adminGate(req);
  if (gated) return gated;
  const res = intl(req);
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const hasSession = req.cookies.getAll().some((c) => c.name.startsWith("sb-"));
  if (url && anon && hasSession) {
    const supabase = createServerClient(url, anon, {
      cookies: {
        getAll: () => req.cookies.getAll(),
        setAll: (list) => {
          for (const { name, value, options } of list) {
            req.cookies.set(name, value);
            res.cookies.set(name, value, options);
          }
        },
      },
    });
    await supabase.auth.getUser();
  }
  return res;
}

export const config = {
  matcher: ["/((?!api|auth|_next|_vercel|.*\\..*).*)"],
};
