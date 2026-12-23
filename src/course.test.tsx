// The Course tab: Butterfield's Red, White, and Blue nines, one hole at a time (Leo, 2026-11-23).
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { createLocalAccountService } from "./accounts";
import App from "./App";
import {
  ALL_TEES,
  BUTTERFIELD_NINES,
  COMBO_TEES,
  handicapFor,
  HOLES_PER_NINE,
  SINGLE_TEES,
  yardsFrom,
  type Nine,
} from "./course";
import { CoursePage } from "./CoursePage";
import { createLocalHoleNoteStore, MAX_HOLE_DESCRIPTION, type HoleNoteStore } from "./holeNotes";
import { createBrowserRatingStore } from "./ratingStore";
import { openMemberSection, testAccount } from "./testAccounts";

describe("course", () => {
  it("has the Red, White, and Blue nines, holes 1 to 9 each, with no descriptions in the code", () => {
    expect(BUTTERFIELD_NINES.map((nine) => nine.name)).toEqual(["Red", "White", "Blue"]);
    for (const nine of BUTTERFIELD_NINES) {
      expect(nine.holes.map((hole) => hole.number)).toEqual(Array.from({ length: HOLES_PER_NINE }, (_, i) => i + 1));
      expect(nine.holes.every((hole) => hole.description === undefined)).toBe(true);
    }
  });

  it("picks a nine, then steps through or jumps to a hole", async () => {
    render(
      <CoursePage
        nines={[
          {
            name: "Red",
            color: "red",
            holes: [
              {
                number: 1,
                par: 4,
                handicap: [3, 4],
                yards: { Black: 412, Blue: 390, White: 369, Gold: 339, Red: 306 },
                description: "Aim left.",
              },
              { number: 2 },
            ],
          },
          { name: "White", color: "white", holes: [{ number: 1, par: 5 }, { number: 2 }, { number: 3, par: 3 }] },
        ]}
        official={null}
      />,
    );
    expect(screen.getByRole("heading", { name: "Red · Hole 1" })).toBeInTheDocument();
    expect(screen.getByText("Par 4 · Handicap 3/4")).toBeInTheDocument();
    expect(within(screen.getByRole("list", { name: "Yards from each tee" })).getAllByRole("listitem")).toHaveLength(5);
    expect(screen.getByText("Black", { exact: false }).textContent).toBe("Black 412");
    expect(screen.getByText("Aim left.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Red" })).toHaveAttribute("aria-pressed", "true");

    await userEvent.click(screen.getByRole("button", { name: "Next hole ›" }));
    expect(screen.getByRole("heading", { name: "Red · Hole 2" })).toBeInTheDocument();
    expect(screen.getByText("No description yet.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Next hole ›" })).toBeDisabled();

    // A different nine starts at its first hole.
    await userEvent.click(screen.getByRole("button", { name: "White" }));
    expect(screen.getByRole("heading", { name: "White · Hole 1" })).toBeInTheDocument();
    expect(screen.getByText("Par 5")).toBeInTheDocument();
    await userEvent.click(
      within(screen.getByRole("group", { name: "Pick a hole on the White nine" })).getByRole("button", {
        name: "Hole 3",
      }),
    );
    expect(screen.getByRole("heading", { name: "White · Hole 3" })).toBeInTheDocument();
  });

  it("is a section for members, and leaves a half-filled rating card alone", async () => {
    render(
      <App
        store={createBrowserRatingStore()}
        accounts={createLocalAccountService(testAccount("member", { name: "Pat Golfer" }))}
      />,
    );
    await openMemberSection("Caddie Shack");
    await userEvent.type(screen.getByLabelText("Caddy number"), "B-38");
    await openMemberSection("Course");
    expect(screen.getByRole("heading", { name: "Red · Hole 1" })).toBeInTheDocument();
    await openMemberSection("Caddie Shack");
    expect(screen.getByLabelText("Caddy number")).toHaveValue("B-38");
  });
});

