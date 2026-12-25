"use server";
import { redirect } from "next/navigation";
import { DEFAULT_LOCALE, isLocale } from "@shomer/i18n";
import { clientIp, rateLimit } from "../ratelimit";
import { getActiveProfile, getSession } from "../session";
import { publicClient } from "../supabase";
import { userClient } from "../supabase-server";

const UUID = /^[0-9a-f-]{36}$/i;
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const LINK = /https?:\/\/|www\.|\.[a-z]{2,}\/|@\w+\.\w+/i;

async function ctx(fd: FormData) {
  const l = String(fd.get("locale") ?? "");
  const locale = isLocale(l) ? l : DEFAULT_LOCALE;
  const slug = String(fd.get("slug") ?? "");
  const back = `/${locale}/title/${SLUG.test(slug) ? slug : ""}`;
  // Only signed-in viewers may interact; guests are sent to sign in and come straight back.
  if (!(await getSession())) redirect(`/${locale}/sign-in?next=${encodeURIComponent(back)}`);
  const profile = await getActiveProfile();
  if (!profile) redirect(`/${locale}/profiles`);
  const db = await userClient();
  if (!db) redirect(back);
  return { locale, slug, back, profile, db };
}

export async function postCommentAction(fd: FormData) {
  const { slug, back, profile, db } = await ctx(fd);
  if (profile.isKids) redirect(back);
  const body = String(fd.get("body") ?? "").trim();
  if (body.length < 1 || body.length > 1000) redirect(`${back}?c=invalid#discussion`);
  if (LINK.test(body)) redirect(`${back}?c=links#discussion`);
  const session = await getSession();
  if (!(await rateLimit(`comment:${session!.userId}`, 10, 60 * 60_000)).ok)
    redirect(`${back}?c=rate#discussion`);
  void (await clientIp());
  const { data: title } = (await publicClient()
    ?.from("titles")
    .select("id")
    .eq("slug", slug)
    .eq("status", "published")
    .maybeSingle()) ?? { data: null };
  if (title)
    await db.from("title_comments").insert({
      title_id: title.id,
      profile_id: profile.id,
      account_id: session!.userId,
      body,
    });
  redirect(`${back}?c=ok#discussion`);
}

export async function deleteCommentAction(fd: FormData) {
  const { back, db } = await ctx(fd);
  const id = String(fd.get("id") ?? "");
  if (UUID.test(id)) await db.from("title_comments").delete().eq("id", id);
  redirect(`${back}#discussion`);
}

export async function likeCommentAction(fd: FormData) {
  const { back, profile, db } = await ctx(fd);
  const id = String(fd.get("id") ?? "");
  if (UUID.test(id)) {
    if (fd.get("intent") === "unlike")
      await db.from("comment_likes").delete().eq("comment_id", id).eq("profile_id", profile.id);
    else
      await db
        .from("comment_likes")
        .upsert(
          { comment_id: id, profile_id: profile.id },
          { onConflict: "comment_id,profile_id", ignoreDuplicates: true },
        );
  }
  redirect(`${back}#discussion`);
}
