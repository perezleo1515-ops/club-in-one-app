// The pace tracker: the club's 4 hours split by par, and one quiet line on the scorecard (Leo, 2026-11-30).
import { describe, expect, it } from "vitest";
import { describePace, formatDuration, paceOf, targetMinutes } from "./pace";

const start = "2026-07-16T12:00:00.000Z";
const minutesIn = (minutes: number) => new Date(Date.parse(start) + minutes * 60_000).toISOString();
// Blue then White, men's pars: 36 + 35 = 71.
const blueThenWhite = [4, 4, 4, 3, 5, 3, 5, 4, 4, 5, 3, 4, 4, 4, 3, 4, 4, 4];

describe("pace targets", () => {
  it("splits 4 hours over 18 holes by par, so a par 5 gets more time than a par 3", () => {
    const targets = targetMinutes(blueThenWhite);
    expect(targets.reduce((sum, minutes) => sum + minutes, 0)).toBeCloseTo(240);
    expect(targets[4]).toBeCloseTo((240 * 5) / 71); // par 5: about 16.9 minutes
    expect(targets[3]).toBeCloseTo((240 * 3) / 71); // par 3: about 10.1 minutes
  });

  it("gives a 9-hole round 2 hours", () => {
    expect(targetMinutes(blueThenWhite.slice(0, 9)).reduce((sum, minutes) => sum + minutes, 0)).toBeCloseTo(120);
  });
});

describe("pace", () => {
  const pars = blueThenWhite.slice(0, 9); // par 36: 120 minutes, so par 4 holes get 13⅓ minutes
  const after = (...finished: (number | null)[]) =>
    paceOf({ startedAt: start, holeFinishedAt: finished.map((m) => (m === null ? null : minutesIn(m))), pars });

  it("says nothing until the first hole is done", () => {
    expect(after(null, null)).toEqual({ kind: "none" });
    expect(describePace(after())).toBe("");
  });

  it("is on pace within 3 minutes either way", () => {
    expect(describePace(after(13))).toBe("On pace");
    expect(describePace(after(16))).toBe("On pace");
    expect(describePace(after(10))).toBe("On pace");
  });

  it("counts minutes ahead or behind at the latest finished hole", () => {
    expect(describePace(after(20))).toBe("7 min behind");
    expect(describePace(after(8))).toBe("5 min ahead");
    // Two par 4s should take 26⅔ minutes; done at 33 is 6 behind.
    expect(describePace(after(14, 33))).toBe("6 min behind");
    // A hole skipped and scored later doesn't hide the latest one.
    expect(describePace(after(14, null, 30))).toBe("10 min ahead");
  });

  it("says nothing for a round left open far too long", () => {
    expect(after(9 * 60)).toEqual({ kind: "none" });
  });
});

describe("how long a round took", () => {
  it("reads like 3 h 52 min", () => {
    expect(formatDuration(start, minutesIn(232))).toBe("3 h 52 min");
    expect(formatDuration(start, minutesIn(45))).toBe("45 min");
  });
});
