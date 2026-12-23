// Caddie master rating edits, following the finish line Leo agreed to on 2026-11-21.
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { createLocalAccountService } from "./accounts";
import App from "./App";
import { describeEdit } from "./ratings";
import { createBrowserRatingStore } from "./ratingStore";
import { testAccount } from "./testAccounts";

const leo = testAccount("master", { name: "Leo Perez" });

function renderAsMaster() {
  const store = createBrowserRatingStore();
  render(<App store={store} accounts={createLocalAccountService(leo)} />);
  return store;
}

/** The caddie master enters a paper card on the Rate tab. */
async function enterCard(caddie: string, rating: string, member: string) {
  await userEvent.click(screen.getByRole("button", { name: "Rate a caddie" }));
  await userEvent.type(screen.getByLabelText("Caddy number"), caddie);
  await userEvent.click(screen.getByLabelText(rating));
  await userEvent.type(screen.getByLabelText("Member's name"), member);
  await userEvent.click(screen.getByRole("button", { name: "Deposit card" }));
}

async function openReviewsFor(caddie: string) {
  await userEvent.click(screen.getByRole("button", { name: "Reviews" }));
  const box = screen.getByLabelText("Caddie name or number");
  await userEvent.clear(box);
  await userEvent.type(box, caddie);
}

const reviewsList = () => screen.getByRole("region", { name: /All reviews/ });
const history = () => screen.getByRole("region", { name: /Change history/ });

