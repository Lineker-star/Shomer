"use server";
import { redirect } from "next/navigation";
import { DEFAULT_LOCALE, isLocale } from "@shomer/i18n";
import { clientIp, rateLimit } from "../ratelimit";
import { getSession } from "../session";
import { checkCode, grantEmail2fa, sendCode } from "./email-2fa";

const loc = (fd: FormData) => {
  const l = String(fd.get("locale") ?? "");
  return isLocale(l) ? l : DEFAULT_LOCALE;
};
const back = (locale: string, q: Record<string, string>): never =>
  redirect(`/${locale}/admin/verify?${new URLSearchParams(q).toString()}`);

export async function sendAdminCodeAction(fd: FormData) {
  const locale = loc(fd);
  const session = await getSession();
  if (!session)
    return redirect(`/${locale}/sign-in?next=${encodeURIComponent(`/${locale}/admin`)}`);
  const ip = await clientIp();
  if (!(await rateLimit(`admin2fa-send:${session.userId}:${ip}`, 5, 15 * 60_000)).ok)
    return back(locale, { err: "rate" });
  const r = await sendCode(session.userId, session.email);
  return back(locale, r === "sent" ? { ok: "sent" } : { err: r });
}

export async function verifyAdminCodeAction(fd: FormData) {
  const locale = loc(fd);
  const session = await getSession();
  if (!session)
    return redirect(`/${locale}/sign-in?next=${encodeURIComponent(`/${locale}/admin`)}`);
  const ip = await clientIp();
  if (!(await rateLimit(`admin2fa-verify:${session.userId}:${ip}`, 15, 15 * 60_000)).ok)
    return back(locale, { err: "rate" });
  const r = await checkCode(session.userId, String(fd.get("code") ?? "").trim());
  if (r !== "ok") return back(locale, { err: r });
  await grantEmail2fa(session.userId);
  return redirect(`/${locale}/admin`);
}
