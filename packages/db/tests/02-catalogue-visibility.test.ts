import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  addReadyVideo,
  addRights,
  admin,
  anon,
  cleanup,
  createTitle,
  createUser,
  type TestUser,
} from "./helpers";

let draftId: string;
let publishedId: string;
let editor: TestUser;
let plain: TestUser;

beforeAll(async () => {
  editor = await createUser(["content_admin"]);
  plain = await createUser();
  draftId = await createTitle();
  publishedId = await createTitle();
  await addRights(publishedId);
  await addReadyVideo({ titleId: publishedId });
  const { error } = await admin
    .from("titles")
    .update({ status: "published" })
    .eq("id", publishedId);
  expect(error).toBeNull();
  for (const id of [draftId, publishedId]) {
    await admin
      .from("title_translations")
      .insert({ title_id: id, locale: "en", title: "Visible?" });
  }
});
afterAll(cleanup);

describe("catalogue visibility", () => {
  it("anon sees published titles but never drafts", async () => {
    const { data } = await anon().from("titles").select("id").in("id", [draftId, publishedId]);
    expect(data?.map((r) => r.id)).toEqual([publishedId]);
  });

  it("children of drafts are hidden too (translations)", async () => {
    const { data } = await anon()
      .from("title_translations")
      .select("title_id")
      .in("title_id", [draftId, publishedId]);
    expect(data?.map((r) => r.title_id)).toEqual([publishedId]);
  });

  it("a normal signed-in user also cannot see drafts", async () => {
    const { data } = await plain.client.from("titles").select("id").eq("id", draftId);
    expect(data).toEqual([]);
  });

  it("catalogue staff can see drafts", async () => {
    const { data } = await editor.client.from("titles").select("id").eq("id", draftId);
    expect(data?.length).toBe(1);
  });

  it("titles outside their availability window are hidden", async () => {
    const future = new Date(Date.now() + 86_400_000).toISOString();
    await admin.from("titles").update({ available_from: future }).eq("id", publishedId);
    const { data } = await anon().from("titles").select("id").eq("id", publishedId);
    expect(data).toEqual([]);
    await admin.from("titles").update({ available_from: null }).eq("id", publishedId);
  });

  it("non-admins cannot write the catalogue", async () => {
    const ins = await plain.client
      .from("titles")
      .insert({ slug: "hax-0001", original_title: "x", type: "film" });
    expect(ins.error).not.toBeNull();
    const upd = await plain.client
      .from("titles")
      .update({ original_title: "hacked" })
      .eq("id", publishedId)
      .select();
    expect(upd.data ?? []).toEqual([]);
    const del = await plain.client.from("genres").insert({ slug: "hax" });
    expect(del.error).not.toBeNull();
    const anonIns = await anon()
      .from("titles")
      .insert({ slug: "hax-0002", original_title: "x", type: "film" });
    expect(anonIns.error).not.toBeNull();
  });

  it("content admins can write the catalogue", async () => {
    const r = await editor.client
      .from("titles")
      .update({ original_title: "Edited by editor" })
      .eq("id", draftId)
      .select("original_title");
    expect(r.data?.[0]?.original_title).toBe("Edited by editor");
  });

  it("search document includes translations (accent-insensitive)", async () => {
    await admin
      .from("title_translations")
      .upsert({ title_id: draftId, locale: "fr", title: "Lumière de l'espérance" });
    const { data } = await admin.from("titles").select("search_tsv").eq("id", draftId).single();
    expect(String(data?.search_tsv)).toContain("lumiere");
  });
});
