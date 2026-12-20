"use server";
import { redirect } from "next/navigation";
import { DEFAULT_LOCALE, isLocale } from "@shomer/i18n";
import { getActiveProfile } from "../session";
import { userClient } from "../supabase-server";

/** Removes one item from Continue Watching (RLS limits this to the active profile's own rows). */
export async function removeProgressAction(fd: FormData) {
  const l = String(fd.get("locale") ?? "");
  const locale = isLocale(l) ? l : DEFAULT_LOCALE;
  const id = String(fd.get("id") ?? "");
  const profile = await getActiveProfile();
  const db = await userClient();
  if (profile && db && /^[0-9a-f-]{36}$/i.test(id)) {
    await db.from("watch_progress").delete().eq("id", id).eq("profile_id", profile.id);
  }
  redirect(`/${locale}`);
}
