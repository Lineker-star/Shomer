import { execFileSync } from "node:child_process";
import { createClient } from "@supabase/supabase-js";
import { expect, test } from "@playwright/test";
import { createAccount, deleteAccount, signIn } from "./helpers";

// Needs a real R2 setup (R2_* vars) AND the converter running; opt in with REAL_UPLOAD=1 and FFMPEG_BIN.
test.skip(!process.env.REAL_UPLOAD, "set REAL_UPLOAD=1 (needs R2 + the converter)");

const svc = () =>
  createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false },
  });

test("title page uploads a video, shows conversion status, then deletes it", async ({ page }) => {
  test.setTimeout(300_000);
  const file = `${process.env.TEMP}/panel-${Date.now()}.mp4`;
  execFileSync(process.env.FFMPEG_BIN!, [
    "-y",
    "-loglevel",
    "error",
    "-f",
    "lavfi",
    "-i",
    "testsrc=duration=4:size=640x360:rate=25",
    "-f",
    "lavfi",
    "-i",
    "sine=duration=4",
    "-c:v",
    "libx264",
    "-pix_fmt",
    "yuv420p",
    "-c:a",
    "aac",
    "-shortest",
    file,
  ]);
  const admin = await createAccount();
  await svc().from("user_roles").insert({ user_id: admin.id, role: "content_admin" });
  const { data: t } = await svc()
    .from("titles")
    .insert({
      type: "short",
      slug: `zz-panel-${Date.now()}`,
      original_title: "Panel test",
      original_locale: "en",
      age_rating: "13",
    })
    .select("id")
    .single();
  try {
    await signIn(page, admin);
    await page.goto(`/en/admin/titles/${t!.id}`);
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(3000); // let React hydrate before the change event
    await page
      .getByRole("region", { name: "Video" })
      .locator('input[type="file"]')
      .setInputFiles(file);
    await expect(page.getByText(/Ready|Queued|Processing/).first()).toBeVisible({
      timeout: 90_000,
    });
    // Wait for the converter (poll the database; the word "Ready" also appears in help text).
    await expect
      .poll(
        async () =>
          (await svc().from("video_assets").select("status").eq("title_id", t!.id)).data?.[0]
            ?.status,
        { timeout: 150_000 },
      )
      .toBe("ready");
    await page.reload();
    await expect(page.getByRole("region", { name: "Video" }).getByText(/^Ready/)).toBeVisible();
    // The converter drafts a poster and a backdrop from a frame of the film.
    const art = await svc().from("artwork").select("kind").eq("title_id", t!.id);
    expect((art.data ?? []).map((a) => a.kind).sort()).toEqual(["backdrop", "poster"]);
    await page.getByRole("button", { name: "Delete video" }).click();
    await expect(page.getByText("No video yet.")).toBeVisible({ timeout: 30_000 });
  } finally {
    await svc().from("titles").delete().eq("id", t!.id);
    await deleteAccount(admin);
  }
});
