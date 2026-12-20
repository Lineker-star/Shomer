import { afterAll, describe, expect, it } from "vitest";
import { addReadyVideo, addRights, admin, cleanup, createTitle, createUser, rand } from "./helpers";

afterAll(cleanup);

async function publish(client: Awaited<ReturnType<typeof createUser>>["client"], id: string) {
  return client.from("titles").update({ status: "published" }).eq("id", id).select("status");
}

describe("publishing guard", () => {
  it("cannot publish without approved rights (RIGHTS_NOT_APPROVED)", async () => {
    const editor = await createUser(["content_admin"]);
    const id = await createTitle();
    await addReadyVideo({ titleId: id });
    const r = await publish(editor.client, id);
    expect(r.error?.message).toContain("RIGHTS_NOT_APPROVED");
  });

  it("pending, blocked, future and expired rights do not count", async () => {
    const editor = await createUser(["content_admin"]);
    const id = await createTitle();
    await addReadyVideo({ titleId: id });
    await addRights(id, { status: "pending" });
    await addRights(id, { status: "blocked" });
    await addRights(id, { startsAt: new Date(Date.now() + 86_400_000).toISOString() });
    await addRights(id, {
      startsAt: new Date(Date.now() - 2 * 86_400_000).toISOString(),
      endsAt: new Date(Date.now() - 86_400_000).toISOString(),
    });
    const r = await publish(editor.client, id);
    expect(r.error?.message).toContain("RIGHTS_NOT_APPROVED");
  });

  it("cannot publish a film without a ready video (VIDEO_NOT_READY)", async () => {
    const editor = await createUser(["content_admin"]);
    const rights = await createUser(["rights_manager"]);
    const id = await createTitle();
    await addRights(id, { reviewedBy: rights.id });
    const r = await publish(editor.client, id);
    expect(r.error?.message).toContain("VIDEO_NOT_READY");
  });

  it("a non-ready video does not count", async () => {
    const editor = await createUser(["content_admin"]);
    const rights = await createUser(["rights_manager"]);
    const id = await createTitle();
    await addRights(id, { reviewedBy: rights.id });
    await admin
      .from("video_assets")
      .insert({ title_id: id, kind: "main", provider: "mock", status: "processing" });
    const r = await publish(editor.client, id);
    expect(r.error?.message).toContain("VIDEO_NOT_READY");
  });

  it("publishes when rights, video and a different approver are in place, and sets published_at + audit", async () => {
    const editor = await createUser(["content_admin"]);
    const rights = await createUser(["rights_manager"]);
    const id = await createTitle();
    await addRights(id, { reviewedBy: rights.id });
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

  it("a series needs rights but no video of its own", async () => {
    const editor = await createUser(["content_admin"]);
    const rights = await createUser(["rights_manager"]);
    const id = await createTitle({ type: "series" });
    await addRights(id, { reviewedBy: rights.id });
    expect((await publish(editor.client, id)).error).toBeNull();
  });

  it("inserting a title directly as published is rejected", async () => {
    const editor = await createUser(["content_admin"]);
    const r = await editor.client.from("titles").insert({
      slug: `direct-${rand()}`,
      original_title: "x",
      type: "series",
      status: "published",
    });
    expect(r.error?.message).toContain("RIGHTS_NOT_APPROVED");
  });

  describe("dual control", () => {
    it("the rights approver cannot publish the same title", async () => {
      const both = await createUser(["content_admin", "rights_manager"]);
      const id = await createTitle();
      await addRights(id, { reviewedBy: both.id });
      await addReadyVideo({ titleId: id });
      const r = await publish(both.client, id);
      expect(r.error?.message).toContain("DUAL_CONTROL_VIOLATION");
    });

    it("a different content admin can publish", async () => {
      const approver = await createUser(["rights_manager"]);
      const other = await createUser(["content_admin"]);
      const id = await createTitle();
      await addRights(id, { reviewedBy: approver.id });
      await addReadyVideo({ titleId: id });
      expect((await publish(other.client, id)).error).toBeNull();
    });

    it("a super_admin needs an audited override with a reason", async () => {
      const boss = await createUser(["super_admin"]);
      const id = await createTitle();
      await addRights(id, { reviewedBy: boss.id });
      await addReadyVideo({ titleId: id });

      expect((await publish(boss.client, id)).error?.message).toContain("DUAL_CONTROL_VIOLATION");

      const short = await boss.client.rpc("override_dual_control", {
        p_title_id: id,
        p_reason: "no",
      });
      expect(short.error?.message).toContain("REASON_REQUIRED");

      const ok = await boss.client.rpc("override_dual_control", {
        p_title_id: id,
        p_reason: "Only rights officer available during outage",
      });
      expect(ok.error).toBeNull();
      expect((await publish(boss.client, id)).error).toBeNull();

      const { data } = await admin
        .from("admin_audit_logs")
        .select("details")
        .eq("action", "dual_control_override")
        .eq("entity_id", id);
      expect(data?.length).toBe(1);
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

    it("a kids reviewer approves via review_kids_title, then publishing needs kids rights", async () => {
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
      expect((await publish(editor.client, id)).error?.message).toContain("RIGHTS_FORBID_KIDS");

      await admin.from("rights_records").update({ allow_kids: true }).eq("title_id", id);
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
    it("episode publishing needs parent rights and its own ready video", async () => {
      const editor = await createUser(["content_admin"]);
      const rights = await createUser(["rights_manager"]);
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

      expect((await pub()).error?.message).toContain("RIGHTS_NOT_APPROVED");
      await addRights(series, { reviewedBy: rights.id });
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
    it("run_maintenance unpublishes titles whose rights expired and expires the record", async () => {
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
      expect(t.data?.status).toBe("unpublished");
      const r = await admin.from("rights_records").select("status").eq("id", rid).single();
      expect(r.data?.status).toBe("expired");
    });
  });
});
