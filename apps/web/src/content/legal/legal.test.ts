import { describe, expect, it } from "vitest";
import type { LegalSlug } from "@/lib/browse";
import { ar } from "./ar";
import { en } from "./en";
import { fr } from "./fr";

const shape = (d: typeof en) =>
  (Object.keys(en) as LegalSlug[]).map((s) => [
    s,
    d[s].sections.map((x) => [x.p?.length ?? 0, x.li?.length ?? 0]),
  ]);

describe("legal drafts", () => {
  it("French and Arabic have the same sections, paragraphs and points as English", () => {
    expect(shape(fr)).toEqual(shape(en));
    expect(shape(ar)).toEqual(shape(en));
  });
  it("gives no invented contact details", () => {
    for (const d of [en, fr, ar]) expect(JSON.stringify(d)).not.toMatch(/@|\+\d{6,}/);
  });
});
