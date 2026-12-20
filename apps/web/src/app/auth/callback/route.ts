import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { DEFAULT_LOCALE, isLocale } from "@shomer/i18n";
import { registerDevice } from "@/lib/actions/devices";
import { safeNext } from "@/lib/session";
import { userClient } from "@/lib/supabase-server";

/** Email-link landing (sign-up confirmation, magic link, password recovery). Exchanges the code for a session. */
export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const next = safeNext(url.searchParams.get("next"), `/${DEFAULT_LOCALE}/profiles`);
  const first = next.split("/")[1] ?? "";
  const locale = isLocale(first) ? first : DEFAULT_LOCALE;
  const fail = NextResponse.redirect(new URL(`/${locale}/sign-in?error=link`, url.origin));

  const db = await userClient();
  if (!db) return fail;
  const code = url.searchParams.get("code");
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type") as EmailOtpType | null;

  let userId: string | undefined;
  if (code) {
    const { data, error } = await db.auth.exchangeCodeForSession(code);
    if (error) return fail;
    userId = data.user?.id;
  } else if (tokenHash && type) {
    const { data, error } = await db.auth.verifyOtp({ type, token_hash: tokenHash });
    if (error) return fail;
    userId = data.user?.id;
  } else {
    return fail;
  }
  if (userId) await registerDevice(userId);
  return NextResponse.redirect(new URL(next, url.origin));
}
