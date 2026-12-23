import { describe, expect, it } from "vitest";
import { gradeFor, graduationYearFor, isRatInSummer, isRatNow, upcomingSummer } from "./schoolYear";

const november2026 = new Date(2026, 10, 21);
const july2026 = new Date(2026, 6, 4);

describe("year in school", () => {
  it("turns a grade into a high school graduation year during the school year", () => {
    expect(graduationYearFor("Senior in high school", november2026)).toBe(2027);
    expect(graduationYearFor("Freshman in high school", november2026)).toBe(2030);
    expect(graduationYearFor("Freshman in college", november2026)).toBe(2026);
  });

  it("counts the grade a caddie is going into during the summer", () => {
    // In July 2026, someone going into senior year graduates in spring 2027.
    expect(graduationYearFor("Senior in high school", july2026)).toBe(2027);
  });

  it("gives back the grade for a graduation year, a year later too", () => {
    expect(gradeFor(2028, november2026)).toBe("Junior in high school");
    expect(gradeFor(2028, new Date(2027, 10, 1))).toBe("Senior in high school");
    expect(gradeFor(2020, november2026)).toBe("Sophomore in college or later");
  });
});

describe("Rats", () => {
  it("still counts the summer right after high school graduation as high school", () => {
    expect(isRatInSummer(2026, 2026)).toBe(false);
  });

  it("makes a caddie a Rat from the summer after their first year of college", () => {
    expect(isRatInSummer(2026, 2027)).toBe(true);
    expect(isRatInSummer(2020, 2027)).toBe(true);
  });

  it("never treats a caddie with no year in school as a Rat", () => {
    expect(isRatInSummer(undefined, 2027)).toBe(false);
  });

  it("looks ahead to next summer once the season is over", () => {
    expect(upcomingSummer(july2026)).toBe(2026);
    expect(upcomingSummer(november2026)).toBe(2027);
    // A college freshman signing up in November will be a Rat next summer.
    expect(isRatNow(graduationYearFor("Freshman in college", november2026), november2026)).toBe(true);
    expect(isRatNow(graduationYearFor("Senior in high school", november2026), november2026)).toBe(false);
  });
});
