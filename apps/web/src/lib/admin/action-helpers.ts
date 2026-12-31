import "server-only";
import { redirect } from "next/navigation";
import { DEFAULT_LOCALE, isLocale } from "@shomer/i18n";
import { requireAdmin, type AdminCtx, type Role } from "./ctx";

/** Shared by the admin server actions: roles, form reading and the redirect that carries the result. */
export const WRITERS: Role[] = ["super_admin", "content_admin"];
export const TRANSLATORS: Role[] = ["super_admin", "content_admin", "translator"];
export const RIGHTS: Role[] = ["super_admin", "rights_manager"];
export const KIDS: Role[] = ["super_admin", "kids_reviewer"];
export const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export const localeOf = (fd: FormData) => {
  const l = String(fd.get("locale") ?? "");
  return isLocale(l) ? l : DEFAULT_LOCALE;
};

export function done(locale: string, path: string, q: Record<string, string> = {}): never {
  const qs = new URLSearchParams(q).toString();
  return redirect(`/${locale}/admin${path}${qs ? `?${qs}` : ""}`);
}
export const ok = (locale: string, path: string, what = "ok"): never =>
  done(locale, path, { ok: what });
export const fail = (locale: string, path: string, code: string): never =>
  done(locale, path, { err: code });

export const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
export const optStr = (fd: FormData, k: string) => str(fd, k) || null;
export const optInt = (fd: FormData, k: string) => {
  const v = str(fd, k);
  return v === "" ? null : Number.parseInt(v, 10);
};
export const optDate = (fd: FormData, k: string) => {
  const v = str(fd, k);
  if (!v) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
};

export async function gate(
  fd: FormData,
  roles: Role[],
): Promise<{ locale: string; ctx: AdminCtx }> {
  const locale = localeOf(fd);
  return { locale, ctx: await requireAdmin(locale, roles) };
}

/** An episode that belongs to the given series, or null. */
export async function ownEpisode(ctx: AdminCtx, titleId: string, episodeId: string) {
  const { data } = await ctx.db
    .from("episodes")
    .select("id,status,season_id,series_seasons!inner(series_title_id)")
    .eq("id", episodeId)
    .maybeSingle();
  return data && data.series_seasons.series_title_id === titleId ? data : null;
}
