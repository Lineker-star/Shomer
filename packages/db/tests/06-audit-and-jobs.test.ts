import { afterAll, describe, expect, it } from "vitest";
import { admin, anon, cleanup, createTitle, createUser } from "./helpers";

afterAll(cleanup);

describe("audit log immutability", () => {
  it("nobody (not even the service role) can update or delete audit entries", async () => {
    const boss = await createUser(["super_admin"]);
    const { data: row } = await admin
      .from("admin_audit_logs")
      .select("id")
      .eq("actor_id", boss.id)
      .limit(1)
      .single();
    // The grant of super_admin was performed by the service role (actor null); use any entry instead.
    const { data: any1 } = await admin.from("admin_audit_logs").select("id").limit(1).single();
    const id = (row ?? any1)!.id;

    const upd = await admin.from("admin_audit_logs").update({ action: "tampered" }).eq("id", id);
    expect(upd.error?.message).toContain("AUDIT_LOG_IMMUTABLE");
    const del = await admin.from("admin_audit_logs").delete().eq("id", id);
    expect(del.error?.message).toContain("AUDIT_LOG_IMMUTABLE");
  });

  it("clients cannot insert audit entries directly", async () => {
    const boss = await createUser(["super_admin"]);
    const r = await boss.client.from("admin_audit_logs").insert({ action: "fake" });
    expect(r.error).not.toBeNull();
    expect((await anon().from("admin_audit_logs").insert({ action: "fake" })).error).not.toBeNull();
  });

  it("only super_admins can read the audit log", async () => {
    const boss = await createUser(["super_admin"]);
    const other = await createUser(["content_admin"]);
    expect(
      ((await boss.client.from("admin_audit_logs").select("id").limit(1)).data ?? []).length,
    ).toBe(1);
    expect((await other.client.from("admin_audit_logs").select("id").limit(1)).data).toEqual([]);
  });

  it("log_admin_action works for staff and is refused for normal users", async () => {
    const staff = await createUser(["content_admin"]);
    const normal = await createUser();
    const ok = await staff.client.rpc("log_admin_action", {
      p_action: "test.ping",
      p_entity_type: "test",
      p_entity_id: "1",
    });
    expect(ok.error).toBeNull();
    const { data } = await admin
      .from("admin_audit_logs")
      .select("actor_id")
      .eq("action", "test.ping")
      .eq("actor_id", staff.id);
    expect(data?.length).toBe(1);
    expect(
      (await normal.client.rpc("log_admin_action", { p_action: "test.ping" })).error,
    ).not.toBeNull();
  });
});

describe("worker and maintenance functions", () => {
  it("claim_next_video_job and run_maintenance are service-role only", async () => {
    const u = await createUser();
    for (const client of [anon(), u.client]) {
      expect((await client.rpc("claim_next_video_job", { p_worker_id: "x" })).error).not.toBeNull();
      expect((await client.rpc("run_maintenance")).error).not.toBeNull();
    }
  });

  it("claim_next_video_job hands each job to exactly one worker (SKIP LOCKED)", async () => {
    const titleId = await createTitle();
    const jobIds: string[] = [];
    for (let i = 0; i < 2; i++) {
      const asset = await admin
        .from("video_assets")
        .insert({
          title_id: titleId,
          kind: i === 0 ? "main" : "trailer",
          provider: "mock",
          status: "queued",
        })
        .select("id")
        .single();
      expect(asset.error).toBeNull();
      const job = await admin
        .from("video_jobs")
        .insert({ asset_id: asset.data!.id })
        .select("id")
        .single();
      expect(job.error).toBeNull();
      jobIds.push(job.data!.id);
    }
    const claims = await Promise.all(
      ["w1", "w2", "w3"].map((w) => admin.rpc("claim_next_video_job", { p_worker_id: w })),
    );
    const claimed = claims.map((c) => c.data?.id).filter(Boolean) as string[];
    expect(new Set(claimed).size).toBe(claimed.length); // no job claimed twice
    for (const id of jobIds) expect(claimed).toContain(id);
    const { data } = await admin
      .from("video_jobs")
      .select("status, attempts, locked_by")
      .in("id", jobIds);
    expect(data?.every((j) => j.status === "processing" && j.attempts === 1 && j.locked_by)).toBe(
      true,
    );
  });

  it("trigger functions are not exposed through the REST API", async () => {
    const u = await createUser();
    expect((await u.client.rpc("enforce_title_publish")).error).not.toBeNull();
    expect((await anon().rpc("handle_new_user")).error).not.toBeNull();
  });
});
