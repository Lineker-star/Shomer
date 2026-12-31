import { execFileSync } from "node:child_process";
import { rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createClient } from "@supabase/supabase-js";
import { expect, type Page, test } from "@playwright/test";
import { createAccount, deleteAccount, hasAdmin, signIn, type TestAccount } from "./helpers";

test.skip(!hasAdmin, "needs the database keys");
test.use({ timezoneId: "Africa/Douala" });

const svc = () =>
  createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false },
  });
const tag = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

async function editor(page: Page): Promise<TestAccount> {
  const a = await createAccount();
  await svc().from("user_roles").insert({ user_id: a.id, role: "content_admin" });
  try {
    await signIn(page, a);
  } catch (e) {
    await deleteAccount(a); // the caller never gets the account, so it cannot clean it up
    throw e;
  }
  await page.waitForLoadState("networkidle");
  return a;
}
async function makeTitle(type: string, extra: object = {}) {
  const slug = `zz-cat-${tag()}`;
  const { data, error } = await svc()
    .from("titles")
    .insert({ type, slug, original_title: `Catalogue ${slug}`, is_demo: true, ...extra })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  await svc().from("access_rules").insert({ title_id: data.id, requirement: "free" });
  return { id: data.id as string, slug, name: `Catalogue ${slug}` };
}
const video = (titleId: string) =>
  svc()
    .from("video_assets")
    .insert({ title_id: titleId, kind: "main", provider: "mock", status: "ready" });
const go = async (page: Page, path: string) => {
  await page.goto(path);
  await page.waitForLoadState("networkidle");
};
const saved = (page: Page, text: string | RegExp = "Saved.") =>
  expect(page.getByRole("status").filter({ hasText: text })).toBeVisible();

test("schedule a title in the editor's own time zone, announce it, then cancel", async ({
  page,
}) => {
  const a = await editor(page);
  const t = await makeTitle("film");
  await video(t.id);
  try {
    await go(page, `/en/admin/titles/${t.id}`);
    const form = page.getByRole("form", { name: "Schedule" });
    const day = new Date(Date.now() + 5 * 86_400_000).toISOString().slice(0, 10);
    await expect(form.getByText("Your time zone: Africa/Douala")).toBeVisible();
    await form.getByLabel("Publish on").fill(`${day}T18:30`);
    await form.getByLabel(/Coming soon/).check();
    await form.getByRole("button", { name: "Schedule" }).click();
    await saved(page, "Scheduled.");
    // 18:30 in Douala is 17:30 UTC.
    const read = async () =>
      (await svc().from("titles").select("status,publish_at").eq("id", t.id).single()).data!;
    const row = await read();
    expect(row.status).toBe("scheduled");
    expect(new Date(row.publish_at).toISOString()).toBe(`${day}T17:30:00.000Z`);
    await expect(form.getByLabel("Publish on")).toHaveValue(`${day}T18:30`);

    await go(page, "/en/admin/calendar");
    const entry = page.getByRole("listitem").filter({ hasText: t.name });
    await expect(entry).toContainText("Title goes live");
    await expect(entry).toContainText("6:30");

    await go(page, "/en/new");
    const soon = page.getByRole("region", { name: "Coming soon" });
    await expect(soon.getByText(t.name)).toBeVisible();
    expect((await page.goto(`/en/title/${t.slug}`))!.status()).toBe(404);

    await go(page, `/en/admin/titles/${t.id}`);
    await page.getByRole("button", { name: "Cancel the schedule" }).click();
    await saved(page);
    expect(await read()).toEqual({ status: "draft", publish_at: null });
  } finally {
    await svc().from("titles").delete().eq("id", t.id);
    await deleteAccount(a);
  }
});

