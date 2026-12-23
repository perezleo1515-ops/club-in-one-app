// Ending the season (Leo, 2026-11-30): everyone moves to next year's number, and accounts and favorites follow them.
import { describe, expect, it } from "vitest";
import type { Account } from "./accounts";
import type { LeaderboardRow } from "./ratings";
import type { Caddie } from "./roster";
import { followFavorites, isThisSeason, planEndOfSeason } from "./season";
import { testAccount } from "./testAccounts";

const fall2026 = new Date(2026, 10, 30);
const highSchool = 2029; // still in high school next summer
const college = 2026; // finished high school in 2026, so after a year of college by next summer: a Rat

const roster: Caddie[] = [
  { number: "H-1", name: "Hana Honor", graduationYear: highSchool },
  { number: "A-1", name: "Andy A", graduationYear: highSchool, hasAccount: true },
  { number: "A-2", name: "Cora College", graduationYear: college, hasAccount: true },
  { number: "B-1", name: "Bea Best", graduationYear: highSchool, hasAccount: true },
  { number: "B-2", name: "Ben Again", graduationYear: highSchool, secondYearB: true, hasAccount: true },
  { number: "B-3", name: "Bo Under", graduationYear: highSchool },
  { number: "B-9", name: "Gone Earlier", removed: true },
];

const points: Record<string, number> = { "H-1": 120, "A-1": 250, "A-2": 100, "B-1": 200, "B-2": 90, "B-3": 140 };
const leaderboard = Object.entries(points).map(
  ([caddieNumber, yearToDatePoints]) => ({ caddieNumber, yearToDatePoints }) as LeaderboardRow,
);

const accounts: Account[] = [
  testAccount("caddie", { uid: "andy", name: "Andy A", caddieNumber: "A-1" }),
  testAccount("caddie", { uid: "cora", name: "Cora College", caddieNumber: "A-2" }),
  testAccount("caddie", { uid: "bea", name: "Bea Best", caddieNumber: "B-1" }),
  testAccount("caddie", { uid: "ben", name: "Ben Again", caddieNumber: "B-2" }),
  testAccount("member", { uid: "pat", name: "Pat Golfer" }),
];

describe("ending the season", () => {
  const plan = planEndOfSeason(roster, leaderboard, accounts, fall2026);
  const numberOf = (name: string) => plan.caddies.find((caddie) => caddie.name === name)?.number;

  it("applies the promotion rules to next season's roster", () => {
    // Andy (250) beats the top B (200): Honor. Bea is the top B over 150: A-1. Hana (120) doesn't beat 200: A.
    expect(numberOf("Andy A")).toBe("H-1");
    expect(numberOf("Bea Best")).toBe("A-1");
    expect(numberOf("Hana Honor")).toBe("A-2");
    // Bo missed 150 in his first year: B again. Ben missed it twice: fired. Cora goes to college: a Rat.
    expect(numberOf("Bo Under")).toBe("B-1");
    expect(numberOf("Ben Again")).toBeUndefined();
    expect(numberOf("Cora College")).toBeUndefined();
    expect(plan.caddies.find((caddie) => caddie.name === "Bo Under")?.secondYearB).toBe(true);
  });

  it("maps each old number to the new one, or to nothing for caddies leaving", () => {
    expect(plan.renumbering).toEqual({
      "A-1": "H-1",
      "B-1": "A-1",
      "H-1": "A-2",
      "B-3": "B-1",
      "B-2": null,
      "A-2": null,
    });
  });

  it("moves each caddie's account to their new number, removes fired caddies' access, and makes new Rats Rats", () => {
    expect(plan.accountChanges).toEqual([
      { uid: "andy", name: "Andy A", role: "caddie", caddieNumber: "H-1" },
      { uid: "cora", name: "Cora College", role: "rat" },
      { uid: "bea", name: "Bea Best", role: "caddie", caddieNumber: "A-1" },
      { uid: "ben", name: "Ben Again", role: "declined" },
    ]);
  });

  it("retires numbers nobody holds next season, including ones already removed", () => {
    // A-2 isn't retired: Hana holds it next season.
    expect(plan.retiredNumbers).toEqual(["B-2", "B-3", "B-9"]);
  });

  it("keeps who has an account", () => {
    expect(plan.caddies.find((caddie) => caddie.number === "H-1")?.hasAccount).toBe(true);
    expect(plan.caddies.find((caddie) => caddie.number === "B-1")?.hasAccount).toBeUndefined();
  });
});

