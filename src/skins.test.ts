// Skins, standard rules (Leo, 2026-11-30).
import { describe, expect, it } from "vitest";
import { describeSkins, skinsResult } from "./skins";

const names = ["Pat", "Sam", "Lee"];

describe("skins", () => {
  it("gives each hole's skin to the lowest score, if nobody ties it", () => {
    // Hole 1: Pat 4 alone. Hole 2: Sam 3 alone.
    const result = skinsResult([
      [4, 5],
      [5, 3],
      [5, 4],
    ]);
    expect(result.won).toEqual([1, 1, 0]);
    expect(result.holes).toEqual([
      { winner: 0, worth: 1 },
      { winner: 1, worth: 1 },
    ]);
  });

  it("carries a tied skin to the next hole, and the next winner takes them all", () => {
    // Holes 1 and 2 tied for low (Pat and Sam 4, then Sam and Lee 3); Lee wins hole 3 alone: 3 skins.
    const result = skinsResult([
      [4, 4, 5],
      [4, 3, 5],
      [5, 3, 4],
    ]);
    expect(result.won).toEqual([0, 0, 3]);
    expect(result.holes.map((hole) => hole?.worth)).toEqual([1, 2, 3]);
    expect(result.carrying).toBe(0);
  });

  it("counts a tie for low as a carry even when someone else scored higher", () => {
    const result = skinsResult([[4], [4], [6]]);
    expect(result.holes[0]).toEqual({ winner: null, worth: 1 });
    expect(result.carrying).toBe(1);
  });

  it("stops at a hole someone hasn't scored, so carry-overs settle in order", () => {
    const result = skinsResult([
      [4, null, 3],
      [5, 4, 5],
      [5, 4, 5],
    ]);
    expect(result.won).toEqual([1, 0, 0]);
    expect(result.holes).toEqual([{ winner: 0, worth: 1 }, null, null]);
  });

  it("says who has how many, and what's carrying or left unclaimed", () => {
    const result = skinsResult([
      [4, 4],
      [5, 4],
      [5, 4],
    ]);
    expect(describeSkins(result, names, false)).toBe("Pat 1 · 1 carrying");
    expect(describeSkins(result, names, true)).toBe("Pat 1 · 1 unclaimed");
    expect(describeSkins(skinsResult([[null], [null], [null]]), names, false)).toBe("No skins won yet");
  });
});
