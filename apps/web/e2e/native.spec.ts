import { createClient } from "@supabase/supabase-js";
import { expect, test } from "@playwright/test";
import { createAccount, deleteAccount, hasAdmin, type TestAccount } from "./helpers";

test.skip(!hasAdmin, "needs SUPABASE_SERVICE_ROLE_KEY");

const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const svc = () =>
  createClient(URL_, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

/** The Expo app calls the same API with a bearer token instead of cookies (no Origin header, no CSRF surface). */
test.describe("native app API (bearer auth)", () => {
  test.describe.configure({ mode: "serial" });
  let acc: TestAccount;
  let token = "";
  let profileId = "";
  let titleId = "";
  const slug = `e2e-native-${Math.random().toString(36).slice(2, 8)}`;

  test.beforeAll(async () => {
    acc = await createAccount();
    const anon = createClient(URL_, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data, error } = await anon.auth.signInWithPassword({
      email: acc.email,
      password: acc.password,
    });
    if (error || !data.session) throw new Error(error?.message);
    token = data.session.access_token;
    const { data: vp, error: vpErr } = await svc()
      .from("viewer_profiles")
      .insert({ account_id: acc.id, name: "E2E" })
      .select("id")
      .single();
    if (vpErr) throw new Error(vpErr.message);
    profileId = vp.id;

    const db = svc();
    const { data: t } = await db
      .from("titles")
      .insert({
        slug,
        type: "film",
        original_title: "E2E Native",
        original_locale: "en",
        is_free: true,
        age_rating: "all",
      })
      .select("id")
      .single();
    titleId = t!.id;
    await db.from("rights_records").insert({
      title_id: titleId,
      holder: "E2E",
      status: "approved",
      allow_stream: true,
      evidence_path: "e2e/none.pdf",
    });
    await db.from("video_assets").insert({
      title_id: titleId,
      kind: "main",
      status: "ready",
      provider: "mock",
      duration_s: 12,
    });
    await db.from("titles").update({ status: "published" }).eq("id", titleId);
  });

  test.afterAll(async () => {
    if (titleId) await svc().from("titles").delete().eq("id", titleId);
    if (acc) await deleteAccount(acc);
  });

  const auth = () => ({ Authorization: `Bearer ${token}`, "Content-Type": "application/json" });

  test("rejects missing or forged tokens", async ({ request }) => {
    const none = await request.post("/api/playback/session", {
      data: { slug },
      headers: { "Content-Type": "application/json" },
    });
    expect(none.status()).toBe(403); // no bearer and no same-origin header: refused before anything else
    const forged = await request.post("/api/playback/session", {
      data: { slug },
      headers: {
        Authorization: `Bearer ${"x".repeat(40)}.${"y".repeat(40)}.${"z".repeat(40)}`,
        "Content-Type": "application/json",
      },
    });
    expect(forged.status()).toBe(401);
  });

  test("needs a profile, then plays with the server's decision", async ({ request }) => {
    const noProfile = await request.post("/api/playback/session", {
      data: { slug },
      headers: auth(),
    });
    expect(noProfile.status()).toBe(409);
    // A profile id that is not ours is ignored (ownership is re-checked through RLS).
    const foreign = await request.post("/api/playback/session", {
      data: { slug },
      headers: { ...auth(), "x-shomer-profile": "00000000-0000-4000-8000-000000000000" },
    });
    expect(foreign.status()).toBe(409);
    const ok = await request.post("/api/playback/session", {
      data: { slug },
      headers: { ...auth(), "x-shomer-profile": profileId },
    });
    expect(ok.status()).toBe(200);
    const body = await ok.json();
    expect(body.manifestUrl).toContain("master.m3u8");
    const hb = await request.post("/api/playback/heartbeat", {
      data: { sessionId: body.sessionId, positionS: 3, durationS: 12, end: true },
      headers: { ...auth(), "x-shomer-profile": profileId },
    });
    expect(hb.status()).toBe(200);
  });

  test("registers a device and checks the parental PIN endpoint", async ({ request }) => {
    const dev = await request.post("/api/me/device", {
      data: { name: "E2E phone", platform: "android" },
      headers: auth(),
    });
    expect(dev.status()).toBe(200);
    const { deviceId } = await dev.json();
    expect(deviceId).toMatch(/^[0-9a-f-]{36}$/);
    const again = await request.post("/api/me/device", {
      data: { deviceId, name: "E2E phone", platform: "android" },
      headers: auth(),
    });
    expect((await again.json()).deviceId).toBe(deviceId);
    const badPush = await request.post("/api/me/device", {
      data: { name: "x", platform: "android", pushToken: "not-a-token" },
      headers: auth(),
    });
    expect(badPush.status()).toBe(400);
    // No PIN set on this account: verification passes; malformed PINs are rejected.
    expect(
      (
        await request.post("/api/me/verify-pin", { data: { pin: "1234" }, headers: auth() })
      ).status(),
    ).toBe(200);
    expect(
      (await request.post("/api/me/verify-pin", { data: { pin: "12" }, headers: auth() })).status(),
    ).toBe(400);
  });
});