test("episodes: edit, describe, schedule and delete; seasons: renumber and delete", async ({
  page,
}) => {
  const a = await editor(page);
  const t = await makeTitle("series", { status: "published" });
  const { data: s } = await svc()
    .from("series_seasons")
    .insert({ series_title_id: t.id, number: 1 })
    .select("id")
    .single();
  const { data: e } = await svc()
    .from("episodes")
    .insert({ season_id: s!.id, number: 1 })
    .select("id")
    .single();
  await svc()
    .from("episode_translations")
    .insert({ episode_id: e!.id, locale: "en", title: "Rough title" });
  await svc()
    .from("video_assets")
    .insert({ episode_id: e!.id, kind: "main", provider: "mock", status: "ready" });
  try {
    // Long French labels and the file pickers must not push the page sideways on a phone.
    const size = page.viewportSize()!;
    await page.setViewportSize({ width: 390, height: 800 });
    await go(page, `/fr/admin/titles/${t.id}`);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
    ).toBeLessThanOrEqual(0);
    await page.setViewportSize(size);

    await go(page, `/en/admin/titles/${t.id}`);
    await page.getByRole("link", { name: "Edit", exact: true }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Rough title" })).toBeVisible();
    await page.waitForLoadState("networkidle");
    await page.getByLabel("Episode number").fill("3");
    await page.getByLabel("Duration (minutes)").fill("24");
    await page.getByRole("button", { name: "Save" }).first().click();
    await saved(page);
    const en = page.locator("details").filter({ hasText: "English (en)" });
    await en.getByLabel("Episode title").fill("The lost coin");
    await en.getByLabel("Synopsis").fill("A woman searches her whole house.");
    await en.getByRole("button", { name: "Save" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "The lost coin" })).toBeVisible();

    const day = new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10);
    await page.getByLabel("Publish on").fill(`${day}T08:00`);
    await page.getByRole("button", { name: "Schedule", exact: true }).click();
    await saved(page, "Scheduled.");
    await go(page, "/en/admin/calendar");
    await expect(page.getByRole("listitem").filter({ hasText: t.name })).toContainText(
      "Episode goes live",
    );

    // Published: viewers read the description, and staff cannot delete it by accident.
    await svc().from("episodes").update({ status: "published" }).eq("id", e!.id);
    await go(page, `/en/title/${t.slug}`);
    await expect(page.getByText("A woman searches her whole house.")).toBeVisible();
    await go(page, `/en/admin/titles/${t.id}/episodes/${e!.id}`);
    const remove = page.locator("details").filter({ hasText: "Delete episode" });
    const del = async () => {
      await remove.locator("summary").click();
      await remove.getByRole("checkbox").check();
      await remove.getByRole("button", { name: "Delete episode" }).click();
    };
    await del();
    await expect(page.getByText("This episode is published.")).toBeVisible();
    await svc().from("episodes").update({ status: "unpublished" }).eq("id", e!.id);
    await go(page, `/en/admin/titles/${t.id}/episodes/${e!.id}`);
    await del();
    await saved(page, "Deleted.");
    expect((await svc().from("episodes").select("id").eq("id", e!.id)).data).toEqual([]);

    const season = page.getByRole("form", { name: "Season 1" });
    await season.getByLabel("Season number").fill("2");
    await season.getByRole("button", { name: "Save" }).click();
    await saved(page);
    await page
      .getByRole("form", { name: "Season 2" })
      .getByRole("button", { name: "Delete season" })
      .click();
    await saved(page, "Deleted.");
    expect((await svc().from("series_seasons").select("id").eq("id", s!.id)).data).toEqual([]);
  } finally {
    await svc().from("titles").delete().eq("id", t.id);
    await deleteAccount(a);
  }
});

