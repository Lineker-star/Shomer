"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { DEFAULT_LOCALE, isLocale } from "@shomer/i18n";
import { clientIp, rateLimit } from "../ratelimit";
import { getSession } from "../session";
import { adminClient, userClient } from "../supabase-server";

const localeOf = (fd: FormData) => {
  const l = String(fd.get("locale") ?? "");
  return isLocale(l) ? l : DEFAULT_LOCALE;
};
const back = (locale: string, q: Record<string, string>): never =>
  redirect(`/${locale}/account/support?${new URLSearchParams(q).toString()}`);

const newTicket = z.object({
  subject: z.string().trim().min(3).max(120),
  body: z.string().trim().min(10).max(5000),
});

/** Opens a support ticket for the signed-in account (RLS: account_id must be the caller). */
export async function createTicketAction(fd: FormData) {
  const locale = localeOf(fd);
  const session = await getSession();
  if (!session)
    return redirect(`/${locale}/sign-in?next=${encodeURIComponent(`/${locale}/account/support`)}`);
  const p = newTicket.safeParse({ subject: fd.get("subject"), body: fd.get("body") });
  if (!p.success) return back(locale, { err: "invalid" });
  const ip = await clientIp();
  if (!(await rateLimit(`ticket:${session.userId}:${ip}`, 5, 60 * 60_000)).ok)
    return back(locale, { err: "rate" });
  const db = await userClient();
  if (!db) return back(locale, { err: "generic" });
  const { data, error } = await db
    .from("support_tickets")
    .insert({ account_id: session.userId, subject: p.data.subject, body: p.data.body })
    .select("id")
    .single();
  if (error || !data) return back(locale, { err: "generic" });
  return back(locale, { t: data.id, ok: "created" });
}

/** Adds the customer's reply; the ticket is reopened so staff see it. */
export async function replyTicketAction(fd: FormData) {
  const locale = localeOf(fd);
  const session = await getSession();
  if (!session) return redirect(`/${locale}/sign-in`);
  const id = z.uuid().safeParse(fd.get("id"));
  const body = z.string().trim().min(1).max(5000).safeParse(fd.get("body"));
  if (!id.success || !body.success) return back(locale, { err: "invalid" });
  if (!(await rateLimit(`ticketreply:${session.userId}`, 20, 60 * 60_000)).ok)
    return back(locale, { t: id.data, err: "rate" });
  const db = await userClient();
  if (!db) return back(locale, { err: "generic" });
  const { error } = await db
    .from("support_replies")
    .insert({ ticket_id: id.data, author_id: session.userId, is_staff: false, body: body.data });
  if (error) return back(locale, { t: id.data, err: "generic" });
  // The insert passed RLS, so the caller owns this open ticket: reopen it.
  await adminClient()
    ?.from("support_tickets")
    .update({ status: "open", updated_at: new Date().toISOString() })
    .eq("id", id.data)
    .eq("account_id", session.userId);
  return back(locale, { t: id.data, ok: "replied" });
}
