"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { DEFAULT_LOCALE, isLocale } from "@shomer/i18n";
import { checkLoginCode, loginTokenHash, sendLoginCode, startSignUp } from "../email-login";
import { clientIp, rateLimit } from "../ratelimit";
import { safeNext } from "../session";
import { userClient } from "../supabase-server";
import { verifyTurnstile } from "../turnstile";
import { registerDevice } from "./devices";

const email = z.string().trim().toLowerCase().pipe(z.email().max(254));
const localeOf = (fd: FormData) => {
  const l = String(fd.get("locale") ?? "");
  return isLocale(l) ? l : DEFAULT_LOCALE;
};
const go = (locale: string, path: string, q?: Record<string, string>): never =>
  redirect(`/${locale}${path}${q ? `?${new URLSearchParams(q)}` : ""}`);

/** Step 1 — email the code. The answer never says whether the address already had an account. */
export async function emailCodeSendAction(fd: FormData) {
  const locale = localeOf(fd);
  const next = String(fd.get("next") ?? "");
  const ip = await clientIp();
  if (!(await rateLimit(`ecode:${ip}`, 10, 60_000)).ok)
    return go(locale, "/sign-in", { error: "rate" });
  if (!(await verifyTurnstile(String(fd.get("cf-turnstile-response") ?? "") || null, ip)))
    return go(locale, "/sign-in", { error: "captcha" });
  const e = email.safeParse(fd.get("email"));
  if (!e.success) return go(locale, "/sign-in", { error: "email" });
  if (!(await rateLimit(`ecodeto:${e.data}`, 6, 60 * 60_000)).ok)
    return go(locale, "/sign-in", { error: "rate", code: e.data });
  const r = await sendLoginCode(e.data, locale);
  if (r === "unconfigured") return go(locale, "/sign-in", { error: "unconfigured" });
  if (r === "failed") return go(locale, "/sign-in", { error: "send" });
  return go(locale, "/sign-in", {
    code: e.data,
    ...(next ? { next } : {}),
    ...(r === "wait" ? { wait: "1" } : {}),
  });
}

/** Step 2 — check the code and sign in (a new address gets an account on the spot). */
export async function emailCodeVerifyAction(fd: FormData) {
  const locale = localeOf(fd);
  const next = safeNext(String(fd.get("next") ?? ""), `/${locale}/profiles`);
  const ip = await clientIp();
  if (!(await rateLimit(`ecodev:${ip}`, 20, 10 * 60_000)).ok)
    return go(locale, "/sign-in", { error: "rate" });
  const e = email.safeParse(fd.get("email"));
  const code = String(fd.get("code") ?? "").replace(/\s/g, "");
  if (!e.success) return go(locale, "/sign-in", { error: "email" });
  const back = { code: e.data, ...(next ? { next } : {}) };
  const res = await checkLoginCode(e.data, code);
  if (res !== "ok")
    return go(locale, "/sign-in", {
      ...back,
      error: res === "wrong" ? "wrongcode" : res === "locked" ? "locked" : "expiredcode",
    });
  const hash = await loginTokenHash(e.data, locale);
  const db = await userClient();
  if (!hash || !db) return go(locale, "/sign-in", { ...back, error: "generic" });
  const { data, error } = await db.auth.verifyOtp({ token_hash: hash, type: "magiclink" });
  if (error || !data.user) return go(locale, "/sign-in", { ...back, error: "generic" });
  const { data: prof } = await db
    .from("profiles")
    .select("status")
    .eq("id", data.user.id)
    .maybeSingle();
  if (prof?.status === "suspended") {
    await db.auth.signOut();
    return go(locale, "/sign-in", { error: "suspended" });
  }
  await registerDevice(data.user.id);
  return redirect(next);
}

/** Sign-up step 1: email + password, then the confirmation code is emailed. The account only becomes usable once the code is entered. */
export async function signUpStartAction(fd: FormData) {
  const locale = localeOf(fd);
  const ip = await clientIp();
  if (!(await rateLimit(`signup:${ip}`, 10, 60_000)).ok)
    return go(locale, "/sign-up", { error: "rate" });
  if (!(await verifyTurnstile(String(fd.get("cf-turnstile-response") ?? "") || null, ip)))
    return go(locale, "/sign-up", { error: "captcha" });
  const e = email.safeParse(fd.get("email"));
  if (!e.success) return go(locale, "/sign-up", { error: "email" });
  const p = z.string().min(10).max(128).safeParse(fd.get("password"));
  if (!p.success) return go(locale, "/sign-up", { error: "weak" });
  if (!(await rateLimit(`ecodeto:${e.data}`, 6, 60 * 60_000)).ok)
    return go(locale, "/sign-up", { error: "rate" });
  if (!(await startSignUp(e.data, p.data, locale)))
    return go(locale, "/sign-up", { error: "generic" });
  const r = await sendLoginCode(e.data, locale);
  if (r === "unconfigured") return go(locale, "/sign-up", { error: "unconfigured" });
  if (r === "failed") return go(locale, "/sign-up", { error: "send" });
  return go(locale, "/sign-in", { code: e.data, ...(r === "wait" ? { wait: "1" } : {}) });
}
