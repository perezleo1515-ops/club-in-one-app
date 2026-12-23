// Stableford, standard rules (Leo, 2026-11-30).
import { describe, expect, it } from "vitest";
import { describeStableford, handicapStrokes, stablefordPoints } from "./stableford";

describe("Stableford points", () => {
  it("scores the net score against par: 0, 1, 2, 3, 4, 5", () => {
    expect(stablefordPoints(6, 4, 0)).toBe(0); // double bogey
    expect(stablefordPoints(7, 4, 0)).toBe(0); // worse is still 0
    expect(stablefordPoints(5, 4, 0)).toBe(1); // bogey
    expect(stablefordPoints(4, 4, 0)).toBe(2); // par
    expect(stablefordPoints(3, 4, 0)).toBe(3); // birdie
    expect(stablefordPoints(3, 5, 0)).toBe(4); // eagle
    expect(stablefordPoints(2, 5, 0)).toBe(5); // albatross
  });

  it("takes a handicap stroke off first: a 5 on a par 4 with a stroke is a net par", () => {
    expect(stablefordPoints(5, 4, 1)).toBe(2);
    expect(stablefordPoints(6, 4, 2)).toBe(2);
    expect(stablefordPoints(null, 4, 1)).toBeNull();
  });
});

describe("handicap strokes", () => {
  const blue = [3, 13, 5, 15, 11, 9, 17, 7, 1]; // the Blue nine's men's handicaps, played first

  it("gives the full handicap over 18 and half over 9, hardest holes first", () => {
    // A 10 over 9 holes: 5 strokes, on handicaps 1, 3, 5, 7, 9.
    const strokes = handicapStrokes(blue, 10);
    expect(blue.filter((_, i) => strokes[i] === 1).sort((a, b) => a - b)).toEqual([1, 3, 5, 7, 9]);
    expect(strokes.reduce((sum, n) => sum + n, 0)).toBe(5);
  });

  it("gives strokes back on the easiest holes for a plus handicap", () => {
    // +4 over 9 holes: 2 strokes added, on the easiest holes (handicaps 17 and 15).
    const strokes = handicapStrokes(blue, -4);
    expect(blue.filter((_, i) => strokes[i] === -1).sort((a, b) => a - b)).toEqual([15, 17]);
    expect(stablefordPoints(4, 4, -1)).toBe(1); // a gross par is a net bogey
  });
});

describe("the standings", () => {
  it("lists the most points first", () => {
    expect(describeStableford([12, 14, 9], ["Pat", "Sam", "Lee"])).toBe("Sam 14 · Pat 12 · Lee 9");
  });
});
