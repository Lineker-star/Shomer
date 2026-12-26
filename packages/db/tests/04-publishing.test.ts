import { afterAll, describe, expect, it } from "vitest";
import { addReadyVideo, addRights, admin, cleanup, createTitle, createUser, rand } from "./helpers";

afterAll(cleanup);

async function publish(client: Awaited<ReturnType<typeof createUser>>["client"], id: string) {
  return client.from("titles").update({ status: "published" }).eq("id", id).select("status");
}

describe("publishing guard", () => {
  it("publishes without any rights record: approval is not required", async () => {
    const editor = await createUser(["content_admin"]);
    const id = await createTitle();
    await addReadyVideo({ titleId: id });
    expect((await publish(editor.client, id)).error).toBeNull();
  });

  it("an uploaded original (delivery direct, ready) is enough: no conversion step", async () => {
    const editor = await createUser(["content_admin"]);
    const id = await createTitle();
    await admin.from("video_assets").insert({
      title_id: id,
      kind: "main",
      provider: "r2hls",
      status: "ready",
      delivery: "direct",
    });
    expect((await publish(editor.client, id)).error).toBeNull();
  });

  it("cannot publish a film without a ready video (VIDEO_NOT_READY)", async () => {
    const editor = await createUser(["content_admin"]);
    const id = await createTitle();
    const r = await publish(editor.client, id);
    expect(r.error?.message).toContain("VIDEO_NOT_READY");
  });

  it("a non-ready video does not count", async () => {
    const editor = await createUser(["content_admin"]);
    const id = await createTitle();
    await admin
      .from("video_assets")
      .insert({ title_id: id, kind: "main", provider: "mock", status: "processing" });
    const r = await publish(editor.client, id);
    expect(r.error?.message).toContain("VIDEO_NOT_READY");
  });

  it("publishes when a video is ready, and sets published_at + audit", async () => {
    const editor = await createUser(["content_admin"]);
    const id = await createTitle();
    await addReadyVideo({ titleId: id });
    const r = await publish(editor.client, id);
    expect(r.error).toBeNull();
    const { data } = await admin
      .from("titles")
      .select("status, published_at")
      .eq("id", id)
      .single();
    expect(data?.status).toBe("published");
    expect(data?.published_at).not.toBeNull();
    const { data: logs } = await admin
      .from("admin_audit_logs")
      .select("action, actor_id")
      .eq("entity_id", id);
    expect(logs?.some((l) => l.action === "title.published" && l.actor_id === editor.id)).toBe(
      true,
    );
  });

  it("a series needs no video of its own", async () => {
    const editor = await createUser(["content_admin"]);
    const id = await createTitle({ type: "series" });
    expect((await publish(editor.client, id)).error).toBeNull();
  });

  it("inserting a film directly as published is rejected without a video", async () => {
    const editor = await createUser(["content_admin"]);
    const r = await editor.client.from("titles").insert({
      slug: `direct-${rand()}`,
      original_title: "x",
      type: "film",
      status: "published",
    });
    expect(r.error?.message).toContain("VIDEO_NOT_READY");
  });

  describe("override helper (kept for audit)", () => {
    it("the rights approver may publish their own title (dual control removed)", async () => {
      const both = await createUser(["content_admin", "rights_manager"]);
      const id = await createTitle();
      await addRights(id, { reviewedBy: both.id });
      await addReadyVideo({ titleId: id });
      expect((await publish(both.client, id)).error).toBeNull();
    });

    it("only super_admins can override, and the marker cannot be forged through log_admin_action", async () => {
      const editor = await createUser(["content_admin"]);
      const id = await createTitle();
      const r = await editor.client.rpc("override_dual_control", {
        p_title_id: id,
        p_reason: "I really want to",
      });
      expect(r.error).not.toBeNull();
      const forged = await editor.client.rpc("log_admin_action", {
        p_action: "dual_control_override",
        p_entity_type: "title",
        p_entity_id: id,
      });
      expect(forged.error).not.toBeNull();
    });
  });

  describe("kids review", () => {
    it("a kids-safe title needs an approved kids review (KIDS_REVIEW_REQUIRED)", async () => {
      const editor = await createUser(["content_admin"]);
      const rights = await createUser(["rights_manager"]);
      const id = await createTitle({ isKidsSafe: true });
      await addRights(id, { reviewedBy: rights.id, allowKids: true });
      await addReadyVideo({ titleId: id });
      expect((await publish(editor.client, id)).error?.message).toContain("KIDS_REVIEW_REQUIRED");
    });

    it("content admins cannot approve kids review themselves", async () => {
      const editor = await createUser(["content_admin"]);
      const id = await createTitle({ isKidsSafe: true });
      const r = await editor.client
        .from("titles")
        .update({ kids_review_status: "approved" })
        .eq("id", id);
      expect(r.error?.message).toContain("KIDS_REVIEW_FORBIDDEN");
    });

    it("a kids reviewer approves via review_kids_title, then the title publishes", async () => {
      const editor = await createUser(["content_admin"]);
      const reviewer = await createUser(["kids_reviewer"]);
      const rights = await createUser(["rights_manager"]);
      const id = await createTitle({ isKidsSafe: true });
      await addRights(id, { reviewedBy: rights.id, allowKids: false });
      await addReadyVideo({ titleId: id });

      expect(
        (await reviewer.client.rpc("review_kids_title", { p_title_id: id, p_decision: "approved" }))
          .error,
      ).toBeNull();
      expect((await publish(editor.client, id)).error).toBeNull();
    });

    it("a normal user cannot call review_kids_title", async () => {
      const u = await createUser();
      const id = await createTitle({ isKidsSafe: true });
      const r = await u.client.rpc("review_kids_title", { p_title_id: id, p_decision: "approved" });
      expect(r.error).not.toBeNull();
    });
  });

  describe("rights records", () => {
    it("only rights managers read/write rights; approval needs evidence and stamps the reviewer", async () => {
      const rm = await createUser(["rights_manager"]);
      const editor = await createUser(["content_admin"]);
      const id = await createTitle();

      const created = await rm.client
        .from("rights_records")
        .insert({ title_id: id, holder: "Holder", allow_stream: true, status: "approved" })
        .select("id, status, reviewed_by")
        .single();
      expect(created.error).toBeNull();
      expect(created.data?.status).toBe("pending"); // cannot self-approve on insert
      const rid = created.data!.id;

      const noEvidence = await rm.client
        .from("rights_records")
        .update({ status: "approved" })
        .eq("id", rid);
      expect(noEvidence.error?.message).toContain("EVIDENCE_REQUIRED");

      const approved = await rm.client
        .from("rights_records")
        .update({ status: "approved", evidence_path: "evidence/test.pdf" })
        .eq("id", rid)
        .select("status, reviewed_by")
        .single();
      expect(approved.data?.status).toBe("approved");
      expect(approved.data?.reviewed_by).toBe(rm.id);

      const edited = await rm.client
        .from("rights_records")
        .update({ allow_download: true })
        .eq("id", rid)
        .select("status")
        .single();
      expect(edited.data?.status).toBe("pending"); // editing voids the approval

      expect((await editor.client.from("rights_records").select("id").eq("id", rid)).data).toEqual(
        [],
      );
      const hijack = await editor.client
        .from("rights_records")
        .update({ status: "approved" })
        .eq("id", rid)
        .select();
      expect(hijack.data ?? []).toEqual([]);
    });
  });

  describe("episodes", () => {
    it("episode publishing needs only its own ready video", async () => {
      const editor = await createUser(["content_admin"]);
      const series = await createTitle({ type: "series" });
      const season = await admin
        .from("series_seasons")
        .insert({ series_title_id: series, number: 1 })
        .select("id")
        .single();
      const ep = await admin
        .from("episodes")
        .insert({ season_id: season.data!.id, number: 1 })
        .select("id")
        .single();
      const epId = ep.data!.id as string;
      const pub = () =>
        editor.client.from("episodes").update({ status: "published" }).eq("id", epId);

      expect((await pub()).error?.message).toContain("VIDEO_NOT_READY");
      await addReadyVideo({ episodeId: epId });
      expect((await pub()).error).toBeNull();
    });

    it("seasons can only belong to series titles", async () => {
      const film = await createTitle({ type: "film" });
      const r = await admin.from("series_seasons").insert({ series_title_id: film, number: 1 });
      expect(r.error?.message).toContain("SEASON_PARENT_NOT_SERIES");
    });
  });

  describe("maintenance", () => {
    it("run_maintenance expires the rights record but keeps the title published", async () => {
      const rights = await createUser(["rights_manager"]);
      const id = await createTitle();
      const rid = await addRights(id, { reviewedBy: rights.id });
      await addReadyVideo({ titleId: id });
      expect(
        (await admin.from("titles").update({ status: "published" }).eq("id", id)).error,
      ).toBeNull();

      await admin
        .from("rights_records")
        .update({ starts_at: new Date(Date.now() - 3 * 86_400_000).toISOString() })
        .eq("id", rid);
      await admin
        .from("rights_records")
        .update({ ends_at: new Date(Date.now() - 3_600_000).toISOString() })
        .eq("id", rid);

      const run = await admin.rpc("run_maintenance");
      expect(run.error).toBeNull();
      const t = await admin.from("titles").select("status").eq("id", id).single();
      expect(t.data?.status).toBe("published");
      const r = await admin.from("rights_records").select("status").eq("id", rid).single();
      expect(r.data?.status).toBe("expired");
    });
  });
});
