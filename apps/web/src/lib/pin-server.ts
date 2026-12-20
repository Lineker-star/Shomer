import "server-only";
import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { evaluatePinAttempt, type PinCheck } from "@shomer/core";
import { adminClient } from "./supabase-server";

// scrypt (memory-hard, built into Node: no native dependency). Format: scrypt$N$r$p$salt$hash
const N = 16384;
const R = 8;
const P = 1;

export function hashPin(pin: string): string {
  const salt = randomBytes(16);
  const hash = scryptSync(pin, salt, 32, { N, r: R, p: P });
  return `scrypt$${N}$${R}$${P}$${salt.toString("base64")}$${hash.toString("base64")}`;
}

export function pinMatches(pin: string, stored: string): boolean {
  const [scheme, n, r, p, salt, hash] = stored.split("$");
  if (scheme !== "scrypt" || !n || !r || !p || !salt || !hash) return false;
  const expected = Buffer.from(hash, "base64");
  const actual = scryptSync(pin, Buffer.from(salt, "base64"), expected.length, {
    N: Number(n),
    r: Number(r),
    p: Number(p),
  });
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export async function hasPin(accountId: string): Promise<boolean> {
  const db = adminClient();
  if (!db) return false;
  const { data } = await db
    .from("parental_controls")
    .select("account_id")
    .eq("account_id", accountId)
    .maybeSingle();
  return data !== null;
}

export async function setPin(accountId: string, pin: string): Promise<void> {
  const db = adminClient();
  if (!db) throw new Error("service role not configured");
  const { error } = await db.from("parental_controls").upsert({
    account_id: accountId,
    pin_hash: hashPin(pin),
    failed_attempts: 0,
    locked_until: null,
  });
  if (error) throw new Error("could not save PIN");
}

/** Verify a PIN with lockout (5 failures -> 15 minutes). State is stored per account in parental_controls. */
export async function verifyPin(
  accountId: string,
  pin: string,
): Promise<PinCheck | { status: "no_pin" }> {
  const db = adminClient();
  if (!db) throw new Error("service role not configured");
  const { data } = await db
    .from("parental_controls")
    .select("pin_hash,failed_attempts,locked_until")
    .eq("account_id", accountId)
    .maybeSingle();
  if (!data) return { status: "no_pin" };

  const state = {
    failedAttempts: data.failed_attempts,
    lockedUntil: data.locked_until ? new Date(data.locked_until) : null,
  };
  const now = new Date();
  // Always run the hash comparison so timing does not reveal the lock state.
  const matches = pinMatches(pin, data.pin_hash);
  const result = evaluatePinAttempt(state, matches, now);
  if (result.status !== "locked") {
    await db
      .from("parental_controls")
      .update({
        failed_attempts: result.next.failedAttempts,
        locked_until: result.next.lockedUntil?.toISOString() ?? null,
      })
      .eq("account_id", accountId);
  }
  return result;
}
