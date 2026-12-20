"use server";
import { redirect } from "next/navigation";
import { DEFAULT_LOCALE, isLocale } from "@shomer/i18n";
import { clientIp, rateLimit } from "../ratelimit";
import { getSession } from "../session";
import { adminClient } from "../supabase-server";

const loc = (fd: FormData) => {
  const l = String(fd.get("locale") ?? "");
  return isLocale(l) ? l : DEFAULT_LOCALE;
};
const back = (locale: string, q: Record<string, string>): never =>
  redirect(`/${locale}/account/group?${new URLSearchParams(q)}`);

const ERRORS: Record<string, string> = {
  NO_GROUP_PLAN: "noGroupPlan",
  SEAT_LIMIT: "seatLimit",
  SEAT_INVALID: "seatInvalid",
  SEAT_TAKEN: "seatTaken",
  SEAT_OWN: "seatOwn",
  SEAT_ALREADY_MEMBER: "seatAlreadyMember",
};

async function ctx(fd: FormData) {
  const locale = loc(fd);
  const session = await getSession();
  if (!session)
    redirect(`/${locale}/sign-in?next=${encodeURIComponent(`/${locale}/account/group`)}`);
  const db = adminClient();
  if (!db) return back(locale, { err: "generic" });
  return { locale, session, db };
}

/** Group owner creates an invite code for one seat (the database enforces the plan's seat count). */
export async function createSeatAction(fd: FormData) {
  const { locale, session, db } = await ctx(fd);
  const { error } = await db.rpc("create_group_seat", { p_owner: session.userId });
  if (error) return back(locale, { err: ERRORS[error.message] ?? "generic" });
  return back(locale, { ok: "seat" });
}

export async function revokeSeatAction(fd: FormData) {
  const { locale, session, db } = await ctx(fd);
  const id = String(fd.get("seatId") ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(id)) return back(locale, { err: "generic" });
  await db.rpc("revoke_group_seat", { p_owner: session.userId, p_seat: id });
  return back(locale, { ok: "revoked" });
}

/** A member joins with the invite code the owner shared. Rate limited: codes are guessable only by brute force. */
export async function joinGroupAction(fd: FormData) {
  const { locale, session, db } = await ctx(fd);
  const ip = await clientIp();
  if (
    !(await rateLimit(`gj:${session.userId}`, 5, 10 * 60_000)).ok ||
    !(await rateLimit(`gjip:${ip}`, 20, 10 * 60_000)).ok
  )
    return back(locale, { err: "rate" });
  const code = String(fd.get("code") ?? "")
    .trim()
    .toUpperCase();
  if (!/^GRP-[0-9A-F]{16}$/.test(code)) return back(locale, { err: "seatInvalid" });
  const { error } = await db.rpc("claim_group_seat", { p_account: session.userId, p_code: code });
  if (error) return back(locale, { err: ERRORS[error.message] ?? "generic" });
  return back(locale, { ok: "joined" });
}
