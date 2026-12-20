import { createClient } from "@supabase/supabase-js";
import { expect, test, type Page } from "@playwright/test";
import { createAccount, deleteAccount, hasAdmin, signIn, type TestAccount } from "./helpers";

test.skip(!hasAdmin, "needs SUPABASE_SERVICE_ROLE_KEY");

const svc = () =>
  createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

test.describe("live chat", () => {
  test.describe.configure({ mode: "serial" });
  let acc: TestAccount;
  const slug = `e2e-chat-${Math.random().toString(36).slice(2, 8)}`;
  let eventId = "";

  test.beforeAll(async () => {
    acc = await createAccount();
    const db = svc();
    await db.from("viewer_profiles").insert({ account_id: acc.id, name: "Chatter" });
    await db
      .from("app_config")
      .upsert({ key: "features.live_events", value: true, is_public: true });
    const e = await db
      .from("live_events")
      .insert({
        slug,
        title: `E2E ${slug}`,
        starts_at: new Date(Date.now() - 600_000).toISOString(),
        requirement: "free",
        is_demo: true,
        chat_enabled: true,
      })
      .select("id")
      .single();
    eventId = e.data!.id;
    await db
      .from("live_event_streams")
      .insert({ event_id: eventId, provider: "mock", playback_url: "mock" });
    const up = await db
      .from("live_events")
      .update({ rights_confirmed: true, status: "live" })
      .eq("id", eventId);
    if (up.error) throw new Error(up.error.message);
  });
  test.afterAll(async () => {
    const db = svc();
    await db
      .from("app_config")
      .upsert({ key: "features.live_events", value: false, is_public: true });
    if (eventId) await db.from("live_events").delete().eq("id", eventId);
    if (acc) await deleteAccount(acc);
  });

  async function pickProfile(page: Page) {
    await expect(async () => {
      await page.goto("/en/profiles");
      await page.getByRole("button", { name: /Chatter/ }).click();
      await expect(page).not.toHaveURL(/profiles$/, { timeout: 8000 });
    }).toPass({ timeout: 60_000 });
  }

  test("anonymous users cannot read chat", async ({ request }) => {
    const r = await request.get(`/api/live/chat?slug=${slug}`);
    expect(r.status()).toBe(401);
  });

  test("viewers chat while watching; links are refused; banned users cannot post", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await signIn(page, acc);
    await pickProfile(page);
    await page.goto(`/en/live/${slug}`);
    const chat = page.getByRole("region", { name: "Live chat" });
    await expect(
      page.getByRole("region", { name: "Live player" }).getByText("LIVE", { exact: true }),
    ).toBeVisible({
      timeout: 60_000,
    });
    const box = chat.getByRole("textbox", { name: "Write a message" });
    await expect(async () => {
      await box.fill("Hello everyone");
      await chat.getByRole("button", { name: "Send" }).click();
      await expect(chat.getByText("Hello everyone")).toBeVisible({ timeout: 6000 });
    }).toPass({ timeout: 60_000 });

    await box.fill("visit www.spam.com now");
    await chat.getByRole("button", { name: "Send" }).click();
    await expect(chat.getByText("Links are not allowed in chat.")).toBeVisible();

    await svc().from("live_chat_bans").insert({ event_id: eventId, account_id: acc.id });
    await box.fill("still here");
    await chat.getByRole("button", { name: "Send" }).click();
    await expect(chat.getByText("You can no longer post in this chat.")).toBeVisible();
    const rows = await svc().from("live_chat_messages").select("body").eq("event_id", eventId);
    expect(rows.data!.map((r) => r.body)).toEqual(["Hello everyone"]);
  });
});
