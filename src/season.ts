import type { Account } from "./accounts";
import { computeNextYear, nextSeasonYear, type NextYearRoster } from "./promotions";
import type { LeaderboardRow } from "./ratings";
import type { Caddie } from "./roster";

// Ending the season applies the promotion preview: every caddie moves to next year's number, and everything in the
// app filed under a number moves with them. Ratings stay filed under the number they were given (they're history),
// so points, the leaderboard, and promotions count only ratings since the current season began: a caddie never
// inherits someone else's points. Leo's choices (2026-11-30): the leaderboard starts fresh at zero, fired caddies
// lose access, and caddies heading to college become Rats automatically.

export interface SeasonInfo {
  number: number; // 0 until the first season is ended in the app
  startedAt: string | null; // ISO time the current season began, or null for "since the app started"
}

export const FIRST_SEASON: SeasonInfo = { number: 0, startedAt: null };

/** Ratings in the current season: submitted on or after the moment it began. */
export function isThisSeason(submittedAt: string, season: SeasonInfo): boolean {
  return season.startedAt === null || submittedAt >= season.startedAt;
}

export interface AccountChange {
  uid: string;
  name: string;
  role: "caddie" | "rat" | "declined";
  caddieNumber?: string; // the new number, for caddies staying on the numbered list
}

export interface EndOfSeasonPlan {
  nextYear: NextYearRoster;
  /** Next season's numbered roster, each caddie under their new number. */
  caddies: Caddie[];
  /** Old numbers no one holds next season: retired so they don't show up on the roster. */
  retiredNumbers: string[];
  /** This season's number -> next season's number, or null for caddies leaving the numbered list. */
  renumbering: Record<string, string | null>;
  /** Accounts linked to a caddie number, and what happens to each. */
  accountChanges: AccountChange[];
}

/**
 * Works out everything ending the season will change, from this season's roster and points and the accounts. It
 * changes nothing itself, so the caddie master can review it first.
 */
export function planEndOfSeason(
  allCaddies: Caddie[],
  leaderboard: LeaderboardRow[],
  accounts: Account[],
  now: Date,
): EndOfSeasonPlan {
  const current = allCaddies.filter((caddie) => !caddie.removed);
  const byNumber = new Map(current.map((caddie) => [caddie.number, caddie]));
  const points = new Map(leaderboard.map((row) => [row.caddieNumber, row.yearToDatePoints]));
  const nextYear = computeNextYear(
    current.map((caddie) => ({ ...caddie, points: points.get(caddie.number) ?? 0 })),
    [],
    nextSeasonYear(now),
  );

  const renumbering: Record<string, string | null> = {};
  const caddies: Caddie[] = nextYear.caddies.map((next) => {
    const old = next.oldNumber ? byNumber.get(next.oldNumber) : undefined;
    if (next.oldNumber) {
      renumbering[next.oldNumber] = next.newNumber;
    }
    return {
      number: next.newNumber,
      name: next.name,
      graduationYear: old?.graduationYear,
      secondYearB: next.secondYearB || undefined,
      hasAccount: old?.hasAccount,
    };
  });
  [...nextYear.fired, ...nextYear.becomingRats].forEach((caddie) => (renumbering[caddie.number] = null));

  const newNumbers = new Set(caddies.map((caddie) => caddie.number));
  const retiredNumbers = allCaddies
    .map((caddie) => caddie.number)
    .filter((number) => !newNumbers.has(number))
    .sort();

  const fired = new Set(nextYear.fired.map((caddie) => caddie.number));
  const becomingRats = new Set(nextYear.becomingRats.map((caddie) => caddie.number));
  const accountChanges: AccountChange[] = accounts
    .filter((account) => account.role === "caddie" && account.caddieNumber)
    .map((account): AccountChange => {
      const oldNumber = account.caddieNumber!;
      // A caddie removed during the season (or anyone linked to a number no one holds) loses access: next season
      // their old number may belong to someone else.
      if (fired.has(oldNumber) || !(oldNumber in renumbering)) {
        return { uid: account.uid, name: account.name, role: "declined" };
      }
      if (becomingRats.has(oldNumber)) {
        return { uid: account.uid, name: account.name, role: "rat" };
      }
      return { uid: account.uid, name: account.name, role: "caddie", caddieNumber: renumbering[oldNumber]! };
    });

  return { nextYear, caddies, retiredNumbers, renumbering, accountChanges };
}

/**
 * A member's favorites after one or more seasons ended: each favorite follows its caddie to their new number, and
 * caddies who left the numbered list drop off. Rats ("rat:" favorites) have no number and stay as they are.
 */
export function followFavorites(favorites: string[], renumberings: Record<string, string | null>[]): string[] {
  return favorites.flatMap((favorite) => {
    let number: string | null = favorite;
    for (const renumbering of renumberings) {
      if (number === null || number.startsWith("rat:")) {
        break;
      }
      // A number missing from the renumbering belonged to a caddie already removed, so it drops off too: next season
      // that number may belong to someone else.
      number = number in renumbering ? renumbering[number] : null;
    }
    return number === null ? [] : [number];
  });
}
