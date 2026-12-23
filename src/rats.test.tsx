// Year in school and Rats (college caddies), following the finish line Leo agreed to on 2026-11-21.
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { createLocalAccountService, type Account } from "./accounts";
import App from "./App";
import { projectedNumbers } from "./promotions";
import { createBrowserRatingStore } from "./ratingStore";
import { SAMPLE, SAMPLE_ROSTER } from "./roster";
import { graduationYearFor } from "./schoolYear";
import { testAccount } from "./testAccounts";

function renderAs(account: Account, otherAccounts: Account[] = []) {
  const accounts = createLocalAccountService(account, otherAccounts);
  render(<App store={createBrowserRatingStore()} accounts={accounts} />);
  return accounts;
}

const collegeYear = () => graduationYearFor("Freshman in college", new Date());
const highSchoolYear = () => graduationYearFor("Sophomore in high school", new Date());

describe("year in school", () => {
  it("asks a new caddie their grade while they wait for approval, and saves it", async () => {
    const accounts = renderAs(testAccount("pending", { name: "Jamie College" }));
    await userEvent.click(screen.getByLabelText("Yes, I caddie"));
    await userEvent.selectOptions(screen.getByLabelText(/What grade are you in/), "Freshman in college");
    await userEvent.click(screen.getByLabelText("Yes, I'm returning"));
    await userEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(screen.getByRole("status")).toHaveTextContent("Saved: Freshman in college, returning");
    let saved: Account | null = null;
    accounts.subscribe(
      (account) => (saved = account),
      () => {},
    );
    expect(saved).toMatchObject({ signedUpAs: "caddie", graduationYear: collegeYear(), returningCaddie: true });
  });

  it("saves a member's answer right away and asks them nothing more", async () => {
    const accounts = renderAs(testAccount("pending", { name: "Pat Golfer" }));
    await userEvent.click(screen.getByLabelText("No, I'm a member"));
    expect(screen.queryByLabelText(/What grade are you in/)).toBeNull();
    expect(await screen.findByRole("status")).toHaveTextContent("Saved.");
    let signedUpAs: string | undefined;
    accounts.subscribe(
      (account) => (signedUpAs = account?.signedUpAs),
      () => {},
    );
    expect(signedUpAs).toBe("member");
  });

  it("won't save without a grade, or without saying new or returning", async () => {
    renderAs(testAccount("pending"));
    await userEvent.click(screen.getByLabelText("Yes, I caddie"));
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(screen.getByRole("status")).toHaveTextContent("Pick your grade first.");

    await userEvent.selectOptions(screen.getByLabelText(/What grade are you in/), "Junior in high school");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(screen.getByRole("status")).toHaveTextContent("Say whether you're new this year or returning.");
  });
});

describe("Rats", () => {
  it("shows the caddie master a college caddie as a Rat and approves them without a number", async () => {
    renderAs(testAccount("master"), [
      testAccount("pending", {
        uid: "rat",
        name: "Jamie College",
        signedUpAs: "caddie",
        graduationYear: collegeYear(),
      }),
      testAccount("pending", {
        uid: "kid",
        name: "Riley School",
        signedUpAs: "caddie",
        graduationYear: highSchoolYear(),
      }),
    ]);
    await userEvent.click(screen.getByRole("button", { name: "Accounts" }));
    const waiting = screen.getByRole("region", { name: /Waiting for approval/ });
    const jamie = within(waiting).getByText("Jamie College").closest("li")!;
    expect(within(jamie as HTMLElement).getByText("Rat (college)")).toBeInTheDocument();

    // A Rat has no caddie number to pick, but a high school caddie does.
    expect(screen.queryByLabelText("Which caddie is Jamie College?")).toBeNull();
    expect(screen.getByLabelText("Which caddie is Riley School?")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Approve Jamie College" }));
    expect(screen.getByText("Now: Rat (college caddie)")).toBeInTheDocument();

    // Jamie is on the roster, under Rats, with no number.
    await userEvent.click(screen.getByRole("button", { name: "Roster" }));
    const rats = screen.getByRole("region", { name: /Rats/ });
    expect(within(rats).getByRole("heading")).toHaveTextContent("Rats (6)");
    expect(within(rats).getByText("Jamie College")).toBeInTheDocument();
  });

  it("can't be rated, because Rats aren't on the numbered roster", () => {
    expect(SAMPLE.search("Jamie College")).toEqual([]);
  });

  it("gives a Rat account the leaderboard, requests, today's loops, and roster, but no reviews or rating form", () => {
    renderAs(testAccount("rat", { name: "Jamie College" }));
    const tabs = within(screen.getByRole("navigation"))
      .getAllByRole("button")
      .map((button) => button.textContent);
    expect(tabs).toEqual(["Leaderboard", "Requests", "Today", "Roster"]);
    expect(screen.queryByLabelText("Caddy number")).toBeNull();
  });

  it("moves caddies who will be in college next summer to Becoming Rats in the preview", async () => {
    const [firstCollegeFreshman] = SAMPLE_ROSTER.filter((caddie) => caddie.graduationYear !== undefined);
    renderAs(testAccount("master"));
    await userEvent.click(screen.getByRole("button", { name: "Promotions" }));

    const becomingRats = screen.getByRole("region", { name: /Becoming Rats/ });
    expect(within(becomingRats).getByRole("heading")).toHaveTextContent("Becoming Rats (2)");
    expect(within(becomingRats).getByText(new RegExp(firstCollegeFreshman.name))).toBeInTheDocument();
    // They have no number in next year's lists.
    const honors = screen.getByRole("heading", { name: /Honor caddies/ }).closest("section")!;
    expect(within(honors as HTMLElement).queryByText(firstCollegeFreshman.name)).toBeNull();
    // Their own "next year" shows Rat instead of a number.
    expect(projectedNumbers([], SAMPLE_ROSTER).get(firstCollegeFreshman.number)).toBe("Rat");
  });
});