describe("favorites follow the caddie", () => {
  it("moves each favorite to its caddie's new number, through several seasons", () => {
    expect(followFavorites(["A-1", "B-1", "rat:riley"], [{ "A-1": "H-1", "B-1": "A-1" }])).toEqual([
      "H-1",
      "A-1",
      "rat:riley",
    ]);
    expect(followFavorites(["B-3"], [{ "B-3": "B-1" }, { "B-1": "A-4" }])).toEqual(["A-4"]);
  });

  it("drops caddies who left, and numbers that belonged to someone already removed", () => {
    expect(followFavorites(["B-2", "B-9"], [{ "B-2": null }])).toEqual([]);
  });
});

describe("the season boundary", () => {
  it("counts only ratings since the season began", () => {
    const season = { number: 1, startedAt: "2026-11-30T18:00:00.000Z" };
    expect(isThisSeason("2026-11-30T17:59:59.000Z", season)).toBe(false);
    expect(isThisSeason("2026-11-30T18:00:00.000Z", season)).toBe(true);
    expect(isThisSeason("2020-01-01T00:00:00.000Z", { number: 0, startedAt: null })).toBe(true);
  });
});

describe("problems found in the 2026-11-30 review", () => {
  it("removes access for a caddie who was removed during the season, so they don't follow their old number", () => {
    const removedLinked = testAccount("caddie", { uid: "gone", name: "Gone Earlier", caddieNumber: "B-9" });
    const plan = planEndOfSeason(roster, leaderboard, [...accounts, removedLinked], fall2026);
    expect(plan.accountChanges).toContainEqual({ uid: "gone", name: "Gone Earlier", role: "declined" });
  });
});

// Gaps the mutation check found (2026-11-30): each of these mistakes passed every earlier test.
describe("ending the season, edges the mutation check found", () => {
  it("leaves alone a member account with a leftover caddie number, and a caddie account with none", () => {
    const leftovers: Account[] = [
      ...accounts,
      testAccount("member", { uid: "former", name: "Former Caddie", caddieNumber: "B-3" }),
      testAccount("caddie", { uid: "unlinked", name: "Not Linked Yet" }),
    ];
    const plan = planEndOfSeason(roster, leaderboard, leftovers, fall2026);
    const changed = plan.accountChanges.map((change) => change.uid);
    expect(changed).not.toContain("former");
    expect(changed).not.toContain("unlinked");
    expect(changed).not.toContain("pat");
  });

  it("keeps each caddie's graduation year and account on their new number", () => {
    const plan = planEndOfSeason(roster, leaderboard, accounts, fall2026);
    // Andy (A-1, has an account) becomes H-1; Bo (B-3, no account) becomes B-1.
    expect(plan.caddies.find((caddie) => caddie.number === "H-1")).toMatchObject({
      name: "Andy A",
      graduationYear: highSchool,
      hasAccount: true,
    });
    expect(plan.caddies.find((caddie) => caddie.number === "B-1")).toMatchObject({
      name: "Bo Under",
      graduationYear: highSchool,
    });
    expect(plan.caddies.find((caddie) => caddie.number === "B-1")?.hasAccount).toBeFalsy();
    // Only a B staying a B is marked second-year: anyone else so marked would be fired a year early.
    expect(plan.caddies.filter((caddie) => caddie.secondYearB).map((caddie) => caddie.name)).toEqual(["Bo Under"]);
  });

  it("keeps a member's favorite Rats through one or more season ends", () => {
    expect(followFavorites(["rat:riley", "A-1"], [{ "A-1": "H-1" }, { "H-1": "H-1" }])).toEqual(["rat:riley", "H-1"]);
  });

  it("drops a caddie who left in one season, even when more seasons end after", () => {
    expect(followFavorites(["B-2"], [{ "B-2": null }, { "A-1": "H-1" }])).toEqual([]);
  });
});
