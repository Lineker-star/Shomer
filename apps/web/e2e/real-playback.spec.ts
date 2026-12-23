import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import {
  DeleteObjectsCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { createClient } from "@supabase/supabase-js";
import { expect, test } from "@playwright/test";
import { createAccount, deleteAccount, signIn, type TestAccount } from "./helpers";

// Opt-in: needs real R2 + media worker + the converter running (REAL_UPLOAD=1, FFMPEG_BIN, dev server with R2 vars).
test.skip(
  !process.env.REAL_UPLOAD,
  "set REAL_UPLOAD=1 (needs R2, the media worker and the converter)",
);

const svc = () =>
  createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false },
  });

test("a converted R2 video plays in the real player through the media worker", async ({ page }) => {
  test.setTimeout(360_000);
  const file = `${process.env.TEMP}/play-${Date.now()}.mp4`;
  execFileSync(process.env.FFMPEG_BIN!, [
    "-y",
    "-loglevel",
    "error",
    "-f",
    "lavfi",
    "-i",
    "testsrc=duration=10:size=854x480:rate=25",
    "-f",
    "lavfi",
    "-i",
    "sine=duration=10",
    "-c:v",
    "libx264",
    "-pix_fmt",
    "yuv420p",
    "-c:a",
    "aac",
    "-shortest",
    file,
  ]);
  const db = svc();
  const slug = `zz-real-play-${Date.now()}`;
  const { data: t } = await db
    .from("titles")
    .insert({
      slug,
      type: "film",
      original_title: "Real Playback",
      original_locale: "en",
      is_free: true,
      age_rating: "all",
    })
    .select("id")
    .single();
  const key = `masters/titles/${t!.id}/play.mp4`;
  const s3 = new S3Client({
    region: "auto",
    endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: process.env.R2_ACCESS_KEY_ID!,
      secretAccessKey: process.env.R2_SECRET_ACCESS_KEY!,
    },
  });
  await s3.send(
    new PutObjectCommand({
      Bucket: process.env.R2_BUCKET_MASTERS!,
      Key: key,
      Body: readFileSync(file),
      ContentType: "video/mp4",
    }),
  );
  const { data: a } = await db
    .from("video_assets")
    .insert({
      title_id: t!.id,
      kind: "main",
      status: "queued",
      provider: "r2hls",
      r2_prefix: key,
      source_filename: "play.mp4",
    })
    .select("id")
    .single();
  await db.from("video_jobs").insert({ asset_id: a!.id });
  await db.from("rights_records").insert({
    title_id: t!.id,
    holder: "E2E",
    status: "approved",
    allow_stream: true,
    evidence_path: "e2e/none.pdf",
  });
  let viewer: TestAccount | undefined;
  try {
    let status = "queued";
    for (let i = 0; i < 60 && status !== "ready" && status !== "failed"; i++) {
      await new Promise((r) => setTimeout(r, 3000));
      status = (await db.from("video_assets").select("status").eq("id", a!.id).single()).data!
        .status;
    }
    expect(status).toBe("ready");
    const pub = await db.from("titles").update({ status: "published" }).eq("id", t!.id);
    expect(pub.error).toBeNull();
    viewer = await createAccount();
    await signIn(page, viewer);
    await page.getByLabel("Name").fill("Viewer");
    await page.getByRole("button", { name: "Create profile" }).click();
    await expect(page).toHaveURL(/profiles\/manage\?saved=1/);
    await page.goto(`/en/title/${slug}`);
    await page.getByRole("link", { name: "Play", exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/en/watch/${slug}`));
    await expect(page.getByLabel("Quality").locator("option")).not.toHaveCount(0, {
      timeout: 45_000,
    });
    await page.getByRole("button", { name: "Play", exact: true }).click();
    await expect
      .poll(() => page.evaluate(() => document.querySelector("video")!.currentTime), {
        timeout: 45_000,
      })
      .toBeGreaterThan(1);
    console.log(
      "PLAYED from",
      await page.evaluate(() => document.querySelector("video")!.currentSrc.slice(0, 50)),
    );
  } finally {
    // Remove only this test's own objects (its master and its converted files).
    await s3
      .send(
        new DeleteObjectsCommand({
          Bucket: process.env.R2_BUCKET_MASTERS!,
          Delete: { Objects: [{ Key: key }] },
        }),
      )
      .catch(() => undefined);
    const l = await s3
      .send(
        new ListObjectsV2Command({
          Bucket: process.env.R2_BUCKET_MEDIA!,
          Prefix: `assets/${a!.id}/`,
        }),
      )
      .catch(() => null);
    if (l?.Contents?.length)
      await s3
        .send(
          new DeleteObjectsCommand({
            Bucket: process.env.R2_BUCKET_MEDIA!,
            Delete: { Objects: l.Contents.map((o) => ({ Key: o.Key! })) },
          }),
        )
        .catch(() => undefined);
    await db.from("video_assets").delete().eq("id", a!.id);
    await db.from("titles").delete().eq("id", t!.id);
    if (viewer) await deleteAccount(viewer);
  }
});
