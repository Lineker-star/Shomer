import { createClient } from "@supabase/supabase-js";
import { expect, test } from "@playwright/test";
import { createAccount, deleteAccount, hasAdmin, signIn, type TestAccount } from "./helpers";

test.skip(!hasAdmin, "needs SUPABASE_SERVICE_ROLE_KEY");

const svc = () =>
  createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

test.describe("follow, playlists, history-based rail, reset", () => {
  test.describe.configure({ mode: "serial" });
  let acc: TestAccount;
  const tag = Math.random().toString(36).slice(2, 8);
  const artistSlug = `e2e-artist-${tag}`;
  const slugA = `e2e-mv-a-${tag}`;
  const slugB = `e2e-mv-b-${tag}`;
  const ids: string[] = [];
  let artistId = "";

  test.beforeAll(async () => {
    acc = await createAccount();
    const db = svc();
    await db.from("viewer_profiles").insert({ account_id: acc.id, name: "Viewer" });
    const a = await db
      .from("artists")
      .insert({ slug: artistSlug, name: "E2E Choir", kind: "choir" })
      .select("id")
      .single();
    artistId = a.data!.id;
    for (const [slug, name] of [
      [slugA, "E2E Song A"],
      [slugB, "E2E Song B"],
    ] as const) {
      const t = await db
        .from("titles")
        .insert({
          slug,
          type: "music_video",
          original_title: name,
          original_locale: "en",
          is_free: true,
          age_rating: "all",
        })
        .select("id")
        .single();
      ids.push(t.data!.id);
      await db
        .from("title_credits")
        .insert({ title_id: t.data!.id, artist_id: artistId, role: "performer" });
      await db.from("rights_records").insert({
        title_id: t.data!.id,
        holder: "E2E",
        status: "approved",
        allow_stream: true,
        evidence_path: "e2e/none.pdf",
      });
      await db.from("video_assets").insert({
        title_id: t.data!.id,
        kind: "main",
        status: "ready",
        provider: "mock",
        duration_s: 12,
      });
      const pub = await db.from("titles").update({ status: "published" }).eq("id", t.data!.id);
      if (pub.error) throw new Error(pub.error.message);
    }
  });
  test.afterAll(async () => {
    const db = svc();
    for (const id of ids) await db.from("titles").delete().eq("id", id);
    if (artistId) await db.from("artists").delete().eq("id", artistId);
    if (acc) await deleteAccount(acc);
  });

  test("follow an artist, build a playlist, see a history rail, reset it", async ({ page }) => {
    test.setTimeout(240_000);
    await signIn(page, acc);
    await expect(async () => {
      await page.goto("/en/profiles");
      await page.getByRole("button", { name: /Viewer/ }).click();
      await expect(page).not.toHaveURL(/profiles$/, { timeout: 8000 });
    }).toPass({ timeout: 60_000 });

    await page.goto(`/en/artist/${artistSlug}`);
    await page.getByRole("button", { name: "Follow" }).click();
    await expect(page.getByRole("button", { name: "Following" })).toBeVisible();
    await page.getByRole("button", { name: "Following" }).click();
    await expect(page.getByRole("button", { name: "Follow" })).toBeVisible();

    await page.goto("/en/playlists");
    await expect(page.locator("#main")).toContainText("No playlists yet");
    await page.getByLabel("New playlist name").fill("E2E Worship");
    await page.getByRole("button", { name: "Create" }).click();
    await expect(page.getByRole("heading", { name: "E2E Worship" })).toBeVisible();
    await expect(page.locator("#main")).toContainText("This playlist is empty.");

    await page.goto(`/en/title/${slugA}`);
    await page.getByRole("button", { name: "Add to playlist" }).click();
    await expect(page).toHaveURL(/ok=playlist/);
    await page.goto("/en/playlists");
    await expect(page.locator("#main")).toContainText("1 item");
    await page.getByRole("link", { name: /E2E Worship/ }).click();
    await expect(page.locator("#main")).toContainText("E2E Song A");

    // Music queue: the mini-player appears, survives navigation, and exposes the queue.
    await page.getByRole("button", { name: "Play all" }).click();
    const player = page.getByRole("region", { name: "Music player" });
    await expect(player).toContainText("E2E Song A");
    await player.getByRole("button", { name: "Shuffle" }).click();
    await player.getByRole("button", { name: "Queue" }).click();
    await expect(player.getByRole("listitem")).toHaveCount(1);
    await page.getByRole("link", { name: "Shomerr" }).first().click();
    await expect(player).toContainText("E2E Song A");
    await page.goto("/en/playlists");
    await page.getByRole("link", { name: /E2E Worship/ }).click();

    // A finished viewing of song A makes song B appear under "Because you watched".
    const { data: prof } = await svc()
      .from("viewer_profiles")
      .select("id")
      .eq("account_id", acc.id)
      .limit(1)
      .single();
    await svc()
      .from("watch_history")
      .insert({ profile_id: prof!.id, title_id: ids[0]!, seconds_watched: 60 });
    await page.goto("/en");
    await expect(
      page.getByRole("heading", { name: "Because you watched E2E Song A" }),
    ).toBeVisible();

    await page.goto("/en/account");
    await page.getByRole("button", { name: "Reset recommendations" }).click();
    await expect(page.locator("#main")).toContainText("Reset recommendations");
    await page.goto("/en");
    await expect(page.getByRole("heading", { name: /Because you watched/ })).toHaveCount(0);

    await page.goto("/en/playlists");
    await page.getByRole("link", { name: /E2E Worship/ }).click();
    await page.getByRole("button", { name: "Delete playlist" }).click();
    await expect(page.locator("#main")).toContainText("No playlists yet");
  });
});
