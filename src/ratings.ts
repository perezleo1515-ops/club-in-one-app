export const RATING_POINTS = {
  Excellent: 3,
  Good: 2,
  Fair: -2,
  Poor: -5,
} as const;

export type RatingLevel = keyof typeof RATING_POINTS;

export const RATING_LEVELS = Object.keys(RATING_POINTS) as RatingLevel[];

// The "Caddy needs instruction in" boxes, in the same order as the paper card: left column, then right column.
export const IMPROVEMENT_AREAS = [
  "Replacing divots",
  "Raking traps",
  "Locating ball",
  "Taking flag",
  "Cleaning ball",
  "Cleaning clubs",
  "Courtesy",
  "Talking",
  "Lagging",
  "Swinging clubs",
  "Appearance",
  "Attentiveness",
] as const;

export type ImprovementArea = (typeof IMPROVEMENT_AREAS)[number];

export interface RatingCard {
  id: string;
  caddieNumber: string;
  rating: RatingLevel;
  improvements: ImprovementArea[];
  golferName: string;
  golferUid?: string; // the account that submitted it (missing on ratings from before sign-in)
  submittedAt: string; // ISO timestamp
  edited?: boolean; // the caddie master changed it after it was submitted
}

/** The parts of a rating the caddie master can change. */
export type RatingContents = Pick<RatingCard, "caddieNumber" | "rating" | "improvements" | "golferName">;

export function contentsOf(card: RatingContents): RatingContents {
  return {
    caddieNumber: card.caddieNumber,
    rating: card.rating,
    improvements: card.improvements,
    golferName: card.golferName,
  };
}

/** One entry in the caddie master's change history: a paper card entered, a rating edited, or one deleted. */
export interface RatingChange {
  id: string;
  ratingId: string;
  kind: "added" | "edited" | "deleted";
  at: string; // ISO timestamp
  byName: string; // who made the change
  reason: string;
  before: RatingContents | null; // null for "added"
  after: RatingContents | null; // null for "deleted"
}

/** What an edit changed, in words: "Rating: Good → Poor". `caddieLabel` turns a number into "B-38 Ella Hilton". */
export function describeEdit(
  before: RatingContents,
  after: RatingContents,
  caddieLabel: (caddieNumber: string) => string,
): string[] {
  const boxes = (card: RatingContents) => (card.improvements.length ? card.improvements.join(", ") : "none");
  const differences: string[] = [];
  if (before.caddieNumber !== after.caddieNumber) {
    differences.push(`Caddie: ${caddieLabel(before.caddieNumber)} → ${caddieLabel(after.caddieNumber)}`);
  }
  if (before.rating !== after.rating) {
    differences.push(`Rating: ${before.rating} → ${after.rating}`);
  }
  if (boxes(before) !== boxes(after)) {
    differences.push(`Needs instruction in: ${boxes(before)} → ${boxes(after)}`);
  }
  if (before.golferName !== after.golferName) {
    differences.push(`Member: ${before.golferName} → ${after.golferName}`);
  }
  return differences;
}

export interface LeaderboardRow {
  caddieNumber: string;
  lastWeekPoints: number;
  weeklyPoints: number;
  yearToDatePoints: number;
}

// B = first year, A = second year, H = Honor (third year).
const CADDIE_NUMBER_PATTERN = /^([ABH])\s*-?\s*(\d{1,3})$/i;

/** Returns the caddie number in standard form (e.g. "b38" -> "B-38"), or null if it is not valid. */
export function normalizeCaddieNumber(input: string): string | null {
  const match = CADDIE_NUMBER_PATTERN.exec(input.trim());
  if (!match) {
    return null;
  }
  return `${match[1].toUpperCase()}-${Number(match[2])}`;
}

const TUESDAY = 2; // Date.getDay() numbering: Sunday = 0

/** The start of the caddie week (Tuesday, 00:00 local time) containing the given date. */
export function startOfWeek(date: Date): Date {
  const start = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const daysSinceTuesday = (start.getDay() - TUESDAY + 7) % 7;
  start.setDate(start.getDate() - daysSinceTuesday);
  return start;
}

/** The start of the caddie week before the one containing the given date. */
export function startOfPreviousWeek(date: Date): Date {
  const start = startOfWeek(date);
  start.setDate(start.getDate() - 7);
  return start;
}

const CLASS_RANK: Record<string, number> = { H: 0, A: 1, B: 2 };

/** Orders caddie numbers from best to worst: Honor, then A, then B, then lower number first (A-9 before A-10). */
export function compareCaddieNumbers(a: string, b: string): number {
  return CLASS_RANK[a[0]] - CLASS_RANK[b[0]] || Number(a.slice(2)) - Number(b.slice(2));
}

export interface RankedEntry {
  caddieNumber: string;
  points: number;
  rank: number; // caddies with equal points share a rank
}

/** Ranks caddies by points, most first. Ties share a rank and are listed by the better caddie number. */
export function rankByPoints(entries: { caddieNumber: string; points: number }[]): RankedEntry[] {
  const sorted = [...entries].sort(
    (a, b) => b.points - a.points || compareCaddieNumbers(a.caddieNumber, b.caddieNumber),
  );
  return sorted.map((entry) => ({
    ...entry,
    rank: 1 + sorted.filter((other) => other.points > entry.points).length,
  }));
}

/**
 * Totals each caddie's points for last week, this week, and the current year, highest year-to-date first.
 * Every number in `allCaddieNumbers` gets a row, with 0 points if they have no ratings.
 */
export function buildLeaderboard(cards: RatingCard[], now: Date, allCaddieNumbers: string[] = []): LeaderboardRow[] {
  const weekStart = startOfWeek(now);
  const lastWeekStart = startOfPreviousWeek(now);
  const rowsByCaddie = new Map<string, LeaderboardRow>(
    allCaddieNumbers.map((caddieNumber) => [
      caddieNumber,
      { caddieNumber, lastWeekPoints: 0, weeklyPoints: 0, yearToDatePoints: 0 },
    ]),
  );

  for (const card of cards) {
    const submitted = new Date(card.submittedAt);
    if (submitted.getFullYear() !== now.getFullYear() || submitted > now) {
      continue;
    }
    const row = rowsByCaddie.get(card.caddieNumber) ?? {
      caddieNumber: card.caddieNumber,
      lastWeekPoints: 0,
      weeklyPoints: 0,
      yearToDatePoints: 0,
    };
    const points = RATING_POINTS[card.rating];
    row.yearToDatePoints += points;
    if (submitted >= weekStart) {
      row.weeklyPoints += points;
    } else if (submitted >= lastWeekStart) {
      row.lastWeekPoints += points;
    }
    rowsByCaddie.set(card.caddieNumber, row);
  }

  return [...rowsByCaddie.values()].sort(
    (a, b) => b.yearToDatePoints - a.yearToDatePoints || compareCaddieNumbers(a.caddieNumber, b.caddieNumber),
  );
}
