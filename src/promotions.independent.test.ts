// Independent tests: written by a separate agent from the rules in PLAN.md alone, without seeing promotions.ts.
// See "Second-AI review" in PLAN.md.
import { describe, expect, it } from "vitest";
import { computeNextYear } from "./promotions";

interface Input {
  number: string;
  name: string;
  points: number;
  secondYearB?: boolean;
}

const c = (number: string, name: string, points: number, secondYearB?: boolean): Input =>
  secondYearB === undefined ? { number, name, points } : { number, name, points, secondYearB };

type Result = ReturnType<typeof computeNextYear>;
const nums = (r: Result) => r.caddies.map((x) => x.newNumber);
const names = (r: Result) => r.caddies.map((x) => x.name);
const find = (r: Result, name: string) => {
  const found = r.caddies.find((x) => x.name === name);
  if (!found) throw new Error(`${name} not in next year's caddies`);
  return found;
};

describe("B caddies", () => {
  it("promotes B's with 150+ (exactly 150 counts) and keeps the rest as second-year B's", () => {
    // "B caddies: 150+ points -> A. ... Under 150 -> B again for a second year"
    const r = computeNextYear([c("B-1", "b1", 200), c("B-2", "b2", 150), c("B-3", "b3", 149)]);
    expect(names(r)).toEqual(["b1", "b2", "b3"]);
    expect(nums(r)).toEqual(["A-1", "A-2", "B-1"]);
    expect(find(r, "b1").change).toBe("promoted");
    expect(find(r, "b2").change).toBe("promoted");
    expect(find(r, "b3").change).toBe("secondYearB");
    expect(find(r, "b3").secondYearB).toBe(true);
    expect(find(r, "b2").secondYearB).toBe(false);
    expect(r.fired).toEqual([]);
  });

  it("records old number and points for returning caddies", () => {
    // "A caddie keeps their number all year. Promotion decides next year's number"
    const r = computeNextYear([c("B-1", "b1", 200), c("A-4", "a4", 10)]);
    expect(find(r, "b1").oldNumber).toBe("B-1");
    expect(find(r, "b1").points).toBe(200);
    expect(find(r, "a4").oldNumber).toBe("A-4");
    expect(find(r, "a4").points).toBe(10);
  });

  it("makes the top B (most points) A-1 even when an A caddie has more points than other promoted B's", () => {
    // "The top B (most points) is always next year's A-1."
    const r = computeNextYear([c("B-5", "top", 200), c("B-6", "second", 160), c("A-1", "a", 190)]);
    expect(find(r, "top").newNumber).toBe("A-1");
    expect(find(r, "a").newNumber).toBe("A-2");
    expect(find(r, "second").newNumber).toBe("A-3");
  });

  it("gives the top-B tie to the better number this year (B-6 over B-9)", () => {
    // "Ties go to whoever had the better number this year." / top B is A-1
    const r = computeNextYear([c("B-9", "x9", 180), c("B-6", "x6", 180), c("B-1", "low", 100)]);
    expect(find(r, "x6").newNumber).toBe("A-1");
    expect(find(r, "x9").newNumber).toBe("A-2");
  });

  it("does not make a top B under 150 an A-1 (reading: promotion needs 150)", () => {
    // "150+ points -> A. The top B ... is always next year's A-1. Under 150 -> B again"
    // Leo confirmed (2026-11-09): if no B reaches 150, no B becomes A-1. He says this never happens in practice.
    const r = computeNextYear([c("B-1", "top", 120), c("B-2", "next", 100)]);
    expect(nums(r)).toEqual(["B-1", "B-2"]);
    expect(find(r, "top").change).toBe("secondYearB");
    expect(r.topBScore).toBe(120);
  });

  it("puts second-year-B's under 150 in the fired list instead of next year's caddies", () => {
    // "A B who misses 150 two years in a row is fired."
    const r = computeNextYear([
      c("B-1", "top", 200),
      c("B-2", "sec", 100, true),
      c("B-3", "first", 90),
    ]);
    expect(r.fired.map((x) => x.name)).toEqual(["sec"]);
    expect(names(r)).toEqual(["top", "first"]);
    expect(find(r, "first").newNumber).toBe("B-1");
  });

  it("promotes a second-year B who reaches 150, and fires one at 149", () => {
    // "B caddies: 150+ points -> A." / "misses 150 two years in a row is fired"
    const r = computeNextYear([
      c("B-1", "top", 300),
      c("B-2", "okay", 150, true),
      c("B-3", "bad", 149, true),
    ]);
    expect(find(r, "okay").change).toBe("promoted");
    expect(find(r, "okay").newNumber).toBe("A-2");
    expect(find(r, "okay").secondYearB).toBe(false);
    expect(r.fired.map((x) => x.name)).toEqual(["bad"]);
  });

  it("lets a second-year B be the top B and take A-1 when over 150", () => {
    // "The top B (most points) is always next year's A-1." (second-year B's still count as B's)
    const r = computeNextYear([c("B-1", "first", 160), c("B-2", "sec", 170, true)]);
    expect(find(r, "sec").newNumber).toBe("A-1");
    expect(find(r, "first").newNumber).toBe("A-2");
    expect(r.topBScore).toBe(170);
  });

  it("orders stay-B's by points, with ties to the better number (B-9 before B-10)", () => {
    // "Under 150 -> B again ... taking the first B numbers (B-1, B-2, ...) in points order." + tie rule
    const r = computeNextYear([
      c("B-1", "top", 200),
      c("B-10", "p10", 100),
      c("B-9", "p9", 100),
      c("B-2", "low", 50),
    ]);
    expect(names(r)).toEqual(["top", "p9", "p10", "low"]);
    expect(nums(r)).toEqual(["A-1", "B-1", "B-2", "B-3"]);
  });
});

