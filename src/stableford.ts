// Stableford (Leo, 2026-11-30: the next most popular games, "with their standard rules"). Everyone plays for
// themselves on net scores: points on each hole for the net score against par, 0 for a double bogey or worse, 1 for a
// bogey, 2 for par, 3 for birdie, 4 for eagle, 5 for albatross. Each player gets their full handicap in strokes on the
// hardest holes (half over 9 holes); a plus handicap gives strokes back on the easiest holes. Most points wins.
import { strokesByHole, strokesGiven } from "./matchPlay";

export interface Stableford {
  handicaps: number[]; // one per player, in the round's player order; plus handicaps are negative
}

/** A player's strokes on each hole: their handicap's worth on the hardest holes, or given back on the easiest. */
export function handicapStrokes(holeHandicaps: (number | undefined)[], handicap: number): number[] {
  const count = strokesGiven([0, Math.abs(handicap)], holeHandicaps.length);
  if (handicap >= 0) {
    return strokesByHole(holeHandicaps, count);
  }
  // A plus handicap adds strokes, easiest hole first: the hole handicaps turned upside down.
  const easiestFirst = holeHandicaps.map((handicapNumber) =>
    handicapNumber === undefined ? undefined : -handicapNumber,
  );
  return strokesByHole(easiestFirst, count).map((strokes) => -strokes);
}

/** Points for one hole, or null until it's scored. */
export function stablefordPoints(score: number | null, par: number | undefined, strokes: number): number | null {
  if (score === null || par === undefined) {
    return null;
  }
  return Math.max(0, 2 + par - (score - strokes));
}

/** "Pat 14 · Sam 12 · Lee 9", most points first. */
export function describeStableford(totals: number[], names: string[]): string {
  return names
    .map((name, index) => ({ name, points: totals[index] }))
    .sort((a, b) => b.points - a.points)
    .map(({ name, points }) => `${name} ${points}`)
    .join(" · ");
}
