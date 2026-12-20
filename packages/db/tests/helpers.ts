import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const envFile = resolve(import.meta.dirname, "../../../apps/web/.env.local");
if (existsSync(envFile)) process.loadEnvFile(envFile);

function need(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`${name} is required to run database tests (see .env.example)`);
  return v;
}

const url = need("NEXT_PUBLIC_SUPABASE_URL");
const anonKey = need("NEXT_PUBLIC_SUPABASE_ANON_KEY");
const serviceKey = need("SUPABASE_SERVICE_ROLE_KEY");

// Safety: never run destructive test setup against anything but the dev project.
const expectedRef = process.env.SHOMER_DEV_PROJECT_REF;
if (expectedRef && !url.includes(expectedRef)) {
  throw new Error(
    "NEXT_PUBLIC_SUPABASE_URL does not match SHOMER_DEV_PROJECT_REF. Refusing to run.",
  );
}

const opts = { auth: { persistSession: false, autoRefreshToken: false } } as const;

export const admin: SupabaseClient = createClient(url, serviceKey, opts);
export const anon = (): SupabaseClient => createClient(url, anonKey, opts);

export const rand = (n = 6) => randomBytes(n).toString("hex");

export type AppRole =
  | "super_admin"
  | "content_admin"
  | "rights_manager"
  | "kids_reviewer"
  | "translator"
  | "support_agent"
  | "finance"
  | "analyst"
  | "partner";

export interface TestUser {
  id: string;
  email: string;
  client: SupabaseClient;
}

const createdUsers: string[] = [];
const createdTitles: string[] = [];

export async function createUser(roles: AppRole[] = []): Promise<TestUser> {
  const email = `t-${rand()}@example.com`;
  const password = `Pw-${rand(8)}-Aa1!`;
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  if (error || !data.user) throw new Error(`createUser failed: ${error?.message}`);
  createdUsers.push(data.user.id);
  for (const role of roles) {
    const { error: e } = await admin.from("user_roles").insert({ user_id: data.user.id, role });
    if (e) throw new Error(`grant ${role} failed: ${e.message}`);
  }
  const client = anon();
  const { error: signInError } = await client.auth.signInWithPassword({ email, password });
  if (signInError) throw new Error(`sign-in failed: ${signInError.message}`);
  return { id: data.user.id, email, client };
}

export interface TitleOpts {
  type?: string;
  status?: string;
  isKidsSafe?: boolean;
  kidsReview?: string;
}

export async function createTitle(opts: TitleOpts = {}): Promise<string> {
  const slug = `test-${rand()}`;
  const { data, error } = await admin
    .from("titles")
    .insert({
      slug,
      original_title: `Test ${slug}`,
      type: opts.type ?? "film",
      is_kids_safe: opts.isKidsSafe ?? false,
      kids_review_status: opts.kidsReview ?? "none",
      status: opts.status ?? "draft",
      is_demo: true,
    })
    .select("id")
    .single();
  if (error || !data) throw new Error(`createTitle failed: ${error?.message}`);
  createdTitles.push(data.id);
  return data.id as string;
}

export async function addRights(
  titleId: string,
  o: {
    status?: string;
    reviewedBy?: string | null;
    allowKids?: boolean;
    endsAt?: string | null;
    startsAt?: string;
  } = {},
) {
  const { data, error } = await admin
    .from("rights_records")
    .insert({
      title_id: titleId,
      holder: "Test Rights Holder",
      evidence_path: "tests/evidence.pdf",
      allow_stream: true,
      allow_kids: o.allowKids ?? false,
      status: o.status ?? "approved",
      reviewed_by: o.reviewedBy ?? null,
      starts_at: o.startsAt ?? new Date(Date.now() - 86_400_000).toISOString(),
      ends_at: o.endsAt ?? null,
    })
    .select("id")
    .single();
  if (error || !data) throw new Error(`addRights failed: ${error?.message}`);
  return data.id as string;
}

export async function addReadyVideo(parent: { titleId?: string; episodeId?: string }) {
  const { error } = await admin.from("video_assets").insert({
    title_id: parent.titleId ?? null,
    episode_id: parent.episodeId ?? null,
    kind: "main",
    provider: "mock",
    status: "ready",
  });
  if (error) throw new Error(`addReadyVideo failed: ${error.message}`);
}

export async function cleanup() {
  if (createdTitles.length) await admin.from("titles").delete().in("id", createdTitles.splice(0));
  for (const id of createdUsers.splice(0)) await admin.auth.admin.deleteUser(id);
}