describe("A caddies", () => {
  it("promotes an A with more points than the top B to Honor, in points order", () => {
    // "A caddies: more points than the top B -> Honor."
    const r = computeNextYear([
      c("B-1", "top", 200),
      c("A-3", "a3", 250),
      c("A-1", "a1", 300),
    ]);
    expect(names(r)).toEqual(["a1", "a3", "top"]);
    expect(nums(r)).toEqual(["H-1", "H-2", "A-1"]);
    expect(find(r, "a1").change).toBe("promoted");
  });

  it("never drops an A to B, even with very low points", () => {
    // "An A never drops to B, even under 150."
    const r = computeNextYear([c("B-1", "top", 200), c("A-7", "weak", 0)]);
    expect(find(r, "weak").newNumber.startsWith("A-")).toBe(true);
    expect(find(r, "weak").change).toBe("stayed");
    expect(r.fired).toEqual([]);
  });

  it("keeps an A who ties the top B in A, right behind the top B (A-2)", () => {
    // "an A or Honor who ties the top B stays in A (A-2, right behind the top B)."
    const r = computeNextYear([c("B-4", "top", 200), c("A-9", "tie", 200), c("A-1", "low", 90)]);
    expect(find(r, "top").newNumber).toBe("A-1");
    expect(find(r, "tie").newNumber).toBe("A-2");
    expect(find(r, "tie").change).toBe("stayed");
    expect(find(r, "low").newNumber).toBe("A-3");
  });

  it("breaks ties between A's by the better number this year (A-9 before A-10)", () => {
    // "Ties go to whoever had the better number this year."
    const r = computeNextYear([c("B-1", "top", 500), c("A-10", "a10", 100), c("A-9", "a9", 100)]);
    expect(names(r)).toEqual(["top", "a9", "a10"]);
    expect(nums(r)).toEqual(["A-1", "A-2", "A-3"]);
  });

  it("ranks a promoted B tied with a staying A by the better number this year", () => {
    // "Ties go to whoever had the better number this year."
    // AMBIGUOUS: a B-2 and an A-4 compare across classes; best reading is that A (the higher class) is "better";
    // the other reading compares the digits, which would put B-2 ahead of A-4.
    const r = computeNextYear([c("B-1", "top", 200), c("B-2", "pb", 160), c("A-4", "sa", 160)]);
    expect(names(r)).toEqual(["top", "sa", "pb"]);
  });
});

describe("Honor caddies", () => {
  it("keeps an Honor with more points than the top B, and drops one at or below", () => {
    // "Honor caddies: more points than the top B -> stay Honor. Otherwise drop to A."
    const r = computeNextYear([c("B-1", "top", 200), c("H-1", "keep", 201), c("H-2", "drop", 199)]);
    expect(find(r, "keep").newNumber).toBe("H-1");
    expect(find(r, "keep").change).toBe("stayed");
    expect(find(r, "drop").newNumber.startsWith("A-")).toBe(true);
    expect(find(r, "drop").change).toBe("dropped");
  });

  it("drops an Honor who ties the top B to A-2, right behind the top B", () => {
    // "an A or Honor who ties the top B stays in A (A-2, right behind the top B)."
    const r = computeNextYear([c("B-3", "top", 200), c("H-1", "hon", 200)]);
    expect(find(r, "top").newNumber).toBe("A-1");
    expect(find(r, "hon").newNumber).toBe("A-2");
    expect(find(r, "hon").change).toBe("dropped");
  });

  it("orders staying Honors by points, ties to the better number (H-2 before H-10)", () => {
    // "Ties go to whoever had the better number this year."
    const r = computeNextYear([c("B-1", "top", 200), c("H-10", "h10", 300), c("H-2", "h2", 300)]);
    expect(nums(r).slice(0, 2)).toEqual(["H-1", "H-2"]);
    expect(names(r).slice(0, 2)).toEqual(["h2", "h10"]);
  });

  it("puts a dropped Honor ahead of an A with equal points", () => {
    // "If a dropped Honor and an A tie, the Honor goes first."
    const r = computeNextYear([c("B-1", "top", 200), c("A-1", "aa", 150), c("H-2", "hon", 150)]);
    expect(names(r)).toEqual(["top", "hon", "aa"]);
    expect(nums(r)).toEqual(["A-1", "A-2", "A-3"]);
  });
});