test("artists and credits: create, credit, order, show, delete", async ({ page }) => {
  const a = await editor(page);
  const t = await makeTitle("film");
  await video(t.id);
  await svc().from("titles").update({ status: "published" }).eq("id", t.id);
  const choir = `Choir ${tag()}`;
  const person = `Person ${tag()}`;
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
    "base64",
  );
  try {
    await go(page, "/en/admin/people");
    await page.getByText("New artist", { exact: true }).click();
    const make = page.locator("details").filter({ hasText: "New artist" });
    await make.getByLabel("Name").fill(choir);
    await make.getByLabel("Type").selectOption("choir");
    await make.getByRole("button", { name: "Create" }).click();
    await expect(page.getByRole("heading", { level: 1, name: choir })).toBeVisible();
    await page.waitForLoadState("networkidle");
    await page
      .locator("details")
      .filter({ hasText: "English (en)" })
      .getByLabel("Biography")
      .fill("Forty voices.");
    await page
      .locator("details")
      .filter({ hasText: "English (en)" })
      .getByRole("button", { name: "Save" })
      .click();
    await saved(page);
    await page
      .locator('input[type="file"]')
      .setInputFiles({ name: "p.png", mimeType: "image/png", buffer: png });
    await page.locator('button[type="submit"]', { hasText: "Upload image" }).click();
    await expect(
      page.getByRole("region", { name: "Photo" }).locator("img[src*='artists/']"),
    ).toBeVisible();

    await go(page, `/en/admin/titles/${t.id}`);
    const add = page.getByRole("form", { name: "Add credit" });
    await add.getByRole("button", { name: "Add credit" }).click();
    await expect(page.getByText("Choose a name from the list or type a new one")).toBeVisible();
    await add.getByLabel("Artist or person").selectOption({ label: choir });
    await add.getByLabel("Role").selectOption("choir");
    await add.getByRole("button", { name: "Add credit" }).click();
    await expect(page.getByRole("form", { name: choir })).toBeVisible();
    await page.waitForLoadState("networkidle");
    await add.getByLabel("Or type a new person").fill(person);
    await add.getByLabel("Role").selectOption("director");
    await add.getByRole("button", { name: "Add credit" }).click();
    await expect(page.getByText("Not shown to viewers")).toBeVisible();
    await page.waitForLoadState("networkidle");
    await page.getByRole("form", { name: person }).getByRole("button", { name: "Move up" }).click();
    await expect(
      page.getByRole("form", { name: person }).getByRole("button", { name: "Move up" }),
    ).toHaveCount(0);

    await go(page, `/en/title/${t.slug}`);
    await expect(page.getByRole("link", { name: choir })).toBeVisible();
    await expect(page.getByText("(Choir)")).toBeVisible();
    await expect(page.getByText(person)).toHaveCount(0); // not checked yet
    await svc().from("people").update({ verified: true }).eq("name", person);
    await page.reload();
    await expect(page.getByText(person)).toBeVisible();

    await page.getByRole("link", { name: choir }).click();
    await expect(page.getByText("Forty voices.")).toBeVisible();
    await expect(page.locator("header img[src*='artists/']")).toBeVisible();

    const { data: artist } = await svc().from("artists").select("id").eq("name", choir).single();
    await go(page, `/en/admin/people/${artist!.id}`);
    const remove = page.locator("details").filter({ hasText: "Delete artist" });
    await remove.locator("summary").click();
    await remove.getByRole("checkbox").check();
    await remove.getByRole("button", { name: "Delete artist" }).click();
    await saved(page, "Deleted.");
    const left = await svc().storage.from("artwork").list(`artists/${artist!.id}`);
    expect(left.data).toEqual([]);
  } finally {
    await svc().from("titles").delete().eq("id", t.id);
    await svc().from("artists").delete().eq("name", choir);
    await svc().from("people").delete().eq("name", person);
    await deleteAccount(a);
  }
});

