import { describe, expect, it } from "vitest";
import { isSameFirstName, NICKNAME_GROUPS, nicknamesFor } from "./nicknames";

describe("nicknames", () => {
  it("works in both directions", () => {
    expect(isSameFirstName("bella", "isabella")).toBe(true);
    expect(isSameFirstName("isabella", "bella")).toBe(true);
    expect(nicknamesFor("tony")).toContain("anthony");
  });

  it("does not link two names just because they share a nickname", () => {
    // "chris" is short for both, but Christopher and Christian are different names.
    expect(isSameFirstName("christopher", "christian")).toBe(false);
  });

  it("does not treat Ella as a nickname for Isabella (Leo found it more noise than help)", () => {
    expect(isSameFirstName("isabella", "ella")).toBe(false);
  });

  it("only uses lowercase single words, which is how the search compares names", () => {
    const badNames = NICKNAME_GROUPS.flat().filter((name) => !/^[a-z]+$/.test(name));
    expect(badNames).toEqual([]);
  });
});