describe("new sign-ups and roster shape", () => {
  it("adds new sign-ups to the end of the B list in sign-up order", () => {
    // "New caddies join the end of the B list in sign-up order."
    const r = computeNextYear([c("B-1", "top", 200), c("B-2", "stay", 10)], ["Zed", "Al", "Moe"]);
    expect(nums(r)).toEqual(["A-1", "B-1", "B-2", "B-3", "B-4"]);
    expect(names(r).slice(2)).toEqual(["Zed", "Al", "Moe"]);
    const zed = find(r, "Zed");
    expect(zed.change).toBe("new");
    expect(zed.oldNumber).toBeNull();
    expect(zed.points).toBeNull();
    expect(zed.secondYearB).toBe(false);
  });

  it("handles an empty season with only sign-ups", () => {
    // "New caddies join the end of the B list in sign-up order."
    const r = computeNextYear([], ["One", "Two"]);
    expect(nums(r)).toEqual(["B-1", "B-2"]);
    expect(r.topBScore).toBeNull();
    expect(r.fired).toEqual([]);
  });

  it("lists Honor, then A, then B, with A-1..A-10 in numeric order", () => {
    // "Honor, then A, then B, each in number order" (A-9 before A-10)
    const bs = Array.from({ length: 10 }, (_, i) => c(`B-${i + 1}`, `b${i + 1}`, 300 - i * 10));
    const r = computeNextYear([
      ...bs,
      c("B-11", "low", 20),
      c("A-1", "aTop", 900),
      c("H-1", "hDrop", 5),
    ]);
    // topB = 300. aTop (900) -> Honor H-1. hDrop (5) -> A. B-1..B-10 promoted (all >=150).
    expect(nums(r)[0]).toBe("H-1");
    const aNums = nums(r).filter((n) => n.startsWith("A-"));
    expect(aNums).toEqual(Array.from({ length: 11 }, (_, i) => `A-${i + 1}`));
    expect(nums(r)).toEqual([
      "H-1",
      ...Array.from({ length: 11 }, (_, i) => `A-${i + 1}`),
      "B-1",
    ]);
    expect(find(r, "b1").newNumber).toBe("A-1");
    expect(find(r, "hDrop").newNumber).toBe("A-11");
  });

  it("reports topBScore as the highest B score and uses it as the Honor bar", () => {
    // "more points than the top B -> Honor"
    const r = computeNextYear([c("B-1", "b", 175), c("B-2", "b2", 20), c("A-1", "a", 176)]);
    expect(r.topBScore).toBe(175);
    expect(find(r, "a").newNumber).toBe("H-1");
  });

  it("accounts for every input caddie exactly once, in caddies or fired", () => {
    // "Promotion decides next year's number" / second-year B's under 150 are fired (nobody lost or duplicated)
    const input = [
      c("H-1", "h1", 400),
      c("H-2", "h2", 100),
      c("A-1", "a1", 500),
      c("A-2", "a2", 200),
      c("A-3", "a3", 0),
      c("B-1", "b1", 300),
      c("B-2", "b2", 150),
      c("B-3", "b3", 149),
      c("B-4", "b4", 149, true),
      c("B-5", "b5", 10, true),
      c("B-6", "b6", 300),
    ];
    const r = computeNextYear(input, ["new1", "new2"]);
    const placed = [...r.caddies.map((x) => x.name), ...r.fired.map((x) => x.name)];
    const expected = [...input.map((x) => x.name), "new1", "new2"];
    expect([...placed].sort()).toEqual([...expected].sort());
    expect(new Set(placed).size).toBe(placed.length);
    expect(new Set(nums(r)).size).toBe(nums(r).length);
    expect(r.fired.map((x) => x.name).sort()).toEqual(["b4", "b5"]);
  });
});
