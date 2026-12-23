import { compareCaddieNumbers } from "./ratings";
import { ratIdFromKey } from "./roster";

// Loop assignment: the caddie master's day. He takes roll call, then sends caddies out with groups through the day,
// about an hour and a half before each tee time. Priority goes by the most points the week before; a caddie back
// from a loop rejoins at the back of the line (Leo, 2026-11-30). The app suggests who's next, and the caddie master
// decides, since giving the top caddies a mix of the best loops and early ones is his judgment.

export type CaddieDayStatus = "available" | "out";

/** One caddie's day: checked in at roll call (or late), and how their loops are going. */
export interface RollCallEntry {
  caddieKey: string; // the caddie's number, or "rat:" and the Rat's id
  caddieName: string;
  checkedInAt: string; // ISO time
  status: CaddieDayStatus;
  loops: number; // loops started today
  returnedAt: string | null; // ISO time they came back from their latest loop
}

export interface LoopAssignment {
  caddieKey: string;
  caddieName: string;
  double: boolean; // carrying two bags
}

export interface LoopGroup {
  id: string;
  date: string; // "YYYY-MM-DD"
  time: string; // "HH:MM", the approximate tee time
  memberName: string; // whose group, as the caddie master knows it
  caddiesNeeded: number; // 1 to 4
  assignments: LoopAssignment[];
  createdAt: string;
}

export const MAX_CADDIES_PER_GROUP = 4;

/** Rats have no number or points, so they're listed after the numbered caddies. */
export function isRatKey(caddieKey: string): boolean {
  return ratIdFromKey(caddieKey) !== undefined;
}

/**
 * Who's next, in order: caddies who haven't been out today, by last week's points (ties to the better number), then
 * caddies back from a loop, in the order they came back. Rats come after numbered caddies in each part. Caddies out
 * on a loop aren't listed.
 */
export function upNext(rollCall: RollCallEntry[], lastWeekPoints: Map<string, number>): RollCallEntry[] {
  const points = (entry: RollCallEntry) => lastWeekPoints.get(entry.caddieKey) ?? 0;
  const byPriority = (a: RollCallEntry, b: RollCallEntry) =>
    Number(isRatKey(a.caddieKey)) - Number(isRatKey(b.caddieKey)) ||
    points(b) - points(a) ||
    (isRatKey(a.caddieKey) ? a.caddieName.localeCompare(b.caddieName) : compareCaddieNumbers(a.caddieKey, b.caddieKey));
  const available = rollCall.filter((entry) => entry.status === "available");
  const fresh = available.filter((entry) => entry.loops === 0).sort(byPriority);
  const back = available
    .filter((entry) => entry.loops > 0)
    .sort((a, b) => (a.returnedAt ?? "").localeCompare(b.returnedAt ?? "") || byPriority(a, b));
  return [...fresh, ...back];
}

/** How many more caddies a group needs. */
export function caddiesStillNeeded(group: LoopGroup): number {
  return Math.max(0, group.caddiesNeeded - group.assignments.length);
}

/** Groups in tee-time order. */
export function byTeeTime(a: LoopGroup, b: LoopGroup): number {
  return a.time.localeCompare(b.time) || a.createdAt.localeCompare(b.createdAt);
}

/** The group a caddie is with today, if they're out (their latest assignment). */
export function currentGroupFor(caddieKey: string, groups: LoopGroup[]): LoopGroup | undefined {
  return [...groups]
    .sort(byTeeTime)
    .reverse()
    .find((group) => group.assignments.some((assignment) => assignment.caddieKey === caddieKey));
}
