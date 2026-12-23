// Ending the season in the app (Leo's finish line, 2026-11-30): the caddie master reviews next year's roster and ends
// the season; the roster is renumbered, a caddie's account shows their new number, a member's favorite still points at
// the same person, and the leaderboard starts fresh at zero.
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { createLocalAccountService, type Account } from "./accounts";
import App from "./App";
import type { RatingCard } from "./ratings";
import { createBrowserRatingStore } from "./ratingStore";
import { createLocalRequestStore } from "./requestStore";
import { saveRatingCards } from "./storage";
import { addDays, dateKey } from "./requests";
import { openMemberSection, testAccount } from "./testAccounts";

const master = testAccount("master", { uid: "boss", name: "Morgan Master" });
const ella = testAccount("caddie", { uid: "ella", name: "Ella Hilton", caddieNumber: "B-38" });
const pat = testAccount("member", { uid: "pat", name: "Pat Golfer", favorites: ["B-38"] });

/** Ella earns 180 points this season (60 Excellent cards), the most of any B: next year's A-1. */
function ellaHasAGreatSeason() {
  const cards: RatingCard[] = Array.from({ length: 60 }, (_, index) => ({
    id: `card-${index}`,
    caddieNumber: "B-38",
    rating: "Excellent",
    improvements: [],
    golferName: "Pat Golfer",
    golferUid: "pat",
    submittedAt: new Date(Date.now() - (index + 1) * 60_000).toISOString(),
  }));
  saveRatingCards(cards);
}

describe("ending the season", () => {
  it("waits until no caddie request is still open, so none is left under an old number (2026-11-30 review)", async () => {
    ellaHasAGreatSeason();
    const requests = createLocalRequestStore();
    await requests.add({
      memberUid: "pat",
      memberName: "Pat Golfer",
      caddieKey: "B-38",
      caddieName: "Ella Hilton",
      date: dateKey(addDays(new Date(), 2)),
      time: "09:00",
    });
    render(
      <App
        store={createBrowserRatingStore()}
        accounts={createLocalAccountService(master, [ella])}
        requests={requests}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Promotions" }));
    expect(screen.getByRole("button", { name: "End season…" })).toBeDisabled();
    expect(screen.getByText(/1 caddie request is still open/)).toBeInTheDocument();
  });

  it("warns before ending a season nobody has points in", async () => {
    render(<App store={createBrowserRatingStore()} accounts={createLocalAccountService(master)} />);
    await userEvent.click(screen.getByRole("button", { name: "Promotions" }));
    await userEvent.click(screen.getByRole("button", { name: "End season…" }));
    expect(screen.getByRole("alert")).toHaveTextContent("No caddie has any points this season");
  });

  it("renumbers everyone, moves accounts and favorites, and starts the leaderboard at zero", async () => {
    ellaHasAGreatSeason();
    const accounts = createLocalAccountService(master, [ella, pat]);
    const openAs = (account: Account) => {
      // Each person's own app, sharing one set of accounts and ratings, like the real database.
      const service = account.uid === master.uid ? accounts : { ...accounts, subscribe: signedInAs(accounts, account) };
      return render(<App store={createBrowserRatingStore()} accounts={service} />);
    };

    const masterApp = openAs(master);
    await userEvent.click(screen.getByRole("button", { name: "Promotions" }));
    const aCaddies = screen.getByRole("heading", { name: /^A caddies/ }).closest("section")!;
    expect(within(aCaddies as HTMLElement).getByRole("row", { name: /^A-1 Ella Hilton/ })).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "End season…" }));
    const confirm = screen.getByRole("group", { name: "End the season" });
    expect(confirm).toHaveTextContent("1 caddie moves to their new number");
    await userEvent.click(within(confirm).getByRole("button", { name: "Yes, end the season" }));
    expect(screen.getByRole("status")).toHaveTextContent("The season is over.");

    // The roster is renumbered: Ella is A-1 now.
    await userEvent.click(screen.getByRole("button", { name: "Roster" }));
    expect(screen.getByRole("row", { name: /^A-1 Ella Hilton/ })).toBeInTheDocument();
    // The leaderboard starts fresh: last season's 180 points don't count.
    await userEvent.click(screen.getByRole("button", { name: "Leaderboard" }));
    const yearToDate = within(screen.getByRole("region", { name: "Year to date" }));
    expect(yearToDate.queryByText("180")).toBeNull();
    masterApp.unmount();

    // Ella's account shows her new number.
    const ellaApp = openAs({ ...ella });
    expect(screen.getByText(/Signed in as Ella Hilton · Caddie A-1/)).toBeInTheDocument();
    ellaApp.unmount();

    // Pat's favorite still points at Ella, under her new number.
    openAs(pat);
    await openMemberSection("Caddie Shack");
    await userEvent.click(screen.getByRole("button", { name: "Favorites" }));
    expect(await screen.findByRole("listitem")).toHaveTextContent("Ella Hilton A-1");
  });
});

/** The account service as seen by someone else signed in: their own account, kept up to date. */
function signedInAs(accounts: ReturnType<typeof createLocalAccountService>, who: Account) {
  return (onChange: (account: Account | null) => void, onError: (message: string) => void) =>
    accounts.subscribeToAllAccounts((all) => onChange(all.find((account) => account.uid === who.uid) ?? null), onError);
}
