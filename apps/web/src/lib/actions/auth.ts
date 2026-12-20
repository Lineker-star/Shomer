"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { DEFAULT_LOCALE, isLocale } from "@shomer/i18n";
import { clientIp, rateLimit } from "../ratelimit";
import { PROFILE_COOKIE, safeNext } from "../session";
import { siteUrl } from "../seo";
import { userClient } from "../supabase-server";
import { verifyTurnstile } from "../turnstile";
import { authProviders } from "../auth-providers";
import { registerDevice } from "./devices";

const email = z.string().trim().toLowerCase().pipe(z.email().max(254));
const password = z.string().min(10).max(128);

const localeOf = (fd: FormData) => {
  const l = String(fd.get("locale") ?? "");
  return isLocale(l) ? l : DEFAULT_LOCALE;
};
const go = (locale: string, path: string, q?: Record<string, string>): never =>
  redirect(`/${locale}${path}${q ? `?${new URLSearchParams(q)}` : ""}`);

/** Rate limit (10/min/IP, SPEC 14) + Turnstile. Returns an error code or null. */
async function gate(fd: FormData, scope: string): Promise<"rate" | "captcha" | null> {
  const ip = await clientIp();
  if (!(await rateLimit(`${scope}:${ip}`, 10, 60_000)).ok) return "rate";
  const ok = await verifyTurnstile(String(fd.get("cf-turnstile-response") ?? "") || null, ip);
  return ok ? null : "captcha";
}

const callback = (locale: string, next: string) =>
  `${siteUrl()}/auth/callback?next=${encodeURIComponent(next)}`;

export async function signInAction(fd: FormData) {
  const locale = localeOf(fd);
  const next = safeNext(String(fd.get("next") ?? ""), `/${locale}/profiles`);
  const blocked = await gate(fd, "signin");
  if (blocked) return go(locale, "/sign-in", { error: blocked });
  const e = email.safeParse(fd.get("email"));
  const p = String(fd.get("password") ?? "");
  if (!e.success || p.length === 0 || p.length > 128)
    return go(locale, "/sign-in", { error: "invalid" });

  const db = await userClient();
  if (!db) return go(locale, "/sign-in", { error: "unconfigured" });
  const { data, error } = await db.auth.signInWithPassword({ email: e.data, password: p });
  if (error || !data.user) return go(locale, "/sign-in", { error: "invalid" });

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

export async function signUpAction(fd: FormData) {
  const locale = localeOf(fd);
  const blocked = await gate(fd, "signup");
  if (blocked) return go(locale, "/sign-up", { error: blocked });
  const e = email.safeParse(fd.get("email"));
  if (!e.success) return go(locale, "/sign-up", { error: "email" });
  const p = password.safeParse(fd.get("password"));
  if (!p.success) return go(locale, "/sign-up", { error: "weak" });

  const db = await userClient();
  if (!db) return go(locale, "/sign-up", { error: "unconfigured" });
  const { data, error } = await db.auth.signUp({
    email: e.data,
    password: p.data,
    options: { emailRedirectTo: callback(locale, `/${locale}/profiles`), data: { locale } },
  });
  if (error) {
    // "Already registered" is not revealed: the same confirmation screen is shown.
    if (error.status === 429) return go(locale, "/sign-up", { error: "rate" });
    if (!/registered|exists/i.test(error.message))
      return go(locale, "/sign-up", { error: "generic" });
  }
  if (data?.session && data.user) {
    await registerDevice(data.user.id);
    return go(locale, "/profiles");
  }
  return go(locale, "/sign-up", { sent: "1" });
}

export async function magicLinkAction(fd: FormData) {
  const locale = localeOf(fd);
  const blocked = await gate(fd, "magic");
  if (blocked) return go(locale, "/sign-in", { error: blocked });
  const e = email.safeParse(fd.get("email"));
  if (!e.success) return go(locale, "/sign-in", { error: "email" });
  const db = await userClient();
  if (!db) return go(locale, "/sign-in", { error: "unconfigured" });
  await db.auth.signInWithOtp({
    email: e.data,
    options: { shouldCreateUser: false, emailRedirectTo: callback(locale, `/${locale}/profiles`) },
  });
  return go(locale, "/sign-in", { magic: "1" });
}

/** "Continue with Google": only when the owner enabled it. The code comes back to /auth/callback (PKCE). */
export async function googleSignInAction(fd: FormData) {
  const locale = localeOf(fd);
  const next = safeNext(String(fd.get("next") ?? ""), `/${locale}/profiles`);
  if (!(await authProviders()).google) return go(locale, "/sign-in", { error: "generic" });
  const blocked = await gate(fd, "google");
  if (blocked) return go(locale, "/sign-in", { error: blocked });
  const db = await userClient();
  if (!db) return go(locale, "/sign-in", { error: "unconfigured" });
  const { data, error } = await db.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: callback(locale, next), skipBrowserRedirect: true },
  });
  if (error || !data.url) return go(locale, "/sign-in", { error: "generic" });
  return redirect(data.url);
}

