import { afterAll, describe, expect, it } from "vitest";
import { addReadyVideo, admin, anon, cleanup, createTitle, createUser, rand } from "./helpers";

const collections: string[] = [];
afterAll(async () => {
  if (collections.length) await admin.from("collections").delete().in("id", collections);
  await cleanup();
});

const ago = (min: number) => new Date(Date.now() - min * 60_000).toISOString();
const row = async (id: string) =>
  (await admin.from("titles").select("status,publish_at,publish_error,published_at").eq("id", id))
    .data![0]!;

describe("scheduled publishing", () => {
  it("needs a date, and forgets it when the title leaves the schedule", async () => {
    const editor = await createUser(["content_admin"]);
    const id = await createTitle();
    const set = (v: object) => editor.client.from("titles").update(v).eq("id", id);
    expect((await set({ status: "scheduled" })).error?.message).toContain("PUBLISH_DATE_REQUIRED");
    expect((await set({ status: "scheduled", publish_at: ago(-600) })).error).toBeNull();
    expect((await row(id)).publish_at).not.toBeNull();
    expect((await anon().from("titles").select("id").eq("id", id)).data).toEqual([]);
    expect((await set({ status: "draft" })).error).toBeNull();
    expect((await row(id)).publish_at).toBeNull();
  });

  // The real job also runs every minute, so these check the outcome, never who published.
  it("publishes what is due, keeps what is refused with its reason, leaves the future alone", async () => {
    const [due, noVideo, kids, later] = await Promise.all([
      createTitle(),
      createTitle(),
      createTitle({ isKidsSafe: true, kidsReview: "pending" }),
      createTitle(),
    ]);
    for (const id of [due!, kids!, later!]) await addReadyVideo({ titleId: id });
    // Publishing announces the title to every account: those test notifications are removed below.
    await admin
      .from("titles")
      .update({ status: "scheduled", publish_at: ago(1) })
      .in("id", [due, noVideo, kids]);
    await admin
      .from("titles")
      .update({ status: "scheduled", publish_at: ago(-600) })
      .eq("id", later);
    const run = await admin.rpc("publish_due");
    expect(run.error).toBeNull();
    try {
      const d = await row(due!);
      expect(d.status).toBe("published");
      expect(d.published_at).not.toBeNull();
      expect(d.publish_at).toBeNull();
      expect(await row(noVideo!)).toMatchObject({
        status: "scheduled",
        publish_error: "VIDEO_NOT_READY",
      });
      expect(await row(kids!)).toMatchObject({
        status: "scheduled",
        publish_error: "KIDS_REVIEW_REQUIRED",
      });
      expect((await row(later!)).status).toBe("scheduled");
      // Fixing the cause is enough: the next run publishes it.
      await addReadyVideo({ titleId: noVideo! });
      await admin.rpc("publish_due");
      expect((await row(noVideo!)).status).toBe("published");
    } finally {
      await admin
        .from("notifications")
        .delete()
        .in("dedupe_key", [`title:${due}`, `title:${noVideo}`]);
    }
  });

  it("publishes episodes too", async () => {
    const series = await createTitle({ type: "series" });
    const { data: s } = await admin
      .from("series_seasons")
      .insert({ series_title_id: series, number: 1 })
      .select("id")
      .single();
    const { data: e } = await admin
      .from("episodes")
      .insert({ season_id: s!.id, number: 1, status: "scheduled", publish_at: ago(1) })
      .select("id")
      .single();
    await addReadyVideo({ episodeId: e!.id });
    await admin.rpc("publish_due");
    const { data } = await admin.from("episodes").select("status").eq("id", e!.id).single();
    expect(data?.status).toBe("published");
  });

  it("cannot be run by guests or members", async () => {
    const u = await createUser(["content_admin"]);
    for (const c of [anon(), u.client]) expect((await c.rpc("publish_due")).error).not.toBeNull();
  });

  it("coming soon lists only announced, scheduled titles", async () => {
    const [shown, quiet, draft] = await Promise.all([createTitle(), createTitle(), createTitle()]);
    await admin
      .from("titles")
      .update({ status: "scheduled", publish_at: ago(-60), announce: true })
      .eq("id", shown);
    await admin
      .from("titles")
      .update({ status: "scheduled", publish_at: ago(-60) })
      .eq("id", quiet);
    await admin.from("titles").update({ announce: true }).eq("id", draft);
    const { data: slugs } = await admin
      .from("titles")
      .select("id,slug")
      .in("id", [shown, quiet, draft]);
    const slug = (id: string) => slugs!.find((x) => x.id === id)!.slug;
    const list = ((await anon().rpc("coming_soon", { p_limit: 50 })).data ?? []) as {
      slug: string;
    }[];
    const got = list.map((x) => x.slug);
    expect(got).toContain(slug(shown!));
    expect(got).not.toContain(slug(quiet!));
    expect(got).not.toContain(slug(draft!));
  });
});

