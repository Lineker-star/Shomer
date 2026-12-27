import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { DEFAULT_LOCALE, isLocale } from "@shomer/i18n";
import { authorizeSave } from "@/lib/playback";
import { r2 } from "@/lib/r2";
import { rateLimit } from "@/lib/ratelimit";
import { DEVICE_COOKIE, getActiveProfile, getSession } from "@/lib/session";
import { adminClient } from "@/lib/supabase-server";

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const UUID = /^[0-9a-f-]{36}$/i;

/**
 * "Save to this device": the server applies the same access decision as watching (sign-in, plan/rental, kids and age
 * limits, territory, the title's download permission), then sends the browser to a short-lived signed link that
 * downloads the original file. Nothing is decided in the browser.
 */
export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  const slug = q.get("slug") ?? "";
  const episode = q.get("e");
  const loc = q.get("l") ?? DEFAULT_LOCALE;
  const locale = isLocale(loc) ? loc : DEFAULT_LOCALE;
  if (!SLUG.test(slug) || (episode && !UUID.test(episode)))
    return NextResponse.json({ error: { code: "INVALID" } }, { status: 400 });
  const page = `/${locale}/title/${slug}`;
  const to = (path: string) =>
    NextResponse.redirect(new URL(path, req.nextUrl.origin), {
      status: 302,
      headers: { "Cache-Control": "no-store" },
    });

  const [session, profile] = await Promise.all([getSession(), getActiveProfile()]);
  if (!session) return to(`/${locale}/sign-in?next=${encodeURIComponent(page)}`);
  if (!profile) return to(`/${locale}/profiles`);
  if (!(await rateLimit(`save:${session.userId}`, 20, 60_000)).ok)
    return to(`${page}?dl=RATE_LIMITED`);

  const device = (await cookies()).get(DEVICE_COOKIE)?.value;
  const grant = await authorizeSave({
    accountId: session.userId,
    suspended: session.suspended,
    profile,
    deviceId: device && UUID.test(device) ? device : null,
    slug,
    episodeId: episode,
    country: (
      req.headers.get("cf-ipcountry") ??
      req.headers.get("x-vercel-ip-country") ??
      "ZZ"
    ).toUpperCase(),
  });
  if (!grant.ok || !grant.saveKey)
    return to(`${page}?dl=${grant.ok ? "NO_OFFLINE_FILE" : grant.code}`);

  const store = r2();
  if (!store) return to(`${page}?dl=UNCONFIGURED`);
  // File name: the title (and episode) as shown, never anything the client sent.
  const db = adminClient();
  const { data: t } = await db!
    .from("titles")
    .select("original_title")
    .eq("id", grant.titleId)
    .maybeSingle();
  let name = t?.original_title ?? slug;
  if (grant.episodeId) {
    const { data: ep } = await db!
      .from("episodes")
      .select("number")
      .eq("id", grant.episodeId)
      .maybeSingle();
    name = `${name} - episode ${ep?.number ?? ""}`.trim();
  }
  const ext = /\.([a-z0-9]{2,4})$/i.exec(grant.saveKey)?.[1]?.toLowerCase() ?? "mp4";
  const url = await store.presignGet(grant.saveKey, 600, `${name.slice(0, 120)}.${ext}`);
  return NextResponse.redirect(url, { status: 302, headers: { "Cache-Control": "no-store" } });
}
