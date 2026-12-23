// Loop assignment (Leo, 2026-11-30): roll call, who's up next by last week's points, sending caddies out with groups,
// back of the line after a loop, and the caddie hearing about it on their phone.
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { createLocalAccountService, type Account } from "./accounts";
import App from "./App";
import { createLocalLoopStore, type LoopStore } from "./loopStore";
import { upNext, type RollCallEntry } from "./loops";
import type { RatingCard } from "./ratings";
import { createBrowserRatingStore } from "./ratingStore";
import { saveRatingCards } from "./storage";
import { testAccount } from "./testAccounts";

const master = testAccount("master", { uid: "boss", name: "Morgan Master" });
const ella = testAccount("caddie", { uid: "ella", name: "Ella Hilton", caddieNumber: "B-38" });

/** Ratings from a week ago, which always falls in last week (weeks run Tuesday to Monday). */
function lastWeekPoints(points: Record<string, number>) {
  const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
  const cards: RatingCard[] = Object.entries(points).flatMap(([caddieNumber, total]) =>
    Array.from({ length: total / 3 }, (_, index) => ({
      id: `${caddieNumber}-${index}`,
      caddieNumber,
      rating: "Excellent" as const,
      improvements: [],
      golferName: "Pat Golfer",
      submittedAt: weekAgo,
    })),
  );
  saveRatingCards(cards);
}

function openAppAs(account: Account, loops: LoopStore, others: Account[] = []) {
  return render(
    <App store={createBrowserRatingStore()} accounts={createLocalAccountService(account, others)} loops={loops} />,
  );
}

async function checkIn(caddie: string) {
  await userEvent.type(screen.getByLabelText("Check in a caddie"), caddie);
  await userEvent.click(screen.getByRole("button", { name: /^Check in / }));
}

describe("loop assignment", () => {
  it("checks in caddies, lines them up by last week's points, and sends the suggested one out (finish line)", async () => {
    // Last week: A-6 Andy 15, B-38 Ella 9, B-12 Bo 3.
    lastWeekPoints({ "A-6": 15, "B-38": 9, "B-12": 3 });
    const loops = createLocalLoopStore();
    const masterApp = openAppAs(master, loops, [ella]);
    await userEvent.click(screen.getByRole("button", { name: "Today" }));
    // Checked in out of order; the line follows last week's points.
    await checkIn("B-12");
    await checkIn("B-38");
    await checkIn("A-6");
    const upNextList = within(screen.getByRole("region", { name: "Up next" }));
    expect(upNextList.getAllByRole("listitem").map((item) => item.textContent)).toEqual([
      expect.stringMatching(/^[^(]+\(A-6\).*15 pts last week.*Next up/),
      expect.stringMatching(/\(B-38\).*9 pts last week/),
      expect.stringMatching(/\(B-12\).*3 pts last week/),
    ]);

    // A walk-up group for 10:30.
    await userEvent.type(screen.getByLabelText("Whose group?"), "Pat Golfer");
    await userEvent.type(screen.getByLabelText("About what time?"), "10:30");
    await userEvent.click(screen.getByRole("button", { name: "Add group" }));
    // Send the suggested caddie (A-6), then Ella by picking her.
    await userEvent.click(screen.getByRole("button", { name: /^Send .* out with Pat Golfer at 10:30 AM/ }));
    expect(screen.getByText("1 of 1 caddie", { exact: false })).toBeInTheDocument();
    expect(upNextList.getAllByRole("listitem")).toHaveLength(2);
    masterApp.unmount();

    // Ella isn't out yet; send her with a second group, then check her phone.
    const secondMaster = openAppAs(master, loops, [ella]);
    await userEvent.click(screen.getByRole("button", { name: "Today" }));
    await userEvent.type(screen.getByLabelText("Whose group?"), "Sam Other");
    await userEvent.type(screen.getByLabelText("About what time?"), "11");
    await userEvent.click(screen.getByRole("button", { name: "Add group" }));
    // Ella is now next up (A-6 is out).
    await userEvent.click(screen.getByRole("button", { name: "Send Ella Hilton out with Sam Other at 11:00 AM" }));
    secondMaster.unmount();

    openAppAs(ella, loops);
    expect(screen.getByRole("button", { name: /^Notifications, / })).toHaveAccessibleName("Notifications, 1 new");
    await userEvent.click(screen.getByRole("button", { name: /^Notifications, / }));
    expect(
      screen.getByText("You're out with Sam Other, around 11:00 AM.", { selector: ".own-loop" }),
    ).toBeInTheDocument();
  });

  it("puts a caddie back from a loop at the back of the line", async () => {
    const loops = createLocalLoopStore();
    const today = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");
    const date = `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`;
    await loops.checkIn(date, { caddieKey: "A-6", caddieName: "Andy A" });
    await loops.checkIn(date, { caddieKey: "B-38", caddieName: "Ella Hilton" });
    lastWeekPoints({ "A-6": 15 });
    openAppAs(master, loops);
    await userEvent.click(screen.getByRole("button", { name: "Today" }));
    await userEvent.type(screen.getByLabelText("Whose group?"), "Pat Golfer");
    await userEvent.type(screen.getByLabelText("About what time?"), "8");
    await userEvent.click(screen.getByRole("button", { name: "Add group" }));
    await userEvent.click(screen.getByRole("button", { name: "Send Andy A out with Pat Golfer at 8:00 AM" }));
    await userEvent.click(screen.getByRole("button", { name: "Andy A is back" }));
    const names = within(screen.getByRole("region", { name: "Up next" }))
      .getAllByRole("listitem")
      .map((item) => item.textContent);
    expect(names[0]).toMatch(/Ella Hilton/);
    expect(names[1]).toMatch(/Andy A.*back from loop 1/);
  });

  it("shows caddies the board, but not the caddie master's controls", async () => {
    openAppAs(ella, createLocalLoopStore());
    await userEvent.click(screen.getByRole("button", { name: "Today" }));
    expect(screen.getByText("You're not checked in today. See the caddie master.")).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Roll call" })).toBeNull();
    expect(screen.queryByLabelText("Whose group?")).toBeNull();
  });
});

describe("who's up next", () => {
  const entry = (caddieKey: string, changes: Partial<RollCallEntry> = {}): RollCallEntry => ({
    caddieKey,
    caddieName: caddieKey,
    checkedInAt: "2099-06-01T12:00:00Z",
    status: "available",
    loops: 0,
    returnedAt: null,
    ...changes,
  });

  it("orders by last week's points, ties to the better number, Rats after, and leaves out caddies who are out", () => {
    const points = new Map([
      ["B-5", 10],
      ["A-2", 10],
      ["H-1", 4],
    ]);
    const queue = upNext(
      [entry("H-1"), entry("rat:riley"), entry("B-5"), entry("A-2"), entry("B-9", { status: "out", loops: 1 })],
      points,
    );
    expect(queue.map((e) => e.caddieKey)).toEqual(["A-2", "B-5", "H-1", "rat:riley"]);
  });

  it("puts caddies back from a loop behind everyone who hasn't been out, in the order they came back", () => {
    const queue = upNext(
      [
        entry("A-1", { loops: 1, returnedAt: "2099-06-01T15:00:00Z" }),
        entry("B-7", { loops: 1, returnedAt: "2099-06-01T14:00:00Z" }),
        entry("B-20"),
      ],
      new Map([["A-1", 30]]),
    );
    expect(queue.map((e) => e.caddieKey)).toEqual(["B-20", "B-7", "A-1"]);
  });
});