describe("campaigns and home page order", () => {
  it("a collection is public only between its dates", async () => {
    const make = async (v: object) => {
      const { data, error } = await admin
        .from("collections")
        .insert({ slug: `t-${rand()}`, is_published: true, is_demo: true, ...v })
        .select("id")
        .single();
      expect(error).toBeNull();
      collections.push(data!.id);
      return data!.id as string;
    };
    const [now, future, past, off] = [
      await make({ starts_at: ago(5), ends_at: ago(-60) }),
      await make({ starts_at: ago(-60) }),
      await make({ ends_at: ago(5) }),
      await make({ is_published: false }),
    ];
    const { data } = await anon()
      .from("collections")
      .select("id")
      .in("id", [now, future, past, off]);
    expect(data?.map((x) => x.id)).toEqual([now]);
    const bad = await admin
      .from("collections")
      .insert({ slug: `t-${rand()}`, starts_at: ago(1), ends_at: ago(5) });
    expect(bad.error).not.toBeNull();
  });

  it("only catalogue writers change the order", async () => {
    const [u, w] = [await createUser(), await createUser(["content_admin"])];
    const read = async () =>
      (await anon().from("home_rails").select("sort").eq("key", "newest").single()).data!.sort;
    const before = await read();
    await u.client
      .from("home_rails")
      .update({ sort: before + 1 })
      .eq("key", "newest");
    await anon()
      .from("home_rails")
      .update({ sort: before + 1 })
      .eq("key", "newest");
    expect(await read()).toBe(before);
    const r = await w.client
      .from("home_rails")
      .update({ sort: before })
      .eq("key", "newest")
      .select("key");
    expect(r.data).toHaveLength(1);
    expect(
      (await w.client.from("home_rails").insert({ key: "extra", sort: 1 })).error,
    ).not.toBeNull();
  });
});

describe("explore filters", () => {
  it("facets and downloadable titles expose only visible titles", async () => {
    const [visible, hidden] = [await createTitle(), await createTitle()];
    for (const id of [visible, hidden]) {
      const { error } = await admin.from("video_assets").insert({
        title_id: id,
        kind: "main",
        provider: "r2hls",
        status: "ready",
        delivery: "direct",
      });
      expect(error).toBeNull();
    }
    await admin.from("titles").update({ year: 1901, original_locale: "qaa" }).eq("id", hidden);
    await admin.from("titles").update({ year: 1902, status: "published" }).eq("id", visible);
    const { data: f } = await anon().rpc("explore_facets", { p_demo: true });
    expect(f.years).toContain(1902);
    expect(f.years).not.toContain(1901);
    expect(f.languages).not.toContain("qaa");
    expect((await anon().rpc("explore_facets", { p_demo: false })).data.years).not.toContain(1902);

    const { data: rows } = await admin.from("titles").select("id,slug").in("id", [visible, hidden]);
    const slug = (id: string) => rows!.find((x) => x.id === id)!.slug;
    const list = async () => (await anon().rpc("downloadable_titles")).data as string[];
    expect(await list()).toContain(slug(visible));
    expect(await list()).not.toContain(slug(hidden));
    // A rights record that forbids downloads wins.
    await admin.from("rights_records").insert({
      title_id: visible,
      holder: "Test",
      evidence_path: "tests/evidence.pdf",
      allow_stream: true,
      allow_download: false,
      status: "approved",
      starts_at: ago(60),
    });
    expect(await list()).not.toContain(slug(visible));
  });
});
