import "server-only";
import { notFound } from "next/navigation";
import { getSession, requireSession } from "./session";
import { userClient } from "./supabase-server";

/** Release-2 feature flag (app_config `features.partner_portal`, public). */
export async function partnerPortalEnabled(): Promise<boolean> {
  const db = await userClient();
  if (!db) return false;
  const { data } = await db
    .from("app_config")
    .select("value")
    .eq("key", "features.partner_portal")
    .maybeSingle();
  return data?.value === true;
}

/**
 * Server-side gate for every partner page and action: flag on -> signed in -> active partner row.
 * RLS (`owns_partner`) enforces the same rules in the database.
 */
export async function requirePartner(locale: string) {
  if (!(await partnerPortalEnabled())) notFound();
  const session = await requireSession(locale, `/${locale}/partner`);
  const db = await userClient();
  if (!db) notFound();
  const { data: partner } = await db
    .from("partners")
    .select("id,name,status")
    .eq("account_id", session.userId)
    .maybeSingle();
  if (!partner || partner.status !== "active") notFound();
  return { session, db, partner };
}

export async function isActivePartner(): Promise<boolean> {
  if (!(await partnerPortalEnabled())) return false;
  const session = await getSession();
  const db = await userClient();
  if (!session || !db) return false;
  const { data } = await db
    .from("partners")
    .select("status")
    .eq("account_id", session.userId)
    .maybeSingle();
  return data?.status === "active";
}
