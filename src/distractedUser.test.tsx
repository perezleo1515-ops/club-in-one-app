// How the app should treat a golfer who is tired, rushed, or distracted right after a round:
// messy typing, double taps, skipped steps, changed minds, and wandering off mid-card.
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App";
import { signedInAsMaster } from "./testAccounts";
import { createBrowserRatingStore, type RatingStore } from "./ratingStore";

let user: ReturnType<typeof userEvent.setup>;

beforeEach(() => {
  user = userEvent.setup();
  render(<App store={createBrowserRatingStore()} accounts={signedInAsMaster()} />);
});

const caddieField = () => screen.getByLabelText("Caddy number");
const submitButton = () => screen.getByRole("button", { name: "Deposit card" });

async function fillCard(caddie: string, rating: string | null, golferName: string) {
  await user.type(caddieField(), caddie);
  if (rating) {
    await user.click(screen.getByLabelText(rating));
  }
  if (golferName) {
    await user.type(screen.getByLabelText("Member's name"), golferName);
  }
}

/** Ella Hilton's points this week, as shown on the leaderboard. */
async function ellaPointsThisWeek(): Promise<string> {
  await user.click(screen.getByRole("button", { name: "Leaderboard" }));
  const thisWeek = screen.getByRole("region", { name: "This week" });
  const row = within(thisWeek).getByText("Ella Hilton").closest("tr")!;
  return row.cells[2].textContent ?? "";
}

describe("a distracted golfer", () => {
  it("can type the number with spaces and no dash", async () => {
    await fillCard("  b 38 ", "Good", "Pat Golfer");
    await user.click(submitButton());
    expect(screen.getByRole("status")).toHaveTextContent("Ella Hilton (B-38) was rated Good");
  });

  it("can type the name in all capitals", async () => {
    await fillCard("ELLA HILTON", "Good", "Pat Golfer");
    await user.click(submitButton());
    expect(screen.getByRole("status")).toHaveTextContent("Ella Hilton (B-38)");
  });

  it("sees suggestions while typing a full name", async () => {
    await user.type(caddieField(), "Ella H");
    expect(screen.getByRole("button", { name: /Ella Hilton/ })).toBeInTheDocument();
  });

  it("still finds the caddie after a small typo in the name", async () => {
    await user.type(caddieField(), "Ela Hilton");
    expect(screen.getByRole("button", { name: /Ella Hilton/ })).toBeInTheDocument();
  });

  it("only saves one rating when Submit is tapped twice quickly", async () => {
    await fillCard("B-38", "Excellent", "Pat Golfer");
    await user.dblClick(submitButton());
    expect(await ellaPointsThisWeek()).toBe("+3");
  });

  it("only saves one rating when Submit is tapped twice while the database is slow", async () => {
    // Swap in an app whose store takes a moment to save, like Firestore on weak signal.
    cleanup();
    const add = vi.fn(() => new Promise<void>((resolve) => setTimeout(resolve, 50)));
    const slowStore: RatingStore = {
      ...createBrowserRatingStore(),
      kind: "shared",
      subscribe: (onChange) => (onChange([]), () => {}),
      add,
    };
    render(<App store={slowStore} accounts={signedInAsMaster()} />);
    await fillCard("B-38", "Excellent", "Pat Golfer");
    await user.dblClick(submitButton());
    expect(add).toHaveBeenCalledTimes(1);
  });

  it("keeps the card filled in when they forget to pick a rating", async () => {
    await fillCard("B-38", null, "Pat Golfer");
    await user.click(submitButton());
    expect(screen.getByRole("alert")).toHaveTextContent("Choose a rating");
    expect(caddieField()).toHaveValue("B-38");
    expect(screen.getByLabelText("Member's name")).toHaveValue("Pat Golfer");
  });

  it("is told to tap their caddie when they typed only a first name", async () => {
    await fillCard("Ella", "Good", "Pat Golfer");
    await user.click(submitButton());
    expect(screen.getByRole("alert")).toHaveTextContent("Tap your caddie in the list");
  });

  it("gets the rating they picked last after changing their mind", async () => {
    await fillCard("B-38", "Excellent", "Pat Golfer");
    await user.click(screen.getByLabelText("Poor"));
    await user.click(submitButton());
    expect(screen.getByRole("status")).toHaveTextContent("was rated Poor (-5)");
  });

  it("is asked for their name when they type only spaces", async () => {
    await fillCard("B-38", "Good", "   ");
    await user.click(submitButton());
    expect(screen.getByRole("alert")).toHaveTextContent("Enter your name");
  });

  it("finds their half-filled card still there after checking the leaderboard", async () => {
    await user.type(caddieField(), "B-38");
    await user.click(screen.getByLabelText("Excellent"));
    await user.click(screen.getByRole("button", { name: "Leaderboard" }));
    await user.click(screen.getByRole("button", { name: "Rate a caddie" }));

    expect(caddieField()).toHaveValue("B-38");
    expect(screen.getByLabelText("Excellent")).toBeChecked();
  });

  // Found by the AI golfer walkthrough on 2026-11-16.
  it("sees an error go away once they fix what it asked for", async () => {
    await fillCard("B-38", "Good", "");
    await user.click(submitButton());
    expect(screen.getByRole("alert")).toHaveTextContent("Enter your name");

    await user.type(screen.getByLabelText("Member's name"), "Pat Golfer");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("doesn't still see the last thank-you while filling out the next card", async () => {
    await fillCard("B-38", "Good", "Pat Golfer");
    await user.click(submitButton());
    expect(screen.getByRole("status")).toHaveTextContent("Thanks!");

    await user.type(caddieField(), "Leo");
    expect(screen.queryByText(/Thanks!/)).toBeNull();
  });
});
