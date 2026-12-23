import { describe, expect, it } from "vitest";
import {
  buildLeaderboard,
  normalizeCaddieNumber,
  rankByPoints,
  startOfPreviousWeek,
  startOfWeek,
  type RatingCard,
} from "./ratings";

function card(caddieNumber: string, rating: RatingCard["rating"], submittedAt: string): RatingCard {
  return {
    id: `${caddieNumber}-${submittedAt}`,
    caddieNumber,
    rating,
    improvements: [],
    golferName: "Test Golfer",
    submittedAt,
  };
}

describe("normalizeCaddieNumber", () => {
  it("accepts common ways of typing a caddie number", () => {
    expect(normalizeCaddieNumber("B-38")).toBe("B-38");
    expect(normalizeCaddieNumber("b38")).toBe("B-38");
    expect(normalizeCaddieNumber(" h 3 ")).toBe("H-3");
    expect(normalizeCaddieNumber("A-060")).toBe("A-60");
  });

  it("rejects numbers that are not a real caddie class", () => {
    expect(normalizeCaddieNumber("")).toBeNull();
    expect(normalizeCaddieNumber("C-12")).toBeNull();
    expect(normalizeCaddieNumber("B-")).toBeNull();
    expect(normalizeCaddieNumber("38")).toBeNull();
  });
});

describe("startOfWeek", () => {
  it("goes back to Tuesday, when the caddie week starts", () => {
    // Monday, July 13, 2026 is the last day of the week that started Tuesday, July 7.
    expect(startOfWeek(new Date(2026, 6, 13, 15, 30))).toEqual(new Date(2026, 6, 7));
    expect(startOfWeek(new Date(2026, 6, 7, 9))).toEqual(new Date(2026, 6, 7));
    expect(startOfWeek(new Date(2026, 6, 10))).toEqual(new Date(2026, 6, 7));
  });
});

describe("startOfPreviousWeek", () => {
  it("is the Tuesday one week earlier", () => {
    expect(startOfPreviousWeek(new Date(2026, 6, 10))).toEqual(new Date(2026, 5, 30));
  });
});

describe("buildLeaderboard", () => {
  const now = new Date(2026, 6, 10, 12); // Friday, July 10, 2026 (week started Tuesday, July 7)

  it("totals points for last week, this week, and the year", () => {
    const rows = buildLeaderboard(
      [
        card("B-38", "Excellent", new Date(2026, 6, 8).toISOString()), // this week
        card("B-38", "Good", new Date(2026, 6, 6, 18).toISOString()), // Monday evening: last week
        card("B-38", "Good", new Date(2026, 5, 20).toISOString()), // earlier this year
        card("A-60", "Poor", new Date(2026, 6, 7, 8).toISOString()), // Tuesday morning: this week
        card("A-60", "Fair", new Date(2025, 7, 1).toISOString()), // last year: ignored
      ],
      now,
    );
    expect(rows).toEqual([
      { caddieNumber: "B-38", lastWeekPoints: 2, weeklyPoints: 3, yearToDatePoints: 7 },
      { caddieNumber: "A-60", lastWeekPoints: 0, weeklyPoints: -5, yearToDatePoints: -5 },
    ]);
  });

  it("is empty when there are no ratings", () => {
    expect(buildLeaderboard([], now)).toEqual([]);
  });
});

describe("rankByPoints", () => {
  it("ranks by points, shares ranks on ties, and lists ties by the better number", () => {
    const ranked = rankByPoints([
      { caddieNumber: "B-10", points: 5 },
      { caddieNumber: "A-3", points: 9 },
      { caddieNumber: "B-9", points: 5 },
      { caddieNumber: "H-2", points: 5 },
      { caddieNumber: "A-1", points: -2 },
    ]);
    expect(ranked.map((entry) => [entry.rank, entry.caddieNumber])).toEqual([
      [1, "A-3"],
      [2, "H-2"],
      [2, "B-9"],
      [2, "B-10"],
      [5, "A-1"],
    ]);
  });
});

describe("buildLeaderboard with the full roster", () => {
  it("gives unrated caddies a row with 0 points", () => {
    const rows = buildLeaderboard([], new Date(2026, 6, 10), ["B-1", "A-2"]);
    expect(rows).toEqual([
      { caddieNumber: "A-2", lastWeekPoints: 0, weeklyPoints: 0, yearToDatePoints: 0 },
      { caddieNumber: "B-1", lastWeekPoints: 0, weeklyPoints: 0, yearToDatePoints: 0 },
    ]);
  });
});

// Gaps the mutation check found (2026-11-30): each of these mistakes passed every earlier test.
describe("leaderboard edges the mutation check found", () => {
  const now = new Date(2026, 6, 16, 12); // Thursday, July 16, 2026, at noon
  const at = (date: Date) => date.toISOString();

  it("counts a rating at exactly Tuesday midnight in the new week, not the old one", () => {
    const thisTuesday = startOfWeek(now);
    const lastTuesday = startOfPreviousWeek(now);
    const [row] = buildLeaderboard([card("B-38", "Excellent", at(thisTuesday))], now);
    expect(row).toMatchObject({ weeklyPoints: 3, lastWeekPoints: 0 });
    const [lastWeekRow] = buildLeaderboard([card("B-38", "Excellent", at(lastTuesday))], now);
    expect(lastWeekRow).toMatchObject({ weeklyPoints: 0, lastWeekPoints: 3 });
    // One millisecond before last Tuesday is two weeks ago: in the year's total only.
    const [olderRow] = buildLeaderboard([card("B-38", "Excellent", at(new Date(lastTuesday.getTime() - 1)))], now);
    expect(olderRow).toMatchObject({ weeklyPoints: 0, lastWeekPoints: 0, yearToDatePoints: 3 });
  });

  it("leaves out ratings from last year and from the future", () => {
    const rows = buildLeaderboard(
      [
        card("B-38", "Excellent", at(new Date(2025, 7, 1))),
        card("B-38", "Good", at(new Date(2026, 6, 17))),
        card("B-38", "Fair", at(new Date(2026, 6, 1))),
      ],
      now,
    );
    expect(rows).toEqual([{ caddieNumber: "B-38", lastWeekPoints: 0, weeklyPoints: 0, yearToDatePoints: -2 }]);
  });

  it("puts the most points this year first, ties to the better number", () => {
    const rows = buildLeaderboard(
      [
        card("B-12", "Good", at(new Date(2026, 6, 1))),
        card("A-6", "Excellent", at(new Date(2026, 6, 1))),
        card("B-5", "Good", at(new Date(2026, 6, 1))),
      ],
      now,
      ["B-40"],
    );
    expect(rows.map((row) => row.caddieNumber)).toEqual(["A-6", "B-5", "B-12", "B-40"]);
  });
});

describe("normalizeCaddieNumber, strictly", () => {
  it("refuses anything before or after the number", () => {
    expect(normalizeCaddieNumber("xB-38")).toBeNull();
    expect(normalizeCaddieNumber("B-38x")).toBeNull();
    expect(normalizeCaddieNumber("B-3800")).toBeNull();
  });
});
