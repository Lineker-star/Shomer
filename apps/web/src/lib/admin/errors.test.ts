import { describe, expect, it } from "vitest";
import { errorCode } from "./errors";

describe("errorCode", () => {
  it("maps guard names to codes", () => {
    expect(errorCode("RIGHTS_NOT_APPROVED", "P0001")).toBe("RIGHTS_NOT_APPROVED");
    expect(errorCode("DUAL_CONTROL_VIOLATION", "P0001")).toBe("DUAL_CONTROL_VIOLATION");
  });
  it("maps unique violations and permission errors", () => {
    expect(errorCode("duplicate key", "23505")).toBe("slugTaken");
    expect(errorCode("denied", "42501")).toBe("NOT_AUTHORISED");
  });
  it("falls back to generic without leaking the message", () => {
    expect(errorCode("select * from secret", "XX000")).toBe("generic");
  });
});
