"use server";
import { redirect } from "next/navigation";
import { DEFAULT_LOCALE, isLocale } from "@shomer/i18n";
import { getActiveProfile, getSession } from "../session";
import { publicClient } from "../supabase";
import { userClient } from "../supabase-server";

export async function toggleListAction(fd: FormData) {
  const l = String(fd.get("locale") ?? "");
  const locale = isLocale(l) ? l : DEFAULT_LOCALE;
  const slug = String(fd.get("slug") ?? "");
  const back = `/${locale}/title/${/^[a-z0-9-]{1,120}$/.test(slug) ? slug : ""}`;
  if (!(await getSession())) redirect(`/${locale}/sign-in?next=${encodeURIComponent(back)}`);
  const profile = await getActiveProfile();
  if (!profile) redirect(`/${locale}/profiles`);

  const pub = publicClient();
  const db = await userClient();
  const { data: title } = (await pub
    ?.from("titles")
    .select("id")
    .eq("slug", slug)
    .maybeSingle()) ?? { data: null };
  if (title && db) {
    if (fd.get("intent") === "remove") {
      await db.from("list_items").delete().eq("profile_id", profile.id).eq("title_id", title.id);
    } else {
      await db
        .from("list_items")
        .upsert(
          { profile_id: profile.id, title_id: title.id },
          { onConflict: "profile_id,title_id", ignoreDuplicates: true },
        );
    }
  }
  redirect(back);
}

export async function rateTitleAction(fd: FormData) {
  const l = String(fd.get("locale") ?? "");
  const locale = isLocale(l) ? l : DEFAULT_LOCALE;
  const slug = String(fd.get("slug") ?? "");
  const back = `/${locale}/title/${/^[a-z0-9-]{1,120}$/.test(slug) ? slug : ""}`;
  if (!(await getSession())) redirect(`/${locale}/sign-in?next=${encodeURIComponent(back)}`);
  const profile = await getActiveProfile();
  if (!profile) redirect(`/${locale}/profiles`);
  const rating = Number(fd.get("rating"));
  const pub = publicClient();
  const db = await userClient();
  const { data: title } = (await pub
    ?.from("titles")
    .select("id")
    .eq("slug", slug)
    .maybeSingle()) ?? { data: null };
  if (title && db) {
    if (rating === 0) {
      await db.from("title_ratings").delete().eq("profile_id", profile.id).eq("title_id", title.id);
    } else if (rating === -1 || rating === 1 || rating === 2) {
      await db
        .from("title_ratings")
        .upsert(
          { profile_id: profile.id, title_id: title.id, rating },
          { onConflict: "profile_id,title_id" },
        );
    }
  }
  redirect(back);
}
