import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, anon, cleanup, createUser, rand, type TestUser } from "./helpers";

let staff: TestUser;
let viewer: TestUser;
let ev = "";
let evCancelled = "";
const titles: string[] = [];

beforeAll(async () => {
  staff = await createUser(["content_admin"]);
  viewer = await createUser();
  const tag = rand(4);
  const mk = async (slug: string, status: string) =>
    (
      await admin
        .from("live_events")
        .insert({
          slug: `${slug}-${tag}`,
          title: slug,
          starts_at: new Date(Date.now() + 3600e3).toISOString(),
          status,
        })
        .select("id")
        .single()
    ).data!.id as string;
  ev = await mk("sched", "scheduled");
  evCancelled = await mk("cancel", "cancelled");
  await admin
    .from("live_event_streams")
    .insert({ event_id: ev, playback_url: "https://live.example.com/x.m3u8" });
});
afterAll(async () => {
  await admin.from("live_events").delete().in("id", [ev, evCancelled]);
  if (titles.length) await admin.from("titles").delete().in("id", titles);
  await cleanup();
});

describe("live events", () => {
  it("shows scheduled events publicly but never cancelled ones or the stream URL", async () => {
    const seen = (await anon().from("live_events").select("id").in("id", [ev, evCancelled])).data!;
    expect(seen.map((r) => r.id)).toEqual([ev]);
    expect((await anon().from("live_event_streams").select("*")).data ?? []).toHaveLength(0);
    expect((await viewer.client.from("live_event_streams").select("*")).data ?? []).toHaveLength(0);
    expect(
      (await staff.client.from("live_event_streams").select("*").eq("event_id", ev)).data,
    ).toHaveLength(1);
  });
  it("only staff write events; going live needs confirmed rights and a stream", async () => {
    expect(
      (await viewer.client.from("live_events").update({ title: "x" }).eq("id", ev)).error ?? null,
    ).toBeNull(); // 0 rows, no error
    expect(
      (await admin.from("live_events").select("title").eq("id", ev).single()).data!.title,
    ).toBe("sched");
    const noRights = await staff.client.from("live_events").update({ status: "live" }).eq("id", ev);
    expect(noRights.error?.message).toContain("RIGHTS_NOT_CONFIRMED");
    const noStream = await staff.client
      .from("live_events")
      .update({ status: "live", rights_confirmed: true })
      .eq("id", evCancelled);
    expect(noStream.error?.message).toContain("NO_STREAM");
    const ok = await staff.client
      .from("live_events")
      .update({ status: "live", rights_confirmed: true })
      .eq("id", ev);
    expect(ok.error).toBeNull();
  });
  it("reminders are private to the account; live sessions are server-only", async () => {
    expect(
      (
        await viewer.client
          .from("live_event_reminders")
          .insert({ account_id: viewer.id, event_id: ev })
      ).error,
    ).toBeNull();
    expect(
      (
        await staff.client
          .from("live_event_reminders")
          .insert({ account_id: viewer.id, event_id: ev })
      ).error,
    ).not.toBeNull();
    expect((await staff.client.from("live_event_reminders").select("*")).data).toHaveLength(0);
    expect((await viewer.client.from("live_event_reminders").select("*")).data).toHaveLength(1);
    expect((await viewer.client.from("live_sessions").select("*")).error).not.toBeNull();
    expect((await anon().from("live_sessions").select("*")).error).not.toBeNull();
  });
});

describe("also_watched is k-anonymous", () => {
  async function seed(profiles: number) {
    const tag = rand(4);
    const mk = async (n: string) => {
      const r = await admin
        .from("titles")
        .insert({
          slug: `aw-${n}-${tag}`,
          type: "short",
          original_title: n,
          original_locale: "en",
          is_free: true,
        })
        .select("id")
        .single();
      expect(r.error).toBeNull();
      titles.push(r.data!.id);
      await admin.from("rights_records").insert({
        title_id: r.data!.id,
        holder: "T",
        status: "approved",
        allow_stream: true,
        evidence_path: "t/none.pdf",
      });
      await admin.from("video_assets").insert({
        title_id: r.data!.id,
        kind: "main",
        status: "ready",
        provider: "mock",
        duration_s: 12,
      });
      const pub = await admin.from("titles").update({ status: "published" }).eq("id", r.data!.id);
      expect(pub.error).toBeNull();
      return r.data!.id as string;
    };
    const a = await mk("a");
    const b = await mk("b");
    const users: TestUser[] = [];
    for (let i = 0; i < profiles; i++) {
      const u = await createUser();
      users.push(u);
      const p = await admin
        .from("viewer_profiles")
        .insert({ account_id: u.id, name: "V" })
        .select("id")
        .single();
      await admin.from("watch_history").insert([
        { profile_id: p.data!.id, title_id: a, seconds_watched: 120 },
        { profile_id: p.data!.id, title_id: b, seconds_watched: 120 },
      ]);
    }
    return { a, b };
  }
  it("reports nothing below 5 distinct viewers and the pair at 5", async () => {
    const small = await seed(4);
    expect((await anon().rpc("also_watched", { p_title: small.a })).data).toEqual([]);
    const big = await seed(5);
    const r = await anon().rpc("also_watched", { p_title: big.a, p_min: 1 }); // the floor of 5 cannot be lowered by callers
    expect(r.data).toEqual([{ title_id: big.b, viewers: 5 }]);
  });
});
