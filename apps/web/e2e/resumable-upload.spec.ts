import { execFileSync } from "node:child_process";
import { appendFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createClient } from "@supabase/supabase-js";
import { expect, test } from "@playwright/test";
import { createAccount, deleteAccount, signIn } from "./helpers";

const svc = () =>
  createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false },
  });

// Needs real R2: run against a server started with the R2_* vars (E2E_PORT=3004 REAL_UPLOAD=1 FFMPEG_BIN=ffmpeg).
test("a large upload survives a dropped connection and a page reload", async ({
  page,
  context,
}) => {
  test.skip(!process.env.REAL_UPLOAD, "set REAL_UPLOAD=1 (needs R2)");
  test.setTimeout(300_000);
  const file = join(tmpdir(), `zz-resume-${Date.now()}.mp4`);
  execFileSync(process.env.FFMPEG_BIN ?? "ffmpeg", [
    ..."-y -loglevel error -f lavfi -i testsrc=duration=3:size=320x180:rate=15".split(" "),
    ..."-c:v libx264 -pix_fmt yuv420p".split(" "),
    file,
  ]);
  // A valid "free" box pads the file to more than four parts without changing the video.
  const pad = 34 * 1024 ** 2;
  const box = Buffer.alloc(pad);
  box.writeUInt32BE(pad, 0);
  box.write("free", 4, "latin1");
  appendFileSync(file, box);
  const total = statSync(file).size;

  const admin = await createAccount();
  await svc().from("user_roles").insert({ user_id: admin.id, role: "content_admin" });
  await svc().from("viewer_profiles").insert({ account_id: admin.id, name: "Tester" });
  let titleId = "";
  let starts = 0;
  let sentParts = 0;
  page.on("response", (r) => {
    if (r.url().includes("/api/admin/upload/start")) starts += 1;
    if (r.request().method() === "PUT" && r.url().includes("partNumber=") && r.ok()) sentParts += 1;
  });
  page.on("dialog", (d) => void d.accept());
  const choose = async () => {
    await page.goto("/en/admin/upload");
    await page.waitForLoadState("networkidle");
    await page.getByLabel("Publish each title as soon as its upload finishes").uncheck();
    await page.locator('input[type="file"]').setInputFiles(file);
  };
  try {
    await signIn(page, admin);
    await page.waitForLoadState("networkidle");
    // Slow the parts down so there is something to interrupt.
    await context.route(/partNumber=/, async (route) => {
      await new Promise((r) => setTimeout(r, 1500));
      await route.continue().catch(() => undefined);
    });
    await choose();
    await page.getByRole("button", { name: "Start uploading" }).click();
    await expect.poll(() => sentParts, { timeout: 90_000 }).toBeGreaterThan(0);

    await context.setOffline(true);
    await expect(page.getByText("Connection lost.")).toBeVisible({ timeout: 30_000 });
    await context.setOffline(false);
    await expect(page.getByText("Connection lost.")).toBeHidden({ timeout: 30_000 });

    // Close the page in the middle, come back, choose the same file.
    await choose();
    await expect(page.getByText("Unfinished upload found")).toBeVisible();
    await context.unroute(/partNumber=/);
    await page.getByRole("button", { name: "Start uploading" }).click();
    await expect(page.getByText("Uploaded and ready")).toBeVisible({ timeout: 150_000 });

    expect(starts).toBe(1);
    const href = await page.getByRole("link", { name: "Open title" }).getAttribute("href");
    titleId = href!.split("/").pop()!;
    const { data } = await svc()
      .from("video_assets")
      .select("status,size_bytes")
      .eq("title_id", titleId);
    expect(data).toEqual([{ status: "ready", size_bytes: total }]);
  } finally {
    rmSync(file, { force: true });
    if (!titleId) {
      const { data } = await svc().from("titles").select("id").eq("created_by", admin.id);
      titleId = data?.[0]?.id ?? "";
    }
    if (titleId) {
      const { data } = await svc()
        .from("video_assets")
        .select("id,r2_prefix")
        .eq("title_id", titleId);
      for (const a of data ?? [])
        await page.request
          .post("/api/admin/upload/complete", {
            data: { assetId: a.id, failed: true },
            headers: { origin: new URL(page.url()).origin },
          })
          .catch(() => undefined);
      await removeMasters((data ?? []).map((a) => a.r2_prefix as string));
      await svc().from("titles").delete().eq("id", titleId);
    }
    await deleteAccount(admin);
  }
});

async function removeMasters(keys: string[]) {
  const e = process.env;
  if (!e.R2_ACCOUNT_ID || !keys.length) return;
  const { DeleteObjectsCommand, S3Client } = await import("@aws-sdk/client-s3");
  await new S3Client({
    region: "auto",
    endpoint: `https://${e.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId: e.R2_ACCESS_KEY_ID!, secretAccessKey: e.R2_SECRET_ACCESS_KEY! },
  }).send(
    new DeleteObjectsCommand({
      Bucket: e.R2_BUCKET_MASTERS!,
      Delete: { Objects: keys.map((Key) => ({ Key })) },
    }),
  );
}
