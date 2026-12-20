import { createServerClient } from "@supabase/ssr";
import createMiddleware from "next-intl/middleware";
import type { NextRequest } from "next/server";
import { routing } from "./i18n/routing";

const intl = createMiddleware(routing);

/** Locale routing + Supabase session refresh (only when a session cookie exists, so anonymous traffic stays cheap). */
export default async function middleware(req: NextRequest) {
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
