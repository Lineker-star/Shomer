import "server-only";
import { createHash, randomInt, timingSafeEqual } from "node:crypto";
import { getEnv } from "@/env";
import { adminClient } from "./supabase-server";

/** Passwordless sign-in: a 6-digit code emailed to the visitor (works for new and existing accounts). */
const CODE_TTL_MS = 10 * 60_000;
const MAX_ATTEMPTS = 5;
const SANDBOX = "Shomerr <onboarding@resend.dev>";

const secret = () =>
  process.env.PLAYBACK_JWT_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || "dev-only-secret";
const hashCode = (email: string, code: string) =>
  createHash("sha256").update(`${secret()}:login:${email}:${code}`).digest("hex");
const same = (a: string, b: string) => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

const COPY: Record<string, { subject: (c: string) => string; body: (c: string) => string }> = {
  en: {
    subject: (c) => `${c} is your Shomerr code`,
    body: (c) =>
      `Your Shomerr sign-in code is ${c}.\n\nIt expires in 10 minutes. If you did not ask for it, you can ignore this email.`,
  },
  fr: {
    subject: (c) => `${c} est votre code Shomerr`,
    body: (c) =>
      `Votre code de connexion Shomerr est ${c}.\n\nIl expire dans 10 minutes. Si vous ne l’avez pas demandé, ignorez cet e-mail.`,
  },
  ar: {
    subject: (c) => `${c} هو رمز شومر الخاص بك`,
    body: (c) =>
      `رمز تسجيل الدخول إلى Shomerr هو ${c}.\n\nتنتهي صلاحيته خلال 10 دقائق. إذا لم تطلبه فتجاهل هذه الرسالة.`,
  },
};

async function sendMail(to: string, code: string, locale: string): Promise<boolean> {
  const key = getEnv().RESEND_API_KEY;
  if (!key) return false;
  const configured = getEnv().EMAIL_FROM;
  const from = configured && !/example\.com/.test(configured) ? configured : SANDBOX;
  const c = COPY[locale] ?? COPY.en!;
  const send = (sender: string) =>
    fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify({
        from: sender,
        to: [to],
        subject: c.subject(code),
        text: c.body(code),
      }),
    }).catch(() => null);
  const first = await send(from);
  if (first?.ok) return true;
  // Leave a trace in the server log (status and Resend's message only, never the key) so a bad key or unverified domain is easy to spot.
  console.error(
    "login email failed",
    first?.status ?? "network",
    await first?.text().catch(() => ""),
  );
  return from !== SANDBOX ? Boolean((await send(SANDBOX))?.ok) : false;
}

export type LoginSend = "sent" | "unconfigured" | "failed" | "wait";

/** Creates a fresh code (older ones stop working) and emails it. At most one every 30 seconds per address. */
export async function sendLoginCode(email: string, locale: string): Promise<LoginSend> {
  if (!getEnv().RESEND_API_KEY) return "unconfigured";
  const svc = adminClient();
  if (!svc) return "failed";
  const { data: last } = await svc
    .from("login_email_codes")
    .select("created_at")
    .eq("email", email)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (last && Date.now() - new Date(last.created_at).getTime() < 30_000) return "wait";
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  await svc
    .from("login_email_codes")
    .update({ used_at: new Date().toISOString() })
    .eq("email", email)
    .is("used_at", null);
  const { error } = await svc.from("login_email_codes").insert({
    email,
    code_hash: hashCode(email, code),
    expires_at: new Date(Date.now() + CODE_TTL_MS).toISOString(),
  });
  if (error) return "failed";
  return (await sendMail(email, code, locale)) ? "sent" : "failed";
}

export type LoginCheck = "ok" | "wrong" | "expired" | "locked";

export async function checkLoginCode(email: string, code: string): Promise<LoginCheck> {
  const svc = adminClient();
  if (!svc || !/^\d{6}$/.test(code)) return "wrong";
  const { data } = await svc
    .from("login_email_codes")
    .select("id,code_hash,expires_at,attempts")
    .eq("email", email)
    .is("used_at", null)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!data || new Date(data.expires_at).getTime() < Date.now()) return "expired";
  if (data.attempts >= MAX_ATTEMPTS) return "locked";
  await svc
    .from("login_email_codes")
    .update({ attempts: data.attempts + 1 })
    .eq("id", data.id);
  if (!same(data.code_hash, hashCode(email, code))) return "wrong";
  await svc
    .from("login_email_codes")
    .update({ used_at: new Date().toISOString() })
    .eq("id", data.id);
  return "ok";
}

/** A one-time token hash that logs this address in (creating the account first when it is new). */
/** Creates a pending (unconfirmed) account with the chosen password, or refreshes the password of a still-unconfirmed one. A confirmed account is never touched. */
export async function startSignUp(
  email: string,
  password: string,
  locale: string,
): Promise<boolean> {
  const svc = adminClient();
  if (!svc) return false;
  const { data: state } = await svc.rpc("auth_user_state", { p_email: email });
  const existing = state?.[0];
  if (!existing) {
    const created = await svc.auth.admin.createUser({
      email,
      password,
      email_confirm: false,
      user_metadata: { locale },
    });
    return !created.error || /registered|exists/i.test(created.error.message);
  }
  if (!existing.confirmed) {
    const upd = await svc.auth.admin.updateUserById(existing.id, { password });
    return !upd.error;
  }
  return true;
}

/** A one-time token hash that logs this address in; the emailed code has just proved the address, so it is confirmed here. */
export async function loginTokenHash(email: string, locale: string): Promise<string | null> {
  const svc = adminClient();
  if (!svc) return null;
  const { data: state } = await svc.rpc("auth_user_state", { p_email: email });
  const existing = state?.[0];
  if (!existing) {
    const created = await svc.auth.admin.createUser({
      email,
      email_confirm: true,
      user_metadata: { locale },
    });
    if (created.error && !/registered|exists/i.test(created.error.message)) return null;
  } else if (!existing.confirmed) {
    const upd = await svc.auth.admin.updateUserById(existing.id, { email_confirm: true });
    if (upd.error) return null;
  }
  const res = await svc.auth.admin.generateLink({ type: "magiclink", email });
  return res.data?.properties?.hashed_token ?? null;
}
