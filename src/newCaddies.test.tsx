// New caddies join the end of the B list when approved; returning caddies are found on the roster (Leo, 2026-11-21).
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { createLocalAccountService, type Account } from "./accounts";
import App from "./App";
import { createBrowserRatingStore } from "./ratingStore";
import { SAMPLE } from "./roster";
import { graduationYearFor } from "./schoolYear";
import { testAccount } from "./testAccounts";

const juniorYear = () => graduationYearFor("Junior in high school", new Date());
const nextBNumber = SAMPLE.nextNewCaddieNumber();

function renderMasterWith(waiting: Account) {
  const accounts = createLocalAccountService(testAccount("master"), [waiting]);
  render(<App store={createBrowserRatingStore()} accounts={accounts} />);
  return accounts;
}

describe("approving caddies", () => {
  it("numbers the sample roster's next new caddie after the last B", () => {
    const bCaddies = SAMPLE.byClass().find((group) => group.title === "B caddies")!.caddies;
    const lastB = bCaddies[bCaddies.length - 1];
    expect(nextBNumber).toBe(`B-${Number(lastB.number.slice(2)) + 1}`);
  });

  it("gives a new caddie the next B number with one tap, and puts them on everyone's roster", async () => {
    renderMasterWith(
      testAccount("pending", {
        uid: "new",
        name: "Casey Newcomer",
        signedUpAs: "caddie",
        graduationYear: juniorYear(),
        returningCaddie: false,
      }),
    );
    await userEvent.click(screen.getByRole("button", { name: "Accounts" }));
    expect(screen.getByText(/New caddie/)).toBeInTheDocument();
    expect(screen.getByText(`Approving makes them ${nextBNumber}, at the end of the B list.`)).toBeInTheDocument();
    // No list of caddies to pick from.
    expect(screen.queryByLabelText("Which caddie is Casey Newcomer?")).toBeNull();

    await userEvent.click(screen.getByRole("button", { name: "Approve Casey Newcomer" }));
    expect(screen.getByText(`Now: Caddie (${nextBNumber} Casey Newcomer)`)).toBeInTheDocument();

    // They're on the roster at the end of the B list...
    await userEvent.click(screen.getByRole("button", { name: "Roster" }));
    expect(screen.getByRole("row", { name: new RegExp(`^${nextBNumber} Casey Newcomer`) })).toBeInTheDocument();
    // ...and golfers can rate them.
    await userEvent.click(screen.getByRole("button", { name: "Rate a caddie" }));
    await userEvent.type(screen.getByLabelText("Caddy number"), "Casey Newcomer");
    expect(screen.getByText(`✓ Casey Newcomer (${nextBNumber})`)).toBeInTheDocument();
  });

  it("finds a returning caddie by typing their name instead of picking from a list", async () => {
    renderMasterWith(
      testAccount("pending", {
        uid: "back",
        name: "Ella Hilton",
        signedUpAs: "caddie",
        graduationYear: juniorYear(),
        returningCaddie: true,
      }),
    );
    await userEvent.click(screen.getByRole("button", { name: "Accounts" }));
    expect(screen.getByText(/Returning caddie/)).toBeInTheDocument();

    await userEvent.type(screen.getByLabelText("Which caddie is Ella Hilton?"), "ella h");
    await userEvent.click(screen.getByRole("button", { name: /Ella Hilton B-38/ }));
    await userEvent.click(screen.getByRole("button", { name: "Approve Ella Hilton" }));

    const approved = screen.getByRole("region", { name: /Approved/ });
    expect(within(approved).getByText("Now: Caddie (B-38 Ella Hilton)")).toBeInTheDocument();
  });
});