const phone = z
  .string()
  .trim()
  .transform((v) => v.replace(/[\s-]/g, ""))
  .pipe(z.string().regex(/^\+[1-9]\d{7,14}$/));

/** Sends a sign-in code by SMS. Limited per IP and per number so it cannot be used to pump SMS costs. */
export async function phoneSendAction(fd: FormData) {
  const locale = localeOf(fd);
  if (!(await authProviders()).phone) return go(locale, "/sign-in", { error: "generic" });
  const blocked = await gate(fd, "sms");
  if (blocked) return go(locale, "/sign-in", { error: blocked });
  const p = phone.safeParse(fd.get("phone"));
  if (!p.success) return go(locale, "/sign-in", { error: "phone" });
  if (!(await rateLimit(`smsto:${p.data}`, 3, 60 * 60_000)).ok)
    return go(locale, "/sign-in", { error: "rate" });
  const db = await userClient();
  if (!db) return go(locale, "/sign-in", { error: "unconfigured" });
  const { error } = await db.auth.signInWithOtp({ phone: p.data });
  if (error) return go(locale, "/sign-in", { error: error.status === 429 ? "rate" : "generic" });
  return go(locale, "/sign-in", { sms: p.data });
}

export async function phoneVerifyAction(fd: FormData) {
  const locale = localeOf(fd);
  const next = safeNext(String(fd.get("next") ?? ""), `/${locale}/profiles`);
  if (!(await authProviders()).phone) return go(locale, "/sign-in", { error: "generic" });
  const ip = await clientIp();
  if (!(await rateLimit(`smsv:${ip}`, 10, 10 * 60_000)).ok)
    return go(locale, "/sign-in", { error: "rate" });
  const p = phone.safeParse(fd.get("phone"));
  const token = String(fd.get("token") ?? "").trim();
  if (!p.success || !/^\d{4,8}$/.test(token)) return go(locale, "/sign-in", { error: "invalid" });
  const db = await userClient();
  if (!db) return go(locale, "/sign-in", { error: "unconfigured" });
  const { data, error } = await db.auth.verifyOtp({ phone: p.data, token, type: "sms" });
  if (error || !data.user) return go(locale, "/sign-in", { error: "invalid", sms: p.data });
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

export async function forgotPasswordAction(fd: FormData) {
  const locale = localeOf(fd);
  const blocked = await gate(fd, "forgot");
  if (blocked) return go(locale, "/forgot-password", { error: blocked });
  const e = email.safeParse(fd.get("email"));
  if (!e.success) return go(locale, "/forgot-password", { error: "email" });
  const db = await userClient();
  if (!db) return go(locale, "/forgot-password", { error: "unconfigured" });
  await db.auth.resetPasswordForEmail(e.data, {
    redirectTo: callback(locale, `/${locale}/reset-password`),
  });
  return go(locale, "/forgot-password", { sent: "1" });
}

export async function resetPasswordAction(fd: FormData) {
  const locale = localeOf(fd);
  const p = password.safeParse(fd.get("password"));
  if (!p.success) return go(locale, "/reset-password", { error: "weak" });
  const db = await userClient();
  if (!db) return go(locale, "/reset-password", { error: "unconfigured" });
  const { error } = await db.auth.updateUser({ password: p.data });
  if (error) return go(locale, "/reset-password", { error: "link" });
  return go(locale, "/account", { password: "1" });
}

export async function signOutAction(fd: FormData) {
  const locale = localeOf(fd);
  const db = await userClient();
  await db?.auth.signOut();
  (await cookies()).delete(PROFILE_COOKIE);
  return go(locale, "");
}
