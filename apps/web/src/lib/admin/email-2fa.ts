import "server-only";
import { createHash, createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { getEnv } from "@/env";
import { adminClient } from "../supabase-server";

/** Admin second factor: a 6-digit code emailed to the admin's own address (ADMIN_EMAIL_2FA=true). */
export const COOKIE = "shomer-admin-2fa";
const COOKIE_TTL_S = 8 * 3600;
const CODE_TTL_MS = 10 * 60_000;
const MAX_ATTEMPTS = 5;

export const email2faEnforced = () => process.env.ADMIN_EMAIL_2FA === "true";

const secret = () =>
  process.env.PLAYBACK_JWT_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || "dev-only-secret";
const sign = (userId: string, exp: number) =>
  createHmac("sha256", secret()).update(`admin2fa:${userId}:${exp}`).digest("hex");
const hashCode = (userId: string, code: string) =>
  createHash("sha256").update(`${secret()}:${userId}:${code}`).digest("hex");

const same = (a: string, b: string) => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

export function makeToken(userId: string, now = Date.now()): { value: string; exp: number } {
  const exp = Math.floor(now / 1000) + COOKIE_TTL_S;
  return { value: `${exp}.${sign(userId, exp)}`, exp };
}

export function tokenValid(value: string | undefined, userId: string, now = Date.now()): boolean {
  if (!value) return false;
  const [expS, sig] = value.split(".");
  const exp = Number(expS);
  if (!sig || !Number.isInteger(exp) || exp * 1000 < now) return false;
  return same(sig, sign(userId, exp));
}

/** True when the second factor is not required or this browser holds a valid verified cookie for this user. */
export async function email2faSatisfied(userId: string): Promise<boolean> {
  if (!email2faEnforced()) return true;
  return tokenValid((await cookies()).get(COOKIE)?.value, userId);
}

export async function grantEmail2fa(userId: string) {
  const { value } = makeToken(userId);
  (await cookies()).set(COOKIE, value, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: COOKIE_TTL_S,
  });
}

export const maskEmail = (e: string) => e.replace(/^(.).*(@.*)$/, "$1***$2");

async function sendMail(to: string, code: string): Promise<boolean> {
  const key = getEnv().RESEND_API_KEY;
  if (!key) return false;
  // A placeholder sender (example.com) cannot send; fall back to Resend's sandbox sender until the domain is verified.
  const configured = getEnv().EMAIL_FROM;
  const from =
    configured && !/example\.com/.test(configured) ? configured : "Shomerr <onboarding@resend.dev>";
  const send = (sender: string) =>
    fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify({
        from: sender,
        to: [to],
        subject: `Your Shomerr admin code: ${code}`,
        text: `Your Shomerr admin sign-in code is ${code}. It expires in 10 minutes. If you did not try to sign in, change your password.`,
      }),
    }).catch(() => null);
  const sandbox = "Shomerr <onboarding@resend.dev>";
  const res = await send(from);
  if (res?.ok) return true;
  // The sending domain may not be verified yet: fall back to Resend's sandbox sender (owner's address only) so the admin is never locked out.
  if (from !== sandbox) return Boolean((await send(sandbox))?.ok);
  return false;
}

export type SendResult = "sent" | "unconfigured" | "failed";

/** Creates a fresh code (older ones are invalidated) and emails it. */
export async function sendCode(userId: string, email: string): Promise<SendResult> {
  if (!getEnv().RESEND_API_KEY) return "unconfigured";
  const svc = adminClient();
  if (!svc) return "failed";
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  await svc
    .from("admin_email_codes")
    .update({ used_at: new Date().toISOString() })
    .eq("user_id", userId)
    .is("used_at", null);
  const { error } = await svc.from("admin_email_codes").insert({
    user_id: userId,
    code_hash: hashCode(userId, code),
    expires_at: new Date(Date.now() + CODE_TTL_MS).toISOString(),
  });
  if (error) return "failed";
  return (await sendMail(email, code)) ? "sent" : "failed";
}

export type VerifyResult = "ok" | "wrong" | "expired" | "locked";

export async function checkCode(userId: string, code: string): Promise<VerifyResult> {
  const svc = adminClient();
  if (!svc || !/^\d{6}$/.test(code)) return "wrong";
  const { data } = await svc
    .from("admin_email_codes")
    .select("id,code_hash,expires_at,attempts")
    .eq("user_id", userId)
    .is("used_at", null)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!data || new Date(data.expires_at).getTime() < Date.now()) return "expired";
  if (data.attempts >= MAX_ATTEMPTS) return "locked";
  await svc
    .from("admin_email_codes")
    .update({ attempts: data.attempts + 1 })
    .eq("id", data.id);
  if (!same(data.code_hash, hashCode(userId, code))) return "wrong";
  await svc
    .from("admin_email_codes")
    .update({ used_at: new Date().toISOString() })
    .eq("id", data.id);
  return "ok";
}
