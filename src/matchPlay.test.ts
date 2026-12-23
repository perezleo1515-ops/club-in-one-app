// One-on-one match play with handicaps (Leo, 2026-11-30).
import { describe, expect, it } from "vitest";
import {
  describeMatch,
  formatHandicap,
  holeResults,
  matchStatus,
  parseHandicap,
  strokesByHole,
  strokesGiven,
  type HoleResult,
} from "./matchPlay";

const names: [string, string] = ["Pat", "Sam"];
const status = (results: HoleResult[]) => describeMatch(matchStatus(results), names);
const W = "member" as const;
const L = "opponent" as const;
const H = "halved" as const;

describe("strokes", () => {
  it("gives the higher handicap the difference, on the hardest holes first", () => {
    // Blue then White, men's handicaps.
    const handicaps = [3, 13, 5, 15, 11, 9, 17, 7, 1, 12, 18, 8, 6, 2, 16, 10, 14, 4];
    expect(strokesGiven([8, 14], 18)).toBe(6);
    const strokes = strokesByHole(handicaps, 6);
    // Holes with handicaps 1 to 6 get one stroke each.
    expect(handicaps.filter((_, index) => strokes[index] === 1).sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(strokes.reduce((sum, n) => sum + n, 0)).toBe(6);
  });

  it("gives a second stroke on the hardest holes once every hole has one", () => {
    const strokes = strokesByHole([3, 1, 2], 4);
    expect(strokes).toEqual([1, 2, 1]);
  });

  it("gives half the difference, rounded, over 9 holes", () => {
    expect(strokesGiven([8, 14], 9)).toBe(3);
    expect(strokesGiven([10, 3], 9)).toBe(4); // 3.5 rounds up
    expect(strokesGiven([12, 12], 18)).toBe(0);
  });
});

describe("hole results on net scores", () => {
  it("takes each player's strokes off before comparing", () => {
    // Hole 1: Pat 4, Sam 5 with a stroke = 4: halved. Hole 2: Pat 4, Sam 5: Pat. Hole 3: not both scored.
    const one = (scores: (number | null)[], strokes: number[]) => [{ scores, strokes }];
    expect(holeResults(one([4, 4, 5], [0, 0, 0]), one([5, 5, null], [1, 0, 0]))).toEqual([H, W, null]);
    expect(holeResults(one([6], [1]), one([5], [0]))).toEqual([H]);
    expect(holeResults(one([7], [1]), one([5], [0]))).toEqual([L]);
  });

  it("counts each team's better net score in best ball", () => {
    // Hole 1: Pat 5, Lee 4 (team 4) vs Sam 4, Kim 6 with a stroke (team 4): halved.
    // Hole 2: Pat 6, Lee 5 with a stroke (team 4) vs Sam 5, Kim 5: Pat & Lee.
    // Hole 3: Kim hasn't scored, so the hole isn't decided yet.
    const pat = { scores: [5, 6, 4], strokes: [0, 0, 0] };
    const lee = { scores: [4, 5, 4], strokes: [0, 1, 0] };
    const sam = { scores: [4, 5, 4], strokes: [0, 0, 0] };
    const kim = { scores: [6, 5, null], strokes: [1, 0, 0] };
    expect(holeResults([pat, lee], [sam, kim])).toEqual([H, W, null]);
  });
});

describe("the match in golf's words", () => {
  const unplayed = (n: number): HoleResult[] => Array(n).fill(null);

  it("tracks who's up with how many to play", () => {
    expect(status(unplayed(18))).toBe("All square with 18 to play");
    expect(status([W, W, L, ...unplayed(15)])).toBe("Pat 1 up with 15 to play");
    expect(status([L, L, ...unplayed(16)])).toBe("Sam 2 up with 16 to play");
  });

  it("says dormie when the leader can't lose", () => {
    expect(status([...Array(15).fill(H), null, null, null] as HoleResult[])).toBe("All square with 3 to play");
    expect(status([...Array(12).fill(H), W, W, W, null, null, null] as HoleResult[])).toBe("Pat dormie 3");
  });

  it("ends the match once the lead is more than the holes left, and ignores holes scored after", () => {
    const wonThreeAndTwo = [...Array(13).fill(H), W, W, W, null, null] as HoleResult[];
    expect(status(wonThreeAndTwo)).toBe("Pat wins 3 & 2");
    // The last two holes are scored anyway, and Sam wins both: the match was already over.
    expect(status([...wonThreeAndTwo.slice(0, 16), L, L])).toBe("Pat wins 3 & 2");
  });

  it("finishes up or halved on the last hole", () => {
    expect(status([...Array(17).fill(H), L] as HoleResult[])).toBe("Sam wins 1 up");
    expect(status(Array(18).fill(H) as HoleResult[])).toBe("Match halved");
  });
});

describe("plus handicaps", () => {
  it("reads +2 as better than scratch, and gives a 10 twelve strokes against it", () => {
    expect(parseHandicap("+2")).toBe(-2);
    expect(parseHandicap(" + 3 ")).toBe(-3);
    expect(parseHandicap("12")).toBe(12);
    expect(parseHandicap("0")).toBe(0);
    expect(strokesGiven([-2, 10], 18)).toBe(12);
    expect(formatHandicap(-2)).toBe("+2");
    expect(formatHandicap(12)).toBe("12");
  });

  it("refuses what golfers don't write, and handicaps out of range", () => {
    expect(parseHandicap("-2")).toBeNull();
    expect(parseHandicap("+11")).toBeNull();
    expect(parseHandicap("55")).toBeNull();
    expect(parseHandicap("7.5")).toBeNull();
    expect(parseHandicap("")).toBeNull();
    expect(parseHandicap("ten")).toBeNull();
  });
});
