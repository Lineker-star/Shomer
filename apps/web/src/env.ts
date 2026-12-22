import { z } from "zod";
import { LOCALE_CODES } from "@shomer/i18n";

/** Treat empty strings (as in .env.example) as "not set". */
const empty = (v: unknown) => (typeof v === "string" && v.trim() === "" ? undefined : v);
const str = () => z.preprocess(empty, z.string().min(1).optional());
const url = () => z.preprocess(empty, z.url().optional());

const schema = z.object({
  APP_ENV: z.preprocess(
    empty,
    z.enum(["development", "staging", "production"]).default("development"),
  ),
  NEXT_PUBLIC_APP_URL: z.preprocess(empty, z.url().default("http://localhost:3000")),
  NEXT_PUBLIC_APP_NAME: z.preprocess(empty, z.string().default("Shomerr")),
  NEXT_PUBLIC_DEFAULT_LOCALE: z.preprocess(empty, z.enum(LOCALE_CODES).default("en")),
  NEXT_PUBLIC_ENABLED_LOCALES: z.preprocess(empty, z.string().default(LOCALE_CODES.join(","))),
  ALLOW_DEMO_CONTENT: z.preprocess(empty, z.enum(["true", "false"]).default("false")),

  NEXT_PUBLIC_SUPABASE_URL: url(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: str(),
  SUPABASE_SERVICE_ROLE_KEY: str(),

  R2_ACCOUNT_ID: str(),
  R2_ACCESS_KEY_ID: str(),
  R2_SECRET_ACCESS_KEY: str(),
  R2_BUCKET_MASTERS: str(),
  R2_BUCKET_MEDIA: str(),
  R2_BUCKET_PUBLIC: str(),
  NEXT_PUBLIC_IMAGE_BASE_URL: url(),

  VIDEO_PROVIDER: z.preprocess(empty, z.enum(["mock", "r2hls", "bunny", "mux"]).default("mock")),
  MEDIA_WORKER_URL: url(),
  PLAYBACK_JWT_SECRET: str(),
  KEY_ENCRYPTION_MASTER_KEY: str(),
  INTERNAL_WORKER_HMAC_SECRET: str(),
  CRON_SECRET: str(),
  /** Optional: 8–64 letters/digits/-/_ . Hides the admin console behind /<secret> (see middleware). */
  ADMIN_SECRET_PATH: str(),
  BUNNY_STREAM_LIBRARY_ID: str(),
  BUNNY_STREAM_API_KEY: str(),
  BUNNY_TOKEN_AUTH_KEY: str(),
  MUX_TOKEN_ID: str(),
  MUX_TOKEN_SECRET: str(),
  MUX_WEBHOOK_SECRET: str(),
  MUX_SIGNING_KEY_ID: str(),
  MUX_SIGNING_PRIVATE_KEY: str(),

  PAYMENT_PROVIDERS: z.preprocess(empty, z.string().default("mock")),
  NOTCHPAY_PUBLIC_KEY: str(),
  NOTCHPAY_PRIVATE_KEY: str(),
  NOTCHPAY_WEBHOOK_HASH: str(),
  FLUTTERWAVE_SECRET_KEY: str(),
  FLUTTERWAVE_WEBHOOK_HASH: str(),
  PAYSTACK_SECRET_KEY: str(),
  DRM_TOKEN_SECRET: str(),
  DRM_WIDEVINE_LICENSE_URL: str(),
  DRM_PLAYREADY_LICENSE_URL: str(),
  DRM_FAIRPLAY_LICENSE_URL: str(),
  DRM_FAIRPLAY_CERT_URL: str(),
  CINETPAY_API_KEY: str(),
  CINETPAY_SITE_ID: str(),
  CINETPAY_SECRET_KEY: str(),

  RESEND_API_KEY: str(),
  ADMIN_EMAIL_2FA: str(),
  EMAIL_FROM: str(),

  NEXT_PUBLIC_TURNSTILE_SITE_KEY: str(),
  TURNSTILE_SECRET_KEY: str(),
  UPSTASH_REDIS_REST_URL: url(),
  UPSTASH_REDIS_REST_TOKEN: str(),
});

export type Env = z.infer<typeof schema>;

export class EnvError extends Error {
  constructor(public readonly problems: string[]) {
    super(`Invalid environment configuration:\n- ${problems.join("\n- ")}`);
    this.name = "EnvError";
  }
}

const KNOWN_PAYMENT_PROVIDERS = [
  "mock",
  "notchpay",
  "flutterwave",
  "paystack",
  "cinetpay",
  "paddle",
  "lemonsqueezy",
  "stripe",
];

/**
 * Validate environment variables per enabled feature. Messages list variable NAMES only, never values.
 */
export function parseEnv(source: Record<string, string | undefined>): Env {
  const parsed = schema.safeParse(source);
  if (!parsed.success) {
    throw new EnvError(
      parsed.error.issues.map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`),
    );
  }
  const env = parsed.data;
  const problems: string[] = [];
  const require = (names: (keyof Env)[], why: string) => {
    for (const n of names) if (env[n] === undefined) problems.push(`${n} is required ${why}`);
  };

  const providers = env.PAYMENT_PROVIDERS.split(",")
    .map((p) => p.trim())
    .filter(Boolean);
  for (const p of providers) {
    if (!KNOWN_PAYMENT_PROVIDERS.includes(p))
      problems.push(`PAYMENT_PROVIDERS contains unknown provider "${p}"`);
  }
  if (env.APP_ENV === "production" && providers.includes("mock")) {
    problems.push("PAYMENT_PROVIDERS must not include mock when APP_ENV=production");
  }
  if (env.APP_ENV === "production" && env.VIDEO_PROVIDER === "mock") {
    problems.push("VIDEO_PROVIDER must not be mock when APP_ENV=production");
  }
  if (env.APP_ENV !== "development") {
    require([
      "NEXT_PUBLIC_SUPABASE_URL",
      "NEXT_PUBLIC_SUPABASE_ANON_KEY",
      "SUPABASE_SERVICE_ROLE_KEY",
    ], `when APP_ENV=${env.APP_ENV}`);
  }
  if (env.VIDEO_PROVIDER === "r2hls") {
    require([
      "R2_ACCOUNT_ID",
      "R2_ACCESS_KEY_ID",
      "R2_SECRET_ACCESS_KEY",
      "R2_BUCKET_MASTERS",
      "R2_BUCKET_MEDIA",
      "R2_BUCKET_PUBLIC",
      "MEDIA_WORKER_URL",
      "PLAYBACK_JWT_SECRET",
      "KEY_ENCRYPTION_MASTER_KEY",
      "INTERNAL_WORKER_HMAC_SECRET",
    ], "when VIDEO_PROVIDER=r2hls");
  }
  if (env.VIDEO_PROVIDER === "bunny") {
    require([
      "BUNNY_STREAM_LIBRARY_ID",
      "BUNNY_STREAM_API_KEY",
      "BUNNY_TOKEN_AUTH_KEY",
    ], "when VIDEO_PROVIDER=bunny");
  }
  if (env.VIDEO_PROVIDER === "mux") {
    require([
      "MUX_TOKEN_ID",
      "MUX_TOKEN_SECRET",
      "MUX_WEBHOOK_SECRET",
      "MUX_SIGNING_KEY_ID",
      "MUX_SIGNING_PRIVATE_KEY",
    ], "when VIDEO_PROVIDER=mux");
  }
  if (providers.includes("notchpay")) {
    require([
      "NOTCHPAY_PUBLIC_KEY",
      "NOTCHPAY_PRIVATE_KEY",
      "NOTCHPAY_WEBHOOK_HASH",
    ], "when PAYMENT_PROVIDERS includes notchpay");
  }
  if (providers.includes("flutterwave")) {
    require([
      "FLUTTERWAVE_SECRET_KEY",
      "FLUTTERWAVE_WEBHOOK_HASH",
    ], "when PAYMENT_PROVIDERS includes flutterwave");
  }
  if (providers.includes("cinetpay")) {
    require([
      "CINETPAY_API_KEY",
      "CINETPAY_SITE_ID",
      "CINETPAY_SECRET_KEY",
    ], "when PAYMENT_PROVIDERS includes cinetpay");
  }
  if (providers.includes("paystack")) {
    require(["PAYSTACK_SECRET_KEY"], "when PAYMENT_PROVIDERS includes paystack");
  }
  if (env.APP_ENV === "production") {
    require(["RESEND_API_KEY", "EMAIL_FROM"], "when APP_ENV=production");
  }
  if (problems.length > 0) throw new EnvError(problems);
  return env;
}

let cached: Env | undefined;
export function getEnv(): Env {
  cached ??= parseEnv(process.env as Record<string, string | undefined>);
  return cached;
}