test("a campaign appears on the home page for its audience only, in the chosen place", async ({
  page,
}) => {
  const a = await editor(page);
  const t = await makeTitle("film");
  await video(t.id);
  await svc().from("titles").update({ status: "published" }).eq("id", t.id);
  const other = await makeTitle("film");
  const name = `Campaign ${tag()}`;
  const { data: c } = await svc()
    .from("collections")
    .insert({ slug: `zz-${tag()}`, is_published: true, is_demo: true, sort: 999 })
    .select("id")
    .single();
  await svc().from("collection_translations").insert({ collection_id: c!.id, locale: "en", name });
  await svc()
    .from("collection_items")
    .insert([
      { collection_id: c!.id, title_id: t.id, sort: 10 },
      { collection_id: c!.id, title_id: other.id, sort: 20 },
    ]);
  // The order of the real home page is put back at the end.
  const { data: order } = await svc().from("home_rails").select("key,sort,is_visible");
  const rail = page.getByRole("region", { name });
  try {
    await go(page, `/en/admin/editorial/${c!.id}`);
    await page.getByLabel("Show it as a row on the home page").check();
    await page.getByLabel("English", { exact: true }).check();
    await page.getByRole("button", { name: "Save" }).first().click();
    await saved(page);
    await page
      .getByRole("form", { name: other.name })
      .getByRole("button", { name: "Move up" })
      .click();
    await expect(
      page.getByRole("form", { name: other.name }).getByRole("button", { name: "Move up" }),
    ).toHaveCount(0);
    await go(page, "/en");
    await expect(rail).toBeVisible();
    await go(page, "/fr");
    await expect(rail).toHaveCount(0);

    await go(page, "/en/admin/editorial/home");
    const items = page.getByRole("main").getByRole("listitem");
    await expect(items.first()).toContainText(name);
    await page.getByRole("form", { name }).getByRole("button", { name: "Move down" }).click();
    await expect(items.nth(1)).toContainText(name);

    // Outside its dates it disappears by itself.
    await svc()
      .from("collections")
      .update({ ends_at: new Date(Date.now() - 60_000).toISOString() })
      .eq("id", c!.id);
    await go(page, "/en");
    await expect(rail).toHaveCount(0);
    await go(page, "/en/admin/editorial");
    await expect(page.getByRole("row").filter({ hasText: name })).toContainText("Over");
  } finally {
    for (const r of order ?? [])
      await svc()
        .from("home_rails")
        .update({ sort: r.sort, is_visible: r.is_visible })
        .eq("key", r.key);
    await svc().from("collections").delete().eq("id", c!.id);
    await svc().from("titles").delete().in("id", [t.id, other.id]);
    await deleteAccount(a);
  }
});

test("explore filters: language, country, year, length, captions, theme and download", async ({
  page,
}) => {
  const t = await makeTitle("film", { year: 1931, original_locale: "ln", duration_s: 1500 });
  const db = svc();
  await video(t.id);
  await db.from("title_countries").insert({ title_id: t.id, country_code: "CM" });
  const { data: theme } = await db.from("themes").select("id,slug").limit(1).single();
  await db.from("title_themes").insert({ title_id: t.id, theme_id: theme!.id });
  await db
    .from("subtitle_tracks")
    .insert({ title_id: t.id, locale: "sw", status: "approved", r2_key: "mock:sw" });
  await db.from("titles").update({ status: "published" }).eq("id", t.id);
  try {
    await go(page, "/en/explore");
    await page.getByText("More filters").click();
    await page.getByLabel("Spoken language").selectOption({ label: "Lingala" });
    await page.getByLabel("Captions").selectOption({ label: "Swahili" });
    await page.getByLabel("Country").selectOption({ label: "Cameroon" });
    await page.getByLabel("Year").selectOption("1931");
    await page.getByLabel("Theme").selectOption(theme!.slug);
    await page.getByLabel("Length").selectOption("short");
    await page.getByRole("button", { name: "Apply filters" }).click();
    await expect(page.getByText("1 title", { exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: t.name })).toBeVisible();
    await expect(page.getByLabel("Year")).toBeVisible(); // stays open while a filter is on

    const base = "/en/explore?year=1931&language=ln";
    for (const [q, hit] of [
      ["", true],
      ["&duration=long", false],
      ["&subtitles=fr", false],
      ["&country=CM&region=africa", true],
      ["&country=NG", false],
      ["&downloadable=1", false], // a test clip cannot be saved
    ] as const) {
      await page.goto(base + q);
      await expect(page.getByRole("link", { name: t.name }), q).toHaveCount(hit ? 1 : 0);
    }
  } finally {
    await db.from("titles").delete().eq("id", t.id);
  }
});

