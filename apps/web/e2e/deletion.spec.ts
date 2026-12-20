import { createClient } from "@supabase/supabase-js";
import { expect, test } from "@playwright/test";
import { createAccount, hasAdmin } from "./helpers";

test.skip(!hasAdmin, "needs SUPABASE_SERVICE_ROLE_KEY");

const svc = () =>
  createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
const CRON = { authorization: "Bearer e2e-cron-secret-0123456789abcdef" };

test("accounts past the 30-day grace are deleted, money records stay detached, others are untouched", async ({
  request,
}) => {
  test.setTimeout(120_000);
  const db = svc();
  const due = await createAccount();
  const recent = await createAccount();
  const day = 86_400_000;
  await db
    .from("profiles")
    .update({ deletion_requested_at: new Date(Date.now() - 31 * day).toISOString() })
    .eq("id", due.id);
  await db
    .from("profiles")
    .update({ deletion_requested_at: new Date(Date.now() - 5 * day).toISOString() })
    .eq("id", recent.id);
  const tx = await db
    .from("transactions")
    .insert({
      account_id: due.id,
      provider: "mock",
      idempotency_key: `e2e-del-${due.id}`,
      kind: "subscription",
      status: "succeeded",
      amount_minor: 1000,
      currency: "XAF",
    })
    .select("id")
    .single();
  expect(tx.error).toBeNull();

  const res = await request.post("/api/billing/maintenance", { headers: CRON });
  expect(res.ok()).toBeTruthy();
  const body = await res.json();
  expect(body.deletions.deleted).toBeGreaterThanOrEqual(1);

  expect((await db.auth.admin.getUserById(due.id)).data.user).toBeNull();
  expect((await db.auth.admin.getUserById(recent.id)).data.user).not.toBeNull();
  const kept = await db
    .from("transactions")
    .select("account_id,amount_minor")
    .eq("id", tx.data!.id)
    .single();
  expect(kept.data).toEqual({ account_id: null, amount_minor: 1000 });

  await db.from("transactions").delete().eq("id", tx.data!.id);
  await db.auth.admin.deleteUser(recent.id);
});