describe("hole descriptions the pro writes (so the club needn't change the code)", () => {
  const renderAs = (role: "pro" | "member" | "master", holeNotes: HoleNoteStore) =>
    render(
      <App
        store={createBrowserRatingStore()}
        accounts={createLocalAccountService(testAccount(role, { name: role === "pro" ? "Pat Pro" : "Pat Golfer" }))}
        holeNotes={holeNotes}
      />,
    );

  it("lets the pro write a hole's description, and members see it (finish line)", async () => {
    const holeNotes = createLocalHoleNoteStore();
    const proApp = renderAs("pro", holeNotes);
    await userEvent.click(screen.getByRole("button", { name: "Write a description for Red hole 1" }));
    // Ready to type without a second tap.
    expect(screen.getByLabelText("How to play Red hole 1")).toHaveFocus();
    await userEvent.type(screen.getByLabelText("How to play Red hole 1"), "Aim at the left bunker. Long is dead.");
    await userEvent.click(screen.getByRole("button", { name: "Save description" }));
    expect(screen.getByRole("status")).toHaveTextContent("Saved. Members see it now.");
    expect(screen.getByText("Aim at the left bunker. Long is dead.")).toBeInTheDocument();
    proApp.unmount();

    renderAs("member", holeNotes);
    await openMemberSection("Course");
    expect(screen.getByRole("heading", { name: "Red · Hole 1" })).toBeInTheDocument();
    expect(screen.getByText("Aim at the left bunker. Long is dead.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /description/ })).toBeNull();

    // A change reaches a member's open app without a reload.
    await act(() => holeNotes.save("Red", 1, "Changed.", { uid: "pro-uid", name: "Pat Pro" }));
    expect(screen.getByText("Changed.")).toBeInTheDocument();
  });

  it("lets the pro change and clear a description, and cancel without saving", async () => {
    const holeNotes = createLocalHoleNoteStore();
    await holeNotes.save("White", 3, "Old words.", { uid: "pro-uid", name: "Pat Pro" });
    renderAs("pro", holeNotes);
    await userEvent.click(screen.getByRole("button", { name: "White" }));
    await userEvent.click(screen.getByRole("button", { name: "Hole 3" }));
    expect(screen.getByText("Old words.")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Edit description for White hole 3" }));
    await userEvent.type(screen.getByLabelText("How to play White hole 3"), " More.");
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.getByText("Old words.")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Edit description for White hole 3" }));
    await userEvent.clear(screen.getByLabelText("How to play White hole 3"));
    await userEvent.click(screen.getByRole("button", { name: "Save description" }));
    expect(screen.getByRole("status")).toHaveTextContent("Description removed.");
    expect(screen.getByText(/No description yet/)).toBeInTheDocument();
  });

  it("refuses a description that's too long, and says why", async () => {
    const holeNotes = createLocalHoleNoteStore();
    renderAs("pro", holeNotes);
    await userEvent.click(screen.getByRole("button", { name: "Write a description for Red hole 1" }));
    const box = screen.getByLabelText("How to play Red hole 1");
    await userEvent.click(box);
    await userEvent.paste("x".repeat(MAX_HOLE_DESCRIPTION + 1));
    await userEvent.click(screen.getByRole("button", { name: "Save description" }));
    expect(screen.getByRole("alert")).toHaveTextContent(`Keep it to ${MAX_HOLE_DESCRIPTION} characters or fewer.`);
  });

  it("shows the pro's message when saving fails, and keeps what they typed", async () => {
    const failing: HoleNoteStore = {
      ...createLocalHoleNoteStore(),
      save: () =>
        Promise.reject(new Error("Couldn't save the description. Check your internet connection and try again.")),
    };
    renderAs("pro", failing);
    await userEvent.click(screen.getByRole("button", { name: "Write a description for Red hole 1" }));
    await userEvent.type(screen.getByLabelText("How to play Red hole 1"), "Keep me.");
    await userEvent.click(screen.getByRole("button", { name: "Save description" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Check your internet connection");
    expect(screen.getByLabelText("How to play Red hole 1")).toHaveValue("Keep me.");
  });

  it("doesn't let the caddie master edit them (only the pro, like the official)", async () => {
    renderAs("master", createLocalHoleNoteStore());
    await userEvent.click(within(screen.getByRole("navigation")).getByRole("button", { name: "Course" }));
    expect(screen.getByRole("heading", { name: "Red · Hole 1" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /description/ })).toBeNull();
  });
});

// Every number checked against the totals printed on Butterfield's paper card (docs/scorecard/inside.jpg). The combo
// tees' ▲▼ marks were read from Leo's zoomed photos; these totals are what confirm them.
describe("the paper scorecard's numbers", () => {
  const nine = (name: string) => BUTTERFIELD_NINES.find((other) => other.name === name)!;
  const total = (values: (number | undefined)[]) => values.reduce<number>((sum, value) => sum + (value ?? NaN), 0);
  const yards = (name: string, tee: (typeof ALL_TEES)[number]) =>
    total(nine(name).holes.map((_, index) => yardsFrom(nine(name), index, tee)));
  const printed: Record<string, Record<string, number>> = {
    Blue: {
      Black: 3626,
      "Black/Blue": 3504,
      Blue: 3453,
      "Blue/White": 3299,
      White: 3211,
      "White/Gold": 3036,
      Gold: 2934,
      "Gold/Red": 2770,
      Red: 2673,
    },
    White: {
      Black: 3483,
      "Black/Blue": 3386,
      Blue: 3327,
      "Blue/White": 3235,
      White: 3087,
      "White/Gold": 2909,
      Gold: 2777,
      "Gold/Red": 2632,
      Red: 2569,
    },
    Red: {
      Black: 3292,
      "Black/Blue": 3202,
      Blue: 3141,
      "Blue/White": 3047,
      White: 2917,
      "White/Gold": 2806,
      Gold: 2674,
      "Gold/Red": 2601,
      Red: 2379,
    },
  };

  it("adds up to the card's yardage for every set of tees, combos included", () => {
    for (const [name, totals] of Object.entries(printed)) {
      for (const tee of ALL_TEES) {
        expect(`${name} ${tee}: ${yards(name, tee)}`).toBe(`${name} ${tee}: ${totals[tee]}`);
      }
    }
  });

  it("plays a combo hole from one of its two tees, as the ▲▼ marks say", () => {
    // Blue nine, Black/Blue: hole 1 is ▼ (Blue, 390), hole 2 is ▲ (Black, 379).
    expect(yardsFrom(nine("Blue"), 0, "Black/Blue")).toBe(390);
    expect(yardsFrom(nine("Blue"), 1, "Black/Blue")).toBe(379);
    for (const each of BUTTERFIELD_NINES) {
      for (const tee of COMBO_TEES) {
        expect([...each.comboMarks![tee]]).toHaveLength(HOLES_PER_NINE);
      }
    }
  });

  it("has the card's pars: Blue 36, White 35, Red 35 for men; 36 each for ladies", () => {
    const pars = (name: string, kind: "par" | "ladiesPar") => total(nine(name).holes.map((hole) => hole[kind]));
    expect([pars("Blue", "par"), pars("White", "par"), pars("Red", "par")]).toEqual([36, 35, 35]);
    expect([pars("Blue", "ladiesPar"), pars("White", "ladiesPar"), pars("Red", "ladiesPar")]).toEqual([36, 36, 36]);
  });

  it("gives every 18-hole combination handicaps 1 to 18 exactly once, men's and ladies'", () => {
    const oneTo18 = Array.from({ length: 18 }, (_, i) => i + 1);
    for (const first of BUTTERFIELD_NINES) {
      for (const second of BUTTERFIELD_NINES.filter((other) => other !== first)) {
        for (const kind of ["men", "ladies"] as const) {
          const handicaps = [
            ...first.holes.map((hole) => handicapFor(hole, kind, false)),
            ...second.holes.map((hole) => handicapFor(hole, kind, true)),
          ];
          expect(handicaps.sort((a, b) => a! - b!)).toEqual(oneTo18);
        }
      }
    }
  });

  it("lists the tees in the card's order", () => {
    expect(ALL_TEES).toEqual([
      "Black",
      "Black/Blue",
      "Blue",
      "Blue/White",
      "White",
      "White/Gold",
      "Gold",
      "Gold/Red",
      "Red",
    ]);
    expect(SINGLE_TEES).toHaveLength(5);
  });

  it("knows nothing about a hole the card doesn't have", () => {
    const empty: Nine = { name: "Test", color: "red", holes: [{ number: 1 }] };
    expect(yardsFrom(empty, 0, "Blue")).toBeUndefined();
    expect(yardsFrom(empty, 0, "Blue/White")).toBeUndefined();
  });
});
