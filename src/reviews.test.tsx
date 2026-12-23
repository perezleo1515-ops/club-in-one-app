// Role features: a caddie's reviews, the patterns in them, and their projected number.
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { createLocalAccountService, type Account } from "./accounts";
import App from "./App";
import type { RatingCard } from "./ratings";
import { createBrowserRatingStore } from "./ratingStore";
import { saveRatingCards } from "./storage";
import { testAccount } from "./testAccounts";

function card(
  caddieNumber: string,
  rating: RatingCard["rating"],
  golferName: string,
  daysAgo: number,
  improvements: RatingCard["improvements"] = [],
): RatingCard {
  const submittedAt = new Date();
  submittedAt.setDate(submittedAt.getDate() - daysAgo);
  return {
    id: `${caddieNumber}-${golferName}-${daysAgo}`,
    caddieNumber,
    rating,
    improvements,
    golferName,
    submittedAt: submittedAt.toISOString(),
  };
}

beforeEach(() => {
  saveRatingCards([
    card("B-38", "Excellent", "Pat Golfer", 0, ["Lagging"]),
    card("B-38", "Good", "Sam Member", 1, ["Lagging", "Raking traps"]),
    card("B-38", "Poor", "Alex Member", 2, ["Lagging"]),
    card("A-6", "Fair", "Someone Else", 0, ["Talking"]),
  ]);
});

function renderAs(account: Account) {
  render(<App store={createBrowserRatingStore()} accounts={createLocalAccountService(account)} />);
}

describe("caddie reviews", () => {
  it("lets the caddie master look up any caddie's reviews (role features finish line)", async () => {
    renderAs(testAccount("master"));
    await userEvent.click(screen.getByRole("button", { name: "Reviews" }));
    expect(screen.getByText(/Type a caddie's name or number/)).toBeInTheDocument();

    // Type part of her name and tap the suggestion, like on the rating card.
    await userEvent.type(screen.getByLabelText("Caddie name or number"), "ella");
    await userEvent.click(screen.getByRole("button", { name: /Ella Hilton B-38/ }));
    // Newest first, with the member who wrote each one.
    const reviews = within(screen.getByRole("region", { name: /All reviews/ })).getAllByRole("listitem");
    expect(reviews.map((review) => review.textContent)).toEqual([
      expect.stringContaining("Excellent (+3)"),
      expect.stringContaining("Good (+2)"),
      expect.stringContaining("Poor (-5)"),
    ]);
    expect(reviews[0]).toHaveTextContent("From Pat Golfer");

    // Patterns: one of each, and Lagging comes up most.
    const ratings = within(screen.getByRole("region", { name: "Ratings" })).getAllByRole("listitem");
    expect(ratings.map((item) => item.textContent)).toEqual(["1Excellent", "1Good", "0Fair", "1Poor"]);
    const needs = within(screen.getByRole("region", { name: "Needs instruction in" })).getAllByRole("listitem");
    expect(needs[0]).toHaveTextContent("Lagging: 3 times");
    expect(needs[1]).toHaveTextContent("Raking traps: 1 time");

    // 0 season points: B-38 is a first-year B under 150, so stays B next year.
    expect(screen.getByText(/points this season/)).toHaveTextContent("Next year: B-");
  });

  it("finds a caddie by typing their number, too", async () => {
    renderAs(testAccount("master"));
    await userEvent.click(screen.getByRole("button", { name: "Reviews" }));
    await userEvent.type(screen.getByLabelText("Caddie name or number"), "b38");
    expect(screen.getByRole("heading", { name: /All reviews/ })).toHaveTextContent("(3)");
  });

  it("shows a caddie only their own reviews", () => {
    renderAs(testAccount("caddie", { name: "Ella Hilton", caddieNumber: "B-38" }));
    expect(screen.getByRole("heading", { name: "My reviews" })).toBeInTheDocument();
    expect(screen.queryByLabelText("Caddie name or number")).toBeNull();
    expect(within(screen.getByRole("region", { name: /All reviews/ })).getAllByRole("listitem")).toHaveLength(3);
    expect(screen.queryByText(/Someone Else/)).toBeNull();
  });

  it("highlights a caddie's own row on the leaderboard, even when they're outside the top 10", async () => {
    // Ella's points this week add up to 0, all dated today, so this holds on any day, including Tuesdays, when a new
    // caddie week starts (the shared ratings above put her at +3 on a Tuesday).
    saveRatingCards([card("B-38", "Good", "Pat Golfer", 0), card("B-38", "Fair", "Sam Member", 0)]);
    renderAs(testAccount("caddie", { name: "Ella Hilton", caddieNumber: "B-38" }));
    await userEvent.click(screen.getByRole("button", { name: "Leaderboard" }));
    const thisWeek = screen.getByRole("region", { name: "This week" });
    const ownRow = within(thisWeek).getByText("You").closest("tr")!;
    expect(ownRow).toHaveClass("own-row");
    expect(ownRow).toHaveTextContent("Ella Hilton");
    // Ella's 0 points this week rank her below the top 10, so her row is added after them.
    expect(within(thisWeek).getAllByRole("row")).toHaveLength(1 + 11);
  });
});
