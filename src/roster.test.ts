import { describe, expect, it } from "vitest";
import { createRoster, photoPathFor, SAMPLE, SAMPLE_ROSTER } from "./roster";

describe("SAMPLE_ROSTER", () => {
  it("puts each caddie in exactly one class", () => {
    const names = SAMPLE_ROSTER.map((caddie) => caddie.name);
    expect(new Set(names).size).toBe(names.length);
  });

  it("has caddies in every class", () => {
    const counts = { B: 0, A: 0, H: 0 } as Record<string, number>;
    SAMPLE_ROSTER.forEach((caddie) => counts[caddie.number[0]]++);
    expect(counts).toEqual({ B: 94, A: 23, H: 22 });
  });
});

describe("findCaddie", () => {
  it("finds a caddie however the number is typed", () => {
    expect(SAMPLE.find("H-3")?.name).toBe("Aarav Sheridan");
    expect(SAMPLE.find("a1")?.name).toBe("Aashi Alvarado");
    expect(SAMPLE.find("B-1")?.name).toBe("Aadi Randall");
  });

  it("moves A caddies off the B list", () => {
    // Aashi Alvarado is on both lists, so B-3 goes to the next B caddie.
    expect(SAMPLE.find("B-3")?.name).toBe("Abhi Pendleton");
  });

  it("finds a caddie by full name, ignoring capitals and extra spaces", () => {
    expect(SAMPLE.find("Ella Hilton")?.number).toBe("B-38");
    expect(SAMPLE.find("  Ella Hilton ")?.number).toBe("B-38");
  });

  it("returns nothing for numbers or names not on the roster", () => {
    expect(SAMPLE.find("A-60")).toBeUndefined();
    expect(SAMPLE.find("Not A Caddie")).toBeUndefined();
    expect(SAMPLE.find("Ella")).toBeUndefined();
  });
});

describe("rosterByClass", () => {
  it("lists Honor, then A, then B caddies, each in number order", () => {
    const groups = SAMPLE.byClass();
    expect(groups.map((group) => group.title)).toEqual(["Honor caddies", "A caddies", "B caddies"]);
    const numbers = groups.flatMap((group) => group.caddies.map((caddie) => caddie.number));
    expect(numbers.slice(0, 3)).toEqual(["H-1", "H-2", "H-3"]);
    expect(numbers[22]).toBe("A-1");
    // B-10 comes after B-9, not after B-1 as it would in alphabetical order.
    expect(numbers.indexOf("B-10")).toBe(numbers.indexOf("B-9") + 1);
    expect(numbers[numbers.length - 1]).toBe("B-94");
    expect(numbers).toHaveLength(SAMPLE_ROSTER.length);
  });
});

describe("searchCaddiesByName", () => {
  it("finds a nickname inside a longer name, after names that start with it", () => {
    const names = SAMPLE.search("bella").map((c) => c.name);
    expect(names).toEqual(["Bella Ashford", "Bella Nash", "Isabella Bradley", "Isabella Griffith"]);
  });

  it("only matches inside a name once 3 letters are typed", () => {
    expect(SAMPLE.search("el").map((c) => c.name)).not.toContain("Isabella Bradley");
  });

  it("matches the start of a first or last name", () => {
    expect(SAMPLE.search("aarav").map((c) => c.number)).toEqual(["H-2", "H-3"]);
    // Names starting with the text come before names that only contain it ("Sahil", "Chilton").
    expect(SAMPLE.search("hil").map((c) => c.name)[0]).toBe("Ella Hilton");
  });

  it("waits for at least two letters and limits the list", () => {
    expect(SAMPLE.search("a")).toEqual([]);
    expect(SAMPLE.search("an").length).toBeLessThanOrEqual(5);
  });
});

describe("photoPathFor", () => {
  it("names the photo file after the caddie, not their number", () => {
    expect(photoPathFor(SAMPLE.find("Leo Perez")!)).toBe("/caddie-photos/leo-perez.jpg");
    expect(photoPathFor(SAMPLE.find("Viraj Sinclair Rankin")!)).toBe("/caddie-photos/viraj-sinclair-rankin.jpg");
  });
});

describe("nicknames", () => {
  it("suggests a caddie listed by a nickname when the golfer types the full name", () => {
    const names = SAMPLE.search("isabella").map((c) => c.name);
    expect(names).toContain("Bella Ashford");
    // Caddies whose listed name matches what was typed still come first.
    expect(names.slice(0, 2)).toEqual(["Isabella Bradley", "Isabella Griffith"]);
  });

  it("suggests a caddie listed by a full name when the golfer types a nickname", () => {
    // "tony" isn't spelled inside "Anthony", so only the nickname list can find him.
    expect(SAMPLE.search("tony").map((c) => c.name)).toContain("Anthony Goodwin");
  });

  it("accepts a full name that uses the other form of the first name", () => {
    expect(SAMPLE.find("Isabella Ashford")?.name).toBe("Bella Ashford");
    expect(SAMPLE.find("liz aldridge")?.name).toBe("Elizabeth Aldridge");
  });

  it("knows nicknames for names on the roster", () => {
    expect(SAMPLE.search("rocco").map((c) => c.name)).toContain("Rocky Carver");
    expect(SAMPLE.search("jordan").map((c) => c.name)).toContain("Jordyn Conway");
  });

  it("does not guess when the last name is wrong", () => {
    expect(SAMPLE.find("Isabella Smith")).toBeUndefined();
  });
});

describe("new caddie numbers after a season ends (2026-11-30 review)", () => {
  it("joins the end of next season's B list, not after numbers retired when the season ended", () => {
    const roster = createRoster([
      { number: "B-1", name: "Returning B" },
      { number: "B-2", name: "Another B" },
      { number: "B-60", name: "Last season's B", removed: true, retired: true },
      { number: "B-3", name: "Removed this season", removed: true },
    ]);
    // B-3 was removed this season, so it's never reused; B-60 only belonged to last season.
    expect(roster.nextNewCaddieNumber()).toBe("B-4");
  });
});
