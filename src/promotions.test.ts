import { describe, expect, it } from "vitest";
import { computeNextYear, type SeasonCaddie } from "./promotions";

function caddie(number: string, points: number, secondYearB = false): SeasonCaddie {
  return { number, name: `Caddie ${number}`, points, secondYearB };
}

/** Maps each caddie's new number to their old number (or name, for new caddies). */
function newToOld(thisYear: SeasonCaddie[], signups: string[] = []) {
  const result = computeNextYear(thisYear, signups);
  return Object.fromEntries(result.caddies.map((c) => [c.newNumber, c.oldNumber ?? c.name]));
}

describe("computeNextYear", () => {
  it("matches Leo's example scenario exactly", () => {
    const thisYear = [
      caddie("B-6", 180),
      caddie("B-27", 165),
      caddie("B-30", 140),
      caddie("B-5", 130),
      caddie("A-3", 190),
      caddie("A-10", 175),
      caddie("A-20", 135),
      caddie("A-30", 155),
      caddie("H-2", 170),
      caddie("H-5", 200),
    ];
    expect(newToOld(thisYear, ["Matt Ryan"])).toEqual({
      "H-1": "H-5",
      "H-2": "A-3",
      "A-1": "B-6",
      "A-2": "A-10",
      "A-3": "H-2",
      "A-4": "B-27",
      "A-5": "A-30",
      "A-6": "A-20",
      "B-1": "B-30",
      "B-2": "B-5",
      "B-3": "Matt Ryan",
    });
  });

  it("labels promotions, drops, and second-year B's", () => {
    const result = computeNextYear([caddie("B-1", 160), caddie("B-2", 100), caddie("A-1", 170), caddie("H-1", 120)]);
    const changes = Object.fromEntries(result.caddies.map((c) => [c.oldNumber, c.change]));
    expect(changes).toEqual({ "B-1": "promoted", "B-2": "secondYearB", "A-1": "promoted", "H-1": "dropped" });
    expect(result.topBScore).toBe(160);
  });

  it("keeps an A caddie who ties the top B in A, right behind A-1", () => {
    expect(newToOld([caddie("B-4", 180), caddie("A-7", 180), caddie("A-2", 150)])).toEqual({
      "A-1": "B-4",
      "A-2": "A-7",
      "A-3": "A-2",
    });
  });

  it("never drops an A caddie to B, even under 150 points", () => {
    expect(newToOld([caddie("B-1", 160), caddie("A-1", 20)])).toEqual({ "A-1": "B-1", "A-2": "A-1" });
  });

  it("breaks point ties with the better number this year", () => {
    expect(newToOld([caddie("B-1", 200), caddie("A-10", 160), caddie("A-3", 160), caddie("H-4", 160)])).toEqual({
      "A-1": "B-1",
      "A-2": "H-4", // an Honor who dropped beats an A on a tie
      "A-3": "A-3",
      "A-4": "A-10",
    });
  });

  it("fires B caddies who miss 150 points for a second year", () => {
    const result = computeNextYear([caddie("B-1", 160), caddie("B-2", 120, true), caddie("B-3", 110)]);
    expect(result.fired.map((c) => c.number)).toEqual(["B-2"]);
    expect(result.caddies.map((c) => [c.newNumber, c.oldNumber, c.secondYearB])).toEqual([
      ["A-1", "B-1", false],
      ["B-1", "B-3", true],
    ]);
  });

  it("promotes a second-year B who reaches 150", () => {
    expect(newToOld([caddie("B-1", 155, true)])).toEqual({ "A-1": "B-1" });
  });
});