describe("rating edits", () => {
  it("changes a rating with a reason, updates points, and records it (finish line)", async () => {
    renderAsMaster();
    await enterCard("B-38", "Good", "Pat Golfer");
    await openReviewsFor("B-38");
    expect(screen.getByText(/\+2 points this season/)).toBeInTheDocument();

    const review = within(reviewsList()).getByRole("listitem");
    await userEvent.click(within(review).getByRole("button", { name: "Edit" }));
    await userEvent.click(within(review).getByLabelText("Poor"));
    await userEvent.type(within(review).getByLabelText(/Reason/), "Golfer tapped the wrong rating");
    await userEvent.click(within(review).getByRole("button", { name: "Save changes" }));

    expect(screen.getByText(/-5 points this season/)).toBeInTheDocument();
    expect(within(reviewsList()).getByText("Edited")).toBeInTheDocument();
    const entries = within(history()).getAllByRole("listitem");
    const editEntry = entries.find((entry) => entry.textContent?.includes("Rating edited"))!;
    expect(editEntry).toHaveTextContent("Rating: Good → Poor");
    expect(editEntry).toHaveTextContent("By Leo Perez · Reason: Golfer tapped the wrong rating");
  });

  it("won't save an edit without a reason, or with nothing changed", async () => {
    renderAsMaster();
    await enterCard("B-38", "Good", "Pat Golfer");
    await openReviewsFor("B-38");
    const review = within(reviewsList()).getByRole("listitem");
    await userEvent.click(within(review).getByRole("button", { name: "Edit" }));
    await userEvent.click(within(review).getByRole("button", { name: "Save changes" }));

    const problems = within(review).getByRole("alert");
    expect(problems).toHaveTextContent("Say why you're changing it.");
    expect(problems).toHaveTextContent("Nothing has changed yet.");
    expect(screen.getByText(/\+2 points this season/)).toBeInTheDocument();
  });

  it("deletes a rating with a reason: it stops counting but stays in the history", async () => {
    renderAsMaster();
    await enterCard("B-38", "Excellent", "Pat Golfer");
    await openReviewsFor("B-38");
    const review = within(reviewsList()).getByRole("listitem");
    await userEvent.click(within(review).getByRole("button", { name: "Delete" }));
    await userEvent.type(within(review).getByLabelText(/Reason/), "Entered twice");
    await userEvent.click(within(review).getByRole("button", { name: "Delete rating" }));

    expect(within(reviewsList()).getByText("No reviews yet this season.")).toBeInTheDocument();
    expect(screen.getByText(/\b0 points this season/)).toBeInTheDocument();
    expect(within(history()).getByText("Rating deleted")).toBeInTheDocument();
    expect(history()).toHaveTextContent("B-38 Ella Hilton: Excellent from Pat Golfer");
    expect(history()).toHaveTextContent("Reason: Entered twice");
  });

  it("moves a rating to the right caddie, and its points with it", async () => {
    renderAsMaster();
    await enterCard("B-38", "Excellent", "Pat Golfer");
    await openReviewsFor("B-38");
    const review = within(reviewsList()).getByRole("listitem");
    await userEvent.click(within(review).getByRole("button", { name: "Edit" }));
    const caddieBox = within(review).getByLabelText("Caddie");
    await userEvent.clear(caddieBox);
    await userEvent.type(caddieBox, "B-1");
    await userEvent.type(within(review).getByLabelText(/Reason/), "Card was for B-1");
    await userEvent.click(within(review).getByRole("button", { name: "Save changes" }));

    expect(within(reviewsList()).getByText("No reviews yet this season.")).toBeInTheDocument();
    expect(history()).toHaveTextContent("Caddie: B-38 Ella Hilton → B-1 Aadi Randall");
    await openReviewsFor("B-1");
    expect(screen.getByText(/\+3 points this season/)).toBeInTheDocument();
  });

  it("records paper cards the caddie master enters", async () => {
    renderAsMaster();
    await enterCard("B-38", "Fair", "Pat Golfer");
    await userEvent.click(screen.getByRole("button", { name: "Reviews" }));
    expect(within(history()).getByText("Paper card entered")).toBeInTheDocument();
    expect(history()).toHaveTextContent("B-38 Ella Hilton: Fair from Pat Golfer");
  });

  it("shows a caddie only the current version, with no edit tools or history", async () => {
    const store = createBrowserRatingStore();
    const first = render(<App store={store} accounts={createLocalAccountService(leo)} />);
    await enterCard("B-38", "Good", "Pat Golfer");
    await openReviewsFor("B-38");
    const review = within(reviewsList()).getByRole("listitem");
    await userEvent.click(within(review).getByRole("button", { name: "Edit" }));
    await userEvent.click(within(review).getByLabelText("Excellent"));
    await userEvent.type(within(review).getByLabelText(/Reason/), "Member asked to change it");
    await userEvent.click(within(review).getByRole("button", { name: "Save changes" }));
    first.unmount();

    const ella = testAccount("caddie", { name: "Ella Hilton", caddieNumber: "B-38" });
    render(<App store={store} accounts={createLocalAccountService(ella)} />);
    const ellasReview = within(reviewsList()).getByRole("listitem");
    expect(ellasReview).toHaveTextContent("Excellent (+3)");
    expect(within(ellasReview).queryByText("Edited")).toBeNull();
    expect(within(ellasReview).queryByRole("button", { name: "Edit" })).toBeNull();
    expect(screen.queryByRole("region", { name: /Change history/ })).toBeNull();
  });
});

describe("describeEdit", () => {
  it("lists only what changed, in words", () => {
    const before = { caddieNumber: "B-38", rating: "Good" as const, improvements: [], golferName: "Pat" };
    const after = { ...before, rating: "Poor" as const, improvements: ["Raking traps" as const] };
    expect(describeEdit(before, after, (number) => number)).toEqual([
      "Rating: Good → Poor",
      "Needs instruction in: none → Raking traps",
    ]);
  });

  it("records a changed member name, and several boxes in order (found by the mutation check)", () => {
    const before = {
      caddieNumber: "B-38",
      rating: "Good" as const,
      improvements: ["Raking traps" as const, "Talking" as const],
      golferName: "Pat",
    };
    const after = { ...before, improvements: [], golferName: "Pat Golfer" };
    expect(describeEdit(before, after, (number) => number)).toEqual([
      "Needs instruction in: Raking traps, Talking → none",
      "Member: Pat → Pat Golfer",
    ]);
  });
});
