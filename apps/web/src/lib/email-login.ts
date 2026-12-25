import "server-only";
import { createHash, randomInt } from "node:crypto";
import { getEnv } from "@/env";
import { brandedCodeHtml } from "./email-template";
import { adminClient } from "./supabase-server";

/** Passwordless sign-in: a 6-digit code emailed to the visitor (works for new and existing accounts). */
const CODE_TTL_MS = 10 * 60_000;
const SANDBOX = "Shomerr <onboarding@resend.dev>";

const secret = () =>
  process.env.PLAYBACK_JWT_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || "dev-only-secret";
const hashCode = (email: string, code: string) =>
  createHash("sha256").update(`${secret()}:login:${email}:${code}`).digest("hex");

type Purpose = "login" | "admin";
const COPY: Record<
  string,
  Record<
    Purpose,
    { subject: (c: string) => string; heading: string; intro: string; note: string }
  > & {
    footer: string;
    preheader: (c: string) => string;
  }
> = {
  en: {
    footer:
      "Shomerr — a guardian for your home. You received this because someone entered your email address.",
    preheader: (c) => `Your code is ${c}. It expires in 10 minutes.`,
    login: {
      subject: (c) => `${c} is your Shomerr code`,
      heading: "Your sign-in code",
      intro: "Enter this code on Shomerr to confirm it’s you. It only takes a moment.",
      note: "The code expires in 10 minutes and works once. If you did not ask for it, you can safely ignore this email — nobody can get in without it.",
    },
    admin: {
      subject: (c) => `Your Shomerr admin code: ${c}`,
      heading: "Admin sign-in code",
      intro: "Use this code to finish signing in to the Shomerr admin dashboard.",
      note: "The code expires in 10 minutes. If this was not you, change your password right away.",
    },
  },
  fr: {
    footer:
      "Shomerr — un gardien pour votre foyer. Vous recevez ce message car votre adresse e-mail a été saisie.",
    preheader: (c) => `Votre code est ${c}. Il expire dans 10 minutes.`,
    login: {
      subject: (c) => `${c} est votre code Shomerr`,
      heading: "Votre code de connexion",
      intro:
        "Saisissez ce code sur Shomerr pour confirmer que c’est bien vous. Cela ne prend qu’un instant.",
      note: "Le code expire dans 10 minutes et ne sert qu’une fois. Si vous ne l’avez pas demandé, ignorez simplement cet e-mail — personne ne peut entrer sans lui.",
    },
    admin: {
      subject: (c) => `Votre code admin Shomerr : ${c}`,
      heading: "Code de connexion administrateur",
      intro: "Utilisez ce code pour terminer la connexion au tableau de bord admin de Shomerr.",
      note: "Le code expire dans 10 minutes. Si ce n’était pas vous, changez immédiatement votre mot de passe.",
    },
  },
  ar: {
    footer: "Shomerr — حارس لبيتك. وصلتك هذه الرسالة لأن عنوان بريدك أُدخل في الموقع.",
    preheader: (c) => `رمزك هو ${c}. تنتهي صلاحيته خلال 10 دقائق.`,
    login: {
      subject: (c) => `${c} هو رمز شومر الخاص بك`,
      heading: "رمز تسجيل الدخول",
      intro: "أدخل هذا الرمز في شومر للتأكد من أنك أنت. لن يستغرق الأمر سوى لحظة.",
      note: "تنتهي صلاحية الرمز خلال 10 دقائق ويعمل مرة واحدة. إذا لم تطلبه فتجاهل هذه الرسالة بأمان — لا يمكن لأحد الدخول بدونه.",
    },
    admin: {
      subject: (c) => `رمز مدير شومر: ${c}`,
      heading: "رمز دخول المدير",
      intro: "استخدم هذا الرمز لإكمال تسجيل الدخول إلى لوحة إدارة شومر.",
      note: "تنتهي صلاحية الرمز خلال 10 دقائق. إذا لم تكن أنت فغيّر كلمة مرورك فورًا.",
    },
  },
};

/** Sends a branded code email (HTML + plain text). Falls back to Resend's sandbox sender if the configured sender is refused. */
export async function deliverCode(
  to: string,
  code: string,
  locale: string,
  purpose: Purpose,
): Promise<boolean> {
  const key = getEnv().RESEND_API_KEY;
  if (!key) return false;
  const configured = getEnv().EMAIL_FROM;
  const from = configured && !/example\.com/.test(configured) ? configured : SANDBOX;
  const c = COPY[locale] ?? COPY.en!;
  const p = c[purpose];
  const site = (process.env.NEXT_PUBLIC_APP_URL || "https://shomerr.site").replace(/\/$/, "");
  const html = brandedCodeHtml(
    {
      preheader: c.preheader(code),
      heading: p.heading,
      intro: p.intro,
      code,
      codeNote: p.note,
      footer: c.footer,
      site,
    },
    locale === "ar" ? "rtl" : "ltr",
  );
  const text = `${p.heading}\n\n${p.intro}\n\n    ${code}\n\n${p.note}\n\n${site}`;
  const send = (sender: string) =>
    fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify({ from: sender, to: [to], subject: p.subject(code), html, text }),
    }).catch(() => null);
  const first = await send(from);
  if (first?.ok) return true;
  // Leave a trace in the server log (status and Resend's message only, never the key).
  console.error(
    "code email failed",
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
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const { data, error } = await svc.rpc("create_login_code", {
    p_email: email,
    p_hash: hashCode(email, code),
    p_expires: new Date(Date.now() + CODE_TTL_MS).toISOString(),
  });
  if (error) return "failed";
  if (data === "wait") return "wait";
  return (await deliverCode(email, code, locale, "login")) ? "sent" : "failed";
}

export type LoginCheck = "ok" | "wrong" | "expired" | "locked";

export async function checkLoginCode(email: string, code: string): Promise<LoginCheck> {
  const svc = adminClient();
  if (!svc || !/^\d{6}$/.test(code)) return "wrong";
  const { data, error } = await svc.rpc("check_login_code", {
    p_email: email,
    p_hash: hashCode(email, code),
  });
  if (error) return "wrong";
  return data === "ok" || data === "expired" || data === "locked" ? data : "wrong";
}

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
