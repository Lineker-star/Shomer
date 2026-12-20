import { describe, expect, it } from "vitest";
import { BRAND } from "./brand";

describe("brand", () => {
  it("is named Shomer", () => {
    expect(BRAND.name).toBe("Shomer");
  });
});
