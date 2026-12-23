// Roster editing by the caddie master, following the finish line Leo agreed to on 2026-11-21.
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { createLocalAccountService, type Account } from "./accounts";
import App from "./App";
import { createBrowserRatingStore } from "./ratingStore";
import { formatName, SAMPLE, SAMPLE_ROSTER } from "./roster";
import { graduationYearFor } from "./schoolYear";
import { testAccount } from "./testAccounts";

function renderWithRoster(account: Account, roster?: Parameters<typeof createLocalAccountService>[2]) {
  const accounts = createLocalAccountService(account, [], roster);
  render(<App store={createBrowserRatingStore()} accounts={accounts} />);
  return accounts;
}

async function openRoster() {
  await userEvent.click(screen.getByRole("button", { name: "Roster" }));
}

const master = testAccount("master", { name: "Leo Perez" });
const nextB = SAMPLE.nextNewCaddieNumber();

describe("formatName", () => {
  it("capitalizes each part of a name and tidies spaces", () => {
    expect(formatName("david ritter")).toBe("David Ritter");
    expect(formatName("  mary-kate   o'brien ")).toBe("Mary-Kate O'Brien");
  });

  it("leaves capitals that were typed on purpose", () => {
    expect(formatName("ronan McDonald")).toBe("Ronan McDonald");
  });
});

describe("roster editing", () => {
  it("has no way to type in a new caddie or Rat: they join by signing up", async () => {
    renderWithRoster(master);
    await openRoster();
    expect(screen.queryByLabelText(/Add a caddie/)).toBeNull();
    expect(screen.queryByLabelText("Add a Rat")).toBeNull();
  });

  it("renames a caddie, keeping their number", async () => {
    renderWithRoster(master);
    await openRoster();
    await userEvent.click(screen.getByRole("button", { name: "Rename Ella Hilton" }));
    const nameBox = screen.getByLabelText("New name for B-38");
    await userEvent.clear(nameBox);
    await userEvent.type(nameBox, "Ella Hylton");
    await userEvent.click(screen.getByRole("button", { name: "Save name" }));

    expect(screen.getByRole("row", { name: /^B-38 Ella Hylton/ })).toBeInTheDocument();
    expect(screen.queryByText("Ella Hilton")).toBeNull();
  });

  it("removes a caddie: gone from the roster, rating card, and leaderboard, and the number isn't reused", async () => {
    renderWithRoster(master);
    // Ella has a rating before she's removed.
    await userEvent.type(screen.getByLabelText("Caddy number"), "B-38");
    await userEvent.click(screen.getByLabelText("Excellent"));
    await userEvent.type(screen.getByLabelText("Member's name"), "Pat Golfer");
    await userEvent.click(screen.getByRole("button", { name: "Deposit card" }));

    await openRoster();
    await userEvent.click(screen.getByRole("button", { name: "Remove Ella Hilton" }));
    await userEvent.click(screen.getByRole("button", { name: "Remove B-38" }));
    expect(screen.queryByRole("row", { name: /Ella Hilton/ })).toBeNull();

    await userEvent.click(screen.getByRole("button", { name: "Leaderboard" }));
    expect(screen.queryByText("Ella Hilton")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Rate a caddie" }));
    await userEvent.clear(screen.getByLabelText("Caddy number"));
    await userEvent.type(screen.getByLabelText("Caddy number"), "Ella Hilton");
    expect(screen.queryByText(/✓ Ella Hilton/)).toBeNull();
  });

  it("never hands out a removed caddie's number again", async () => {
    const bCaddies = SAMPLE_ROSTER.filter((caddie) => caddie.number.startsWith("B-"));
    const lastB = bCaddies[bCaddies.length - 1];
    const accounts = createLocalAccountService(master, [
      testAccount("pending", {
        uid: "new",
        name: "Casey Newcomer",
        signedUpAs: "caddie",
        graduationYear: graduationYearFor("Junior in high school", new Date()),
        returningCaddie: false,
      }),
    ]);
    render(<App store={createBrowserRatingStore()} accounts={accounts} />);
    await openRoster();
    await userEvent.click(screen.getByRole("button", { name: `Remove ${lastB.name}` }));
    await userEvent.click(screen.getByRole("button", { name: `Remove ${lastB.number}` }));
    // The next new caddie to be approved still gets the number after the removed one.
    await userEvent.click(screen.getByRole("button", { name: "Accounts" }));
    expect(screen.getByText(`Approving makes them ${nextB}, at the end of the B list.`)).toBeInTheDocument();
  });

  it("removes Rats", async () => {
    renderWithRoster(master);
    await openRoster();
    const rats = () => screen.getByRole("region", { name: /Rats/ });
    await userEvent.click(screen.getByRole("button", { name: "Remove Sargon Abbott" }));
    expect(within(rats()).queryByText("Sargon Abbott")).toBeNull();
    expect(within(rats()).getByRole("heading")).toHaveTextContent("Rats (4)");
  });

  it("offers to load the sample roster into an empty database, once", async () => {
    renderWithRoster(master, { caddies: [], ratNames: [] });
    await openRoster();
    await userEvent.click(screen.getByRole("button", { name: "Load the sample roster" }));

    expect(screen.getByRole("row", { name: /^B-38 Ella Hilton/ })).toBeInTheDocument();
    expect(within(screen.getByRole("region", { name: /Rats/ })).getByRole("heading")).toHaveTextContent("Rats (5)");
    expect(screen.queryByRole("button", { name: "Load the sample roster" })).toBeNull();
  });

  it("shows caddies the same roster with no editing tools", async () => {
    renderWithRoster(testAccount("caddie", { name: "Ella Hilton", caddieNumber: "B-38" }));
    await openRoster();
    expect(screen.getByRole("row", { name: "B-38 Ella Hilton" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Rename|Remove/ })).toBeNull();
    expect(screen.queryByLabelText(/Add a caddie/)).toBeNull();
  });
});
