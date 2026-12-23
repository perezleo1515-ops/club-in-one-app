// Promotion rules, as Leo described them (see PLAN.md):
// - B with 150+ points -> A. The top B (most points) becomes A-1.
// - B under 150 -> stays B for a second year, ranked first among next year's B's. Missing 150 twice -> fired.
// - A or H with MORE points than the top B -> Honor. Otherwise A (A's never drop to B).
// - Within each class, more points ranks first. Ties go to whoever had the better number this year.
// - New caddies join the end of the B list in sign-up order.
// - Caddies who will be Rats (college caddies) next season leave the numbered list (see schoolYear.ts).

import { compareCaddieNumbers, type LeaderboardRow } from "./ratings";
import type { Caddie } from "./roster";
import { isRatInSummer } from "./schoolYear";

export const B_PROMOTION_POINTS = 150;

export interface SeasonCaddie {
  number: string; // this year's number, e.g. "B-6"
  name: string;
  points: number; // year-end total
  secondYearB?: boolean;
  graduationYear?: number;
}

export type PromotionChange = "promoted" | "dropped" | "stayed" | "secondYearB" | "new";

export interface NextYearCaddie {
  name: string;
  newNumber: string;
  oldNumber: string | null; // null for new caddies
  points: number | null; // null for new caddies
  change: PromotionChange;
  secondYearB: boolean;
}

export interface NextYearRoster {
  caddies: NextYearCaddie[]; // Honor, then A, then B, each in number order
  fired: SeasonCaddie[];
  becomingRats: SeasonCaddie[]; // in college by next season, so no number
  topBScore: number | null;
}

function classOf(caddie: SeasonCaddie): string {
  return caddie.number[0];
}

/** Most points first; ties go to the better class, then the better (lower) number. */
function byPointsThenCurrentRank(a: SeasonCaddie, b: SeasonCaddie): number {
  return b.points - a.points || compareCaddieNumbers(a.number, b.number);
}

function assignNumbers(
  classLetter: "H" | "A" | "B",
  caddies: SeasonCaddie[],
  changeFor: (caddie: SeasonCaddie) => PromotionChange,
): NextYearCaddie[] {
  return caddies.map((caddie, index) => ({
    name: caddie.name,
    newNumber: `${classLetter}-${index + 1}`,
    oldNumber: caddie.number,
    points: caddie.points,
    change: changeFor(caddie),
    secondYearB: classLetter === "B",
  }));
}

/** The summer after this one, which promotions decide the numbers for. */
export function nextSeasonYear(now: Date): number {
  return now.getFullYear() + 1;
}

/**
 * Works out next year's roster from this year's year-end points and the new sign-ups. When `nextSeason` is given,
 * caddies who will be Rats that summer leave the numbered list.
 */
export function computeNextYear(
  thisYear: SeasonCaddie[],
  newSignups: string[] = [],
  nextSeason?: number,
): NextYearRoster {
  const willBeRat = (caddie: SeasonCaddie) =>
    nextSeason !== undefined && isRatInSummer(caddie.graduationYear, nextSeason);
  const becomingRats = thisYear.filter(willBeRat);
  const ranked = thisYear.filter((caddie) => !willBeRat(caddie)).sort(byPointsThenCurrentRank);
  const bCaddies = ranked.filter((caddie) => classOf(caddie) === "B");
  const topB = bCaddies[0] as SeasonCaddie | undefined;
  const topBScore = topB ? topB.points : null;
  const beatsTopB = (caddie: SeasonCaddie) => topBScore === null || caddie.points > topBScore;

  const promotedBs = bCaddies.filter((caddie) => caddie.points >= B_PROMOTION_POINTS);
  const missedBs = bCaddies.filter((caddie) => caddie.points < B_PROMOTION_POINTS);
  const returningBs = missedBs.filter((caddie) => !caddie.secondYearB);
  const fired = missedBs.filter((caddie) => caddie.secondYearB);

  const upperClass = ranked.filter((caddie) => classOf(caddie) !== "B");
  const nextHonors = upperClass.filter(beatsTopB);
  const stayingA = upperClass.filter((caddie) => !beatsTopB(caddie));

  // The top B is always A-1 (if they reached 150). Everyone else in A is ranked by points.
  const firstA = topB && promotedBs.includes(topB) ? [topB] : [];
  const restOfA = [...promotedBs.filter((caddie) => caddie !== topB), ...stayingA].sort(byPointsThenCurrentRank);

  const honors = assignNumbers("H", nextHonors, (caddie) => (classOf(caddie) === "A" ? "promoted" : "stayed"));
  const aCaddies = assignNumbers("A", [...firstA, ...restOfA], (caddie) => {
    const currentClass = classOf(caddie);
    return currentClass === "B" ? "promoted" : currentClass === "H" ? "dropped" : "stayed";
  });
  const returningBList = assignNumbers("B", returningBs, () => "secondYearB");
  const newBList: NextYearCaddie[] = newSignups.map((name, index) => ({
    name,
    newNumber: `B-${returningBs.length + index + 1}`,
    oldNumber: null,
    points: null,
    change: "new",
    secondYearB: false,
  }));

  return { caddies: [...honors, ...aCaddies, ...returningBList, ...newBList], fired, becomingRats, topBScore };
}

/** What the "Next year" column shows for a caddie who will be a Rat. */
export const RAT_NEXT_YEAR = "Rat";

/**
 * Each caddie's projected number for next year if the season ended today, keyed by this year's number, or
 * "Rat" for caddies who will be in college. Caddies missing from the map wouldn't return (second-year B caddies
 * under the points needed).
 */
export function projectedNumbers(rows: LeaderboardRow[], caddies: Caddie[], now = new Date()): Map<string, string> {
  const pointsByNumber = new Map(rows.map((row) => [row.caddieNumber, row.yearToDatePoints]));
  const nextYear = computeNextYear(
    caddies.map((caddie) => ({ ...caddie, points: pointsByNumber.get(caddie.number) ?? 0 })),
    [],
    nextSeasonYear(now),
  );
  return new Map([
    ...nextYear.caddies.flatMap((caddie) => (caddie.oldNumber ? [[caddie.oldNumber, caddie.newNumber] as const] : [])),
    ...nextYear.becomingRats.map((caddie) => [caddie.number, RAT_NEXT_YEAR] as const),
  ]);
}
