// 5-point Scotch, standard rules (Leo, 2026-11-30).
import { describe, expect, it } from "vitest";
import { describeScotch, holePoints, newScotch, scotchTeams, scotchTotals, trailingTeam } from "./scotch";

// Pat (0) and Lee (2) against Sam (1) and Kim (3).
const teams = scotchTeams(newScotch(2, 9));
const par4 = [4, 4, 4, 4];

describe("5-point Scotch, one hole", () => {
  it("is split into teams: the member and their partner against the other two", () => {
    expect(teams).toEqual([
      [0, 2],
      [1, 3],
    ]);
  });

  it("gives 2 for low ball, 2 for low total, and 1 for closest to the pin", () => {
    // Pat 4, Lee 5 (low 4, total 9) vs Sam 5, Kim 5 (low 5, total 10). Sam & Kim closest.
    expect(holePoints([4, 5, 5, 5], par4, teams, 1, false)?.points).toEqual([4, 1]);
    // Sweep: all 5.
    expect(holePoints([4, 5, 5, 5], par4, teams, 0, false)?.points).toEqual([5, 0]);
  });

  it("gives nobody the points for a tie", () => {
    // Low ball tied at 4; totals 9 vs 10; nobody closest.
    expect(holePoints([4, 4, 5, 6], par4, teams, null, false)?.points).toEqual([2, 0]);
    // Everything tied.
    expect(holePoints([4, 4, 5, 5], par4, teams, null, false)?.points).toEqual([0, 0]);
  });

  it("doubles the hole for a birdie, and again for a press", () => {
    // Pat birdies (3 on a par 4): low ball 2 + low total 2 + closest 1 = 5, doubled to 10.
    const birdie = holePoints([3, 5, 5, 5], par4, teams, 0, false);
    expect(birdie).toMatchObject({ birdie: true, multiplier: 2, points: [10, 0] });
    // Sam & Kim press and lose anyway: doubled again.
    expect(holePoints([3, 5, 5, 5], par4, teams, 0, true)?.points).toEqual([20, 0]);
    // Sam's birdie wins low ball and low total for his team, plus closest: 5, doubled to 10.
    expect(holePoints([5, 3, 5, 5], par4, teams, 1, false)?.points).toEqual([0, 10]);
    // A birdie doubles whoever wins the points: Pat & Lee take low total and closest even though Sam birdied.
    expect(holePoints([4, 3, 4, 6], par4, teams, 0, false)?.points).toEqual([6, 4]);
  });

  it("uses each player's own par for birdies (a ladies' par 5 where the men's is 4)", () => {
    // Kim's par is 5: her 4 is a birdie.
    expect(holePoints([4, 5, 5, 4], [4, 4, 4, 5], teams, null, false)?.birdie).toBe(true);
    expect(holePoints([4, 5, 5, 4], [4, 4, 4, 4], teams, null, false)?.birdie).toBe(false);
  });

  it("waits until all four have scored", () => {
    expect(holePoints([4, 5, null, 5], par4, teams, 0, false)).toBeNull();
  });
});

describe("5-point Scotch, the round", () => {
  it("adds up the holes and says who's up, leader's points first", () => {
    const holes = [
      holePoints([4, 5, 5, 5], par4, teams, 0, false), // 5 to 0
      holePoints([5, 4, 5, 5], par4, teams, 1, false), // 0 to 5
      holePoints([5, 4, 6, 4], par4, teams, 1, false), // 0 to 5
      null, // not scored yet
    ];
    const totals = scotchTotals(holes);
    expect(totals).toEqual([5, 10]);
    expect(trailingTeam(totals)).toBe(0);
    expect(describeScotch(totals, ["Pat & Lee", "Sam & Kim"], false)).toBe("Sam & Kim up 5 (10 to 5)");
    expect(describeScotch([24, 18], ["Pat & Lee", "Sam & Kim"], true)).toBe("Pat & Lee win by 6 (24 to 18)");
    expect(describeScotch([10, 10], ["Pat & Lee", "Sam & Kim"], false)).toBe("All square (10 to 10)");
    expect(trailingTeam([10, 10])).toBeNull();
  });
});
