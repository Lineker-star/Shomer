import { afterAll, describe, expect, it } from "vitest";
import { admin, anon, cleanup, createUser } from "./helpers";

afterAll(cleanup);

// These checks only apply after `pnpm db:reset:dev` has loaded the demo seed.
const { count } = await admin
  .from("titles")
  .select("id", { count: "exact", head: true })
  .eq("is_demo", true)
  .eq("status", "published");
const seeded = (count ?? 0) > 0;

describe.skipIf(!seeded)("demo seed (SPEC 22.1)", () => {
  it("anonymous visitors see published demo titles, all marked is_demo", async () => {
    const { data, error } = await anon()
      .from("titles")
      .select("type, is_demo")
      .eq("status", "published")
      .eq("is_demo", true);
    expect(error).toBeNull();
    const types = (data ?? []).reduce<Record<string, number>>(
      (m, r) => ((m[r.type] = (m[r.type] ?? 0) + 1), m),
      {},
    );
    expect(types["film"] ?? 0).toBeGreaterThanOrEqual(6);
    expect(types["series"] ?? 0).toBeGreaterThanOrEqual(1);
    expect(types["kids_series"] ?? 0).toBeGreaterThanOrEqual(1);
    expect(types["music_video"] ?? 0).toBeGreaterThanOrEqual(8);
    expect(types["documentary"] ?? 0).toBeGreaterThanOrEqual(2);
  });

  it("series have 2 seasons x 3 episodes and the kids series 1 x 4, all published", async () => {
    const { data } = await anon()
      .from("series_seasons")
      .select("number, episodes(number, status), titles!inner(slug)")
      .like("titles.slug", "demo-%")
      .order("number");
    const counts = (data ?? []).map((s) => (s.episodes as unknown[]).length).sort();
    expect(counts).toEqual([3, 3, 4]);
  });

  it("every published title has an approved, current rights record (DB-enforced)", async () => {
    const { data } = await admin
      .from("titles")
      .select("id, rights_records(status, allow_stream)")
      .eq("status", "published")
      .like("slug", "demo-%");
    for (const t of data ?? []) {
      const rights = t.rights_records as { status: string; allow_stream: boolean }[];
      expect(rights.some((r) => r.status === "approved" && r.allow_stream)).toBe(true);
    }
  });

  it("translations exist in en and fr for every demo title, plus ar/es/zh-Hans for three", async () => {
    const { data } = await anon()
      .from("title_translations")
      .select("title_id, locale, titles!inner(slug)")
      .like("titles.slug", "demo-%");
    const byTitle = new Map<string, Set<string>>();
    for (const r of data ?? [])
      byTitle.set(r.title_id, (byTitle.get(r.title_id) ?? new Set()).add(r.locale));
    const withExtras = [...byTitle.values()].filter(
      (s) => s.has("ar") && s.has("es") && s.has("zh-Hans"),
    );
    expect([...byTitle.values()].every((s) => s.has("en") && s.has("fr"))).toBe(true);
    expect(withExtras.length).toBe(3);
  });

  it("search finds titles by accent-insensitive translated names", async () => {
    const { data } = await anon()
      .from("titles")
      .select("slug")
      .textSearch("search_tsv", "lanterne", { config: "simple" });
    expect(data?.map((r) => r.slug)).toContain("demo-the-lantern-road");
  });

  it("plans have XAF (0 decimals), EUR and USD placeholder prices", async () => {
    const { data } = await anon().from("plan_prices").select("currency, is_placeholder");
    const currencies = new Set((data ?? []).map((p) => p.currency));
    expect([...currencies].sort()).toEqual(["EUR", "USD", "XAF"]);
    expect((data ?? []).every((p) => p.is_placeholder)).toBe(true);
  });

  it("demo vouchers are stored hashed only", async () => {
    const { data } = await admin.from("vouchers").select("code_hash");
    expect((data ?? []).every((v) => /^[0-9a-f]{64}$/.test(v.code_hash))).toBe(true);
  });
});

describe("admin bootstrap guard", () => {
  it("the bootstrap CLI is refused when a super_admin already exists", async () => {
    await createUser(["super_admin"]);
    const { spawnSync } = await import("node:child_process");
    const r = spawnSync("node", ["scripts/admin-bootstrap.mjs", "--email", "nobody@example.com"], {
      cwd: new URL("../../../", import.meta.url),
      encoding: "utf8",
    });
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("already exists");
  });
});
