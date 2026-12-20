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
  let planId = "";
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
      allow_download: true,
      allow_audio_only: true,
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
    // A throwaway plan that includes 2 downloads (the seeded plans are left untouched).
    const { data: plan, error: pe } = await db
      .from("plans")
      .insert({
        code: `e2e_dl_${slug.replace(/-/g, "_")}`,
        name: "E2E downloads",
        max_downloads: 2,
        max_streams: 2,
        max_profiles: 2,
        max_quality: "480p",
      })
      .select("id")
      .single();
    if (pe) throw new Error(pe.message);
    planId = plan.id;
    const g = await db.rpc("grant_subscription", {
      p_account: acc.id,
      p_plan: planId,
      p_days: 30,
      p_provider: "e2e",
      p_ref: slug,
    });
    if (g.error) throw new Error(g.error.message);
  });

  test.afterAll(async () => {
    if (titleId) await svc().from("titles").delete().eq("id", titleId);
    if (acc) await svc().from("subscriptions").delete().eq("account_id", acc.id);
    if (planId) await svc().from("plans").delete().eq("id", planId);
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

  test("downloads: licence, file, renewal, sync revokes when rights change, release", async ({
    request,
  }) => {
    const prof = { ...auth(), "x-shomer-profile": profileId };
    const noDevice = await request.post("/api/downloads/licences", {
      data: { slug },
      headers: prof,
    });
    expect((await noDevice.json()).error.code).toBe("DEVICE_NOT_REGISTERED");

    const dev = await request.post("/api/me/device", {
      data: { name: "E2E phone", platform: "android" },
      headers: auth(),
    });
    const { deviceId } = await dev.json();
    const h = { ...prof, "x-shomer-device": deviceId };

    const lic = await request.post("/api/downloads/licences", { data: { slug }, headers: h });
    expect(lic.status()).toBe(200);
    const l = await lic.json();
    expect(new Date(l.expiresAt).getTime()).toBeGreaterThan(Date.now() + 29 * 86_400_000);

    const file = await request.get(l.fileUrl, { headers: h });
    expect(file.status()).toBe(200);
    expect(file.headers()["content-type"]).toBe("video/mp4");
    expect((await file.body()).length).toBeGreaterThan(50_000);
    const part = await request.get(l.fileUrl, { headers: { ...h, Range: "bytes=0-99" } });
    expect(part.status()).toBe(206);
    expect((await part.body()).length).toBe(100);
    // Another device may not use this licence's file.
    const other = await request.get(l.fileUrl, { headers: auth() });
    expect(other.status()).toBe(403);

    const again = await request.post("/api/downloads/licences", { data: { slug }, headers: h });
    expect((await again.json()).licenceId).toBe(l.licenceId);

    const ok = await request.post("/api/downloads/licences/sync", {
      data: {
        licences: [
          { id: l.licenceId, played: true },
          { id: "00000000-0000-4000-8000-000000000000" },
        ],
      },
      headers: h,
    });
    const synced = (await ok.json()).licences;
    expect(synced[0]).toMatchObject({ id: l.licenceId, status: "active" });
    expect(new Date(synced[0].expiresAt).getTime()).toBeLessThan(Date.now() + 49 * 3_600_000);
    expect(synced[1]).toMatchObject({ status: "revoked", reason: "unknown" });

    await svc().from("rights_records").update({ allow_download: false }).eq("title_id", titleId);
    const rev = await request.post("/api/downloads/licences/sync", {
      data: { licences: [{ id: l.licenceId }] },
      headers: h,
    });
    expect((await rev.json()).licences[0]).toMatchObject({ status: "revoked" });
    expect((await request.get(l.fileUrl, { headers: h })).status()).toBe(410);

    await svc().from("rights_records").update({ allow_download: true }).eq("title_id", titleId);
    const fresh = await request.post("/api/downloads/licences", { data: { slug }, headers: h });
    const f = await fresh.json();
    expect(f.licenceId).not.toBe(l.licenceId);
    await request.post("/api/downloads/licences/release", {
      data: { id: f.licenceId },
      headers: h,
    });
    expect((await request.get(f.fileUrl, { headers: h })).status()).toBe(410);
  });

  test("web push subscriptions: validated, stored per account, removable, never for kids", async ({
    request,
  }) => {
    const h = { ...auth(), "x-shomer-profile": profileId };
    const sub = {
      endpoint: `https://push.example.test/${slug}`,
      keys: { p256dh: "B".repeat(60), auth: "a".repeat(16) },
    };
    expect(
      (
        await request.post("/api/push/subscribe", {
          data: { ...sub, endpoint: "http://insecure.test/x" },
          headers: h,
        })
      ).status(),
    ).toBe(400);
    expect((await request.post("/api/push/subscribe", { data: sub, headers: h })).status()).toBe(
      200,
    );
    const rows = await svc()
      .from("push_subscriptions")
      .select("account_id")
      .eq("endpoint", sub.endpoint);
    expect(rows.data).toEqual([{ account_id: acc.id }]);
    // Same endpoint again updates instead of duplicating.
    await request.post("/api/push/subscribe", { data: sub, headers: h });
    expect(
      (await svc().from("push_subscriptions").select("id").eq("endpoint", sub.endpoint)).data,
    ).toHaveLength(1);
    await request.post("/api/push/unsubscribe", { data: { endpoint: sub.endpoint }, headers: h });
    expect(
      (await svc().from("push_subscriptions").select("id").eq("endpoint", sub.endpoint)).data,
    ).toHaveLength(0);

    const kid = await svc()
      .from("viewer_profiles")
      .insert({
        account_id: acc.id,
        name: "Kid",
        is_kids: true,
        max_age_rating: "7",
        guardian_confirmed_at: new Date().toISOString(),
      })
      .select("id")
      .single();
    const k = await request.post("/api/push/subscribe", {
      data: sub,
      headers: { ...auth(), "x-shomer-profile": kid.data!.id },
    });
    expect(k.status()).toBe(403);
  });

  test("audio-only mode needs the rights holder's permission and serves the audio manifest", async ({
    request,
  }) => {
    const h = { ...auth(), "x-shomer-profile": profileId };
    const ok = await request.post("/api/playback/session", {
      data: { slug, audioOnly: true },
      headers: h,
    });
    expect(ok.status()).toBe(200);
    const b = await ok.json();
    expect(b.audioOnly).toBe(true);
    expect(b.manifestUrl).toContain("/audio/master.m3u8");
    const m = await request.get(b.manifestUrl);
    expect(m.status()).toBe(200);
    expect(await m.text()).toContain("a0/index.m3u8");
    await request.post("/api/playback/heartbeat", {
      data: { sessionId: b.sessionId, positionS: 1, end: true },
      headers: h,
    });

    await svc().from("rights_records").update({ allow_audio_only: false }).eq("title_id", titleId);
    const denied = await request.post("/api/playback/session", {
      data: { slug, audioOnly: true },
      headers: h,
    });
    expect(denied.status()).toBe(403);
    expect((await denied.json()).error.code).toBe("RIGHTS_FORBID_ACTION");
    // Normal video playback is unaffected.
    const video = await request.post("/api/playback/session", { data: { slug }, headers: h });
    expect(video.status()).toBe(200);
    await request.post("/api/playback/heartbeat", {
      data: { sessionId: (await video.json()).sessionId, positionS: 1, end: true },
      headers: h,
    });
  });
});