test("staff buttons that share a form keep their meaning: kids review and caption drafts", async ({
  page,
}) => {
  const a = await editor(page);
  await svc().from("user_roles").insert({ user_id: a.id, role: "kids_reviewer" });
  const t = await makeTitle("kids_film", { is_kids_safe: true, kids_review_status: "pending" });
  await svc()
    .from("subtitle_tracks")
    .insert({ title_id: t.id, locale: "fr", status: "draft_machine", r2_key: "mock:fr" });
  try {
    await go(page, "/en/admin/kids-review");
    const row = page.locator("li, tr, article, section").filter({ hasText: t.name }).last();
    await row.getByRole("button", { name: /Approve/ }).click();
    await expect
      .poll(
        async () =>
          (await svc().from("titles").select("kids_review_status").eq("id", t.id).single()).data
            ?.kids_review_status,
      )
      .toBe("approved");
    await go(page, `/en/admin/titles/${t.id}`);
    await page.getByRole("button", { name: "Approve", exact: true }).click();
    await saved(page, "Captions updated.");
    const { data } = await svc().from("subtitle_tracks").select("status").eq("title_id", t.id);
    expect(data).toEqual([{ status: "approved" }]);
  } finally {
    await svc().from("titles").delete().eq("id", t.id);
    await deleteAccount(a);
  }
});

// Needs real R2 (REAL_UPLOAD=1 FFMPEG_BIN=ffmpeg), like the other upload tests.
test("trailer: upload, watch as a guest, respect the rights, delete", async ({ page, browser }) => {
  test.skip(!process.env.REAL_UPLOAD, "set REAL_UPLOAD=1 (needs R2)");
  const file = join(tmpdir(), `trailer-${Date.now()}.mp4`);
  execFileSync(process.env.FFMPEG_BIN ?? "ffmpeg", [
    ..."-y -loglevel error -f lavfi -i testsrc=duration=5:size=320x180:rate=15".split(" "),
    ..."-c:v libx264 -pix_fmt yuv420p".split(" "),
    file,
  ]);
  const a = await editor(page);
  const t = await makeTitle("film");
  await video(t.id);
  await svc().from("titles").update({ status: "published" }).eq("id", t.id);
  const guest = await (await browser.newContext()).newPage();
  try {
    await go(page, `/en/admin/titles/${t.id}`);
    const panel = page.getByRole("region", { name: "Trailer", exact: true });
    await panel.getByLabel("Choose a video").setInputFiles(file);
    await expect(panel.getByText(/^Ready/)).toBeVisible({ timeout: 60_000 });
    const { data: asset } = await svc()
      .from("video_assets")
      .select("duration_s")
      .eq("title_id", t.id)
      .eq("kind", "trailer")
      .single();
    expect(asset!.duration_s).toBe(5);

    await go(guest, `/en/title/${t.slug}`);
    await guest.getByRole("button", { name: "Watch the trailer" }).click();
    const v = guest.getByRole("dialog").locator("video");
    await expect
      .poll(() => v.evaluate((el: HTMLVideoElement) => el.currentTime), { timeout: 30_000 })
      .toBeGreaterThan(0.5);
    await guest.getByRole("button", { name: "Close" }).click();
    await expect(v).toHaveCount(0);

    // A rights record without the trailer permission hides it, on the page and in the API.
    await svc()
      .from("rights_records")
      .insert({
        title_id: t.id,
        holder: "Test",
        evidence_path: "tests/evidence.pdf",
        allow_stream: true,
        allow_trailer: false,
        status: "approved",
        starts_at: new Date(Date.now() - 86_400_000).toISOString(),
      });
    await go(guest, `/en/title/${t.slug}`);
    await expect(guest.getByRole("button", { name: "Watch the trailer" })).toHaveCount(0);
    expect((await guest.request.get(`/api/playback/trailer?slug=${t.slug}`)).status()).toBe(403);
  } finally {
    // Through the app, so that the stored file goes too (allowed while the title is published).
    await go(page, `/en/admin/titles/${t.id}`);
    const b = page.getByRole("button", { name: "Delete trailer" });
    if (await b.count()) {
      await b.first().click();
      await expect(b).toHaveCount(0);
    }
    await svc().from("titles").delete().eq("id", t.id);
    await deleteAccount(a);
    rmSync(file, { force: true });
  }
});
