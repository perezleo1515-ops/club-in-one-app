import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import App from "./App";
import { createLocalAccountService } from "./accounts";
import { openMemberSection, signedInAsMaster, testAccount } from "./testAccounts";
import { createBrowserRatingStore, type RatingStore } from "./ratingStore";
import { SAMPLE } from "./roster";

async function submitRating(caddieNameOrNumber: string, rating: string, golferName: string) {
  const user = userEvent.setup();
  await user.type(screen.getByLabelText("Caddy number"), caddieNameOrNumber);
  await user.click(screen.getByLabelText(rating));
  await user.type(screen.getByLabelText("Member's name"), golferName);
  await user.click(screen.getByRole("button", { name: "Deposit card" }));
}

/** The text of each row in one of the leaderboard's lists ("Last week", "This week", or "Year to date"). */
function rowsOf(listTitle: string): string[] {
  const list = screen.getByRole("region", { name: listTitle });
  return within(list)
    .getAllByRole("row")
    .slice(1)
    .map((row) => row.textContent ?? "");
}

/** Taps a leaderboard list's "Show all" button so every caddie's row is on the page. */
function showAll(listTitle: string) {
  const list = screen.getByRole("region", { name: listTitle });
  fireEvent.click(within(list).getByRole("button", { name: /^Show all/ }));
}

describe("App", () => {
  it("shows submitted ratings on the leaderboard (Milestone 1 finish line)", async () => {
    render(<App store={createBrowserRatingStore()} accounts={signedInAsMaster()} />);
    const firstYear = SAMPLE.find("B-38")!;
    const secondYear = SAMPLE.find("A-6")!;

    await submitRating("B-38", "Excellent", "Pat Golfer");
    expect(screen.getByRole("status")).toHaveTextContent(`${firstYear.name} (B-38) was rated Excellent (+3)`);
    await submitRating("A-6", "Poor", "Sam Golfer");

    await userEvent.click(screen.getByRole("button", { name: "Leaderboard" }));
    showAll("This week");
    const thisWeek = rowsOf("This week");
    expect(thisWeek[0]).toBe(`1B-38${firstYear.name}+3`);
    expect(thisWeek[thisWeek.length - 1]).toBe(`139A-6${secondYear.name}-5`);
    expect(rowsOf("Year to date")[0]).toMatch(new RegExp(`^1B-38${firstYear.name}\\+3`));
  });

  it("ranks each leaderboard list by its own points and shows unrated caddies with 0", async () => {
    render(<App store={createBrowserRatingStore()} accounts={signedInAsMaster()} />);
    await submitRating("A-6", "Good", "Pat Golfer");
    await userEvent.click(screen.getByRole("button", { name: "Leaderboard" }));

    // Nobody was rated last week, so everyone ties at 0 and is listed by the better number (H-1 first).
    showAll("Last week");
    const lastWeek = rowsOf("Last week");
    expect(lastWeek).toHaveLength(139);
    expect(lastWeek[0]).toBe(`1H-1${SAMPLE.find("H-1")!.name}0`);
    expect(rowsOf("This week")[0]).toBe(`1A-6${SAMPLE.find("A-6")!.name}+2`);
    // Everyone else ties for 2nd this week.
    expect(rowsOf("This week")[1]).toMatch(/^2H-1/);
  });

  it("shows each caddie's projected number for next year in the year-to-date list only", async () => {
    render(<App store={createBrowserRatingStore()} accounts={signedInAsMaster()} />);
    await submitRating("A-6", "Excellent", "Pat Golfer");
    await userEvent.click(screen.getByRole("button", { name: "Leaderboard" }));

    // A-6's 3 points beat the top B's 0, so A-6 is projected to be next year's H-1.
    const yearToDate = screen.getByRole("region", { name: "Year to date" });
    expect(within(yearToDate).getByRole("columnheader", { name: "Next year" })).toBeInTheDocument();
    expect(rowsOf("Year to date")[0]).toBe(`1A-6${SAMPLE.find("A-6")!.name}+3H-1`);
    const thisWeek = screen.getByRole("region", { name: "This week" });
    expect(within(thisWeek).queryByRole("columnheader", { name: "Next year" })).toBeNull();
  });

  it("shows only the top 10 in each list on every screen until Show all is tapped", async () => {
    render(<App store={createBrowserRatingStore()} accounts={signedInAsMaster()} />);
    await userEvent.click(screen.getByRole("button", { name: "Leaderboard" }));
    const yearToDate = screen.getByRole("region", { name: "Year to date" });

    expect(rowsOf("Year to date")).toHaveLength(10);
    await userEvent.click(within(yearToDate).getByRole("button", { name: "Show all 139" }));
    expect(rowsOf("Year to date")).toHaveLength(139);
    await userEvent.click(within(yearToDate).getByRole("button", { name: "Show top 10" }));
    expect(rowsOf("Year to date")).toHaveLength(10);
  });

  it("shows the caddie's name while the golfer types the number", async () => {
    render(<App store={createBrowserRatingStore()} accounts={signedInAsMaster()} />);
    const caddieField = screen.getByLabelText("Caddy number");
    await userEvent.type(caddieField, "h3");
    expect(screen.getByText(`✓ ${SAMPLE.find("H-3")!.name} (H-3)`)).toBeInTheDocument();

    await userEvent.clear(caddieField);
    await userEvent.type(caddieField, "A-60");
    expect(screen.getByText("No caddie matches that name or number")).toBeInTheDocument();
  });

  it("gives the same caddie points whether the golfer types the name or the number", async () => {
    render(<App store={createBrowserRatingStore()} accounts={signedInAsMaster()} />);
    await submitRating("Ella Hilton", "Excellent", "Pat Golfer");
    expect(screen.getByRole("status")).toHaveTextContent("Ella Hilton (B-38) was rated Excellent (+3)");
    await submitRating("b38", "Good", "Sam Golfer");

    await userEvent.click(screen.getByRole("button", { name: "Leaderboard" }));
    expect(rowsOf("This week")[0]).toBe("1B-38Ella Hilton+5");
  });

  it("suggests caddies for a partial name and fills in the one tapped", async () => {
    render(<App store={createBrowserRatingStore()} accounts={signedInAsMaster()} />);
    const caddieField = screen.getByLabelText("Caddy number");
    await userEvent.type(caddieField, "aarav");
    await userEvent.click(screen.getByRole("button", { name: "Aarav Sheridan H-3" }));

    expect(caddieField).toHaveValue("Aarav Sheridan");
    expect(screen.getByText("✓ Aarav Sheridan (H-3)")).toBeInTheDocument();
  });

  it("shows each suggested caddie's photo with their name and number (photo finish line)", async () => {
    render(<App store={createBrowserRatingStore()} accounts={signedInAsMaster()} />);
    const leo = SAMPLE.find("Leo Perez")!;
    const caddieField = screen.getByLabelText("Caddy number");
    await userEvent.type(caddieField, "Leo");

    const suggestion = screen.getByRole("button", { name: `Leo Perez ${leo.number}` });
    expect(suggestion.querySelector("img")).toHaveAttribute("src", "/caddie-photos/leo-perez.jpg");

    await userEvent.click(suggestion);
    expect(caddieField).toHaveValue("Leo Perez");
    const match = screen.getByText(`✓ Leo Perez (${leo.number})`).parentElement!;
    expect(match.querySelector("img")).toHaveAttribute("src", "/caddie-photos/leo-perez.jpg");
  });

  it("shows a caddie's initials when they have no photo yet", async () => {
    render(<App store={createBrowserRatingStore()} accounts={signedInAsMaster()} />);
    await userEvent.type(screen.getByLabelText("Caddy number"), "Leo");
    const suggestion = screen.getByRole("button", { name: /Leo Perez/ });

    fireEvent.error(suggestion.querySelector("img")!);
    expect(suggestion.querySelector("img")).toBeNull();
    expect(suggestion).toHaveTextContent("LP");
  });

  it("explains what is missing instead of saving an incomplete card", async () => {
    render(<App store={createBrowserRatingStore()} accounts={signedInAsMaster()} />);
    await userEvent.click(screen.getByRole("button", { name: "Deposit card" }));
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("Enter your caddie's name or number");
    expect(alert).toHaveTextContent("Choose a rating");
    expect(alert).toHaveTextContent("Enter your name");

    await userEvent.click(screen.getByRole("button", { name: "Leaderboard" }));
    expect(screen.getByText(/No points yet this year/)).toBeInTheDocument();
  });

  it("shows the full roster with Honor caddies first", async () => {
    render(<App store={createBrowserRatingStore()} accounts={signedInAsMaster()} />);
    await userEvent.click(screen.getByRole("button", { name: "Roster" }));

    const headings = screen.getAllByRole("heading", { level: 3 }).map((heading) => heading.textContent);
    expect(headings).toEqual(["Honor caddies (22)", "A caddies (23)", "B caddies (94)", "Rats (5)"]);
    expect(screen.getByRole("row", { name: /^B-38 Ella Hilton/ })).toBeInTheDocument();
    // Rats are listed by name, with no number (the caddie master also sees a Remove button after each name).
    const rats = within(screen.getByRole("region", { name: /Rats/ })).getAllByRole("listitem");
    expect(rats.map((rat) => rat.firstChild?.textContent)).toEqual([
      "Annabel Truman",
      "Dylan Malone",
      "Josie Bellamy",
      "Sargon Abbott",
      "Will Galloway",
    ]);
  });

  it("previews next year's roster from this year's ratings", async () => {
    render(<App store={createBrowserRatingStore()} accounts={signedInAsMaster()} />);
    await submitRating("A-6", "Excellent", "Pat Golfer");
    await userEvent.click(screen.getByRole("button", { name: "Promotions" }));

    // With no B caddie over 0 points, A-6's 3 points beat the top B score, so A-6 is next year's H-1.
    expect(screen.getByRole("row", { name: /^H-1 .* A-6 3$/ })).toBeInTheDocument();
    expect(screen.getByText(/Top B score:/)).toHaveTextContent("Top B score: 0.");
  });

  it("can preview promotions with sample points", async () => {
    render(<App store={createBrowserRatingStore()} accounts={signedInAsMaster()} />);
    await userEvent.click(screen.getByRole("button", { name: "Promotions" }));
    await userEvent.click(screen.getByLabelText(/Preview with sample points/));

    expect(screen.getAllByText("↑ Promoted").length).toBeGreaterThan(0);
    expect(screen.getByRole("heading", { name: /Not returning/ })).not.toHaveTextContent("(0)");
  });

  it("keeps ratings after the page reloads", async () => {
    const { unmount } = render(<App store={createBrowserRatingStore()} accounts={signedInAsMaster()} />);
    await submitRating("H-3", "Good", "Alex Golfer");
    unmount();

    render(<App store={createBrowserRatingStore()} accounts={signedInAsMaster()} />);
    await userEvent.click(screen.getByRole("button", { name: "Leaderboard" }));
    expect(rowsOf("Year to date")[0]).toMatch(/^1H-3/);
  });

  it("lets a member favorite a caddie after rating them (favorites finish line)", async () => {
    // One account service plays the database, so favorites survive the reload below.
    const patsAccount = createLocalAccountService(testAccount("member", { name: "Pat Golfer" }));
    const { unmount } = render(<App store={createBrowserRatingStore()} accounts={patsAccount} />);
    await openMemberSection("Caddie Shack");
    await userEvent.type(screen.getByLabelText("Caddy number"), "B-38");
    await userEvent.click(screen.getByLabelText("Excellent"));
    await userEvent.click(screen.getByRole("button", { name: "Deposit card" }));
    await userEvent.click(screen.getByRole("button", { name: "Add Ella Hilton to favorites" }));
    expect(screen.getByRole("button", { name: "Remove Ella Hilton from favorites" })).toHaveTextContent("★ Favorite");

    await userEvent.click(screen.getByRole("button", { name: "Favorites" }));
    expect(screen.getByRole("listitem")).toHaveTextContent("Ella Hilton B-38");

    // Still there after a reload, and removable from the Favorites page.
    unmount();
    render(<App store={createBrowserRatingStore()} accounts={patsAccount} />);
    await openMemberSection("Caddie Shack");
    await userEvent.click(screen.getByRole("button", { name: "Favorites" }));
    await userEvent.click(screen.getByRole("button", { name: "Remove Ella Hilton from favorites" }));
    expect(screen.getByText(/No favorites yet/)).toBeInTheDocument();
  });

  it("keeps each member's favorites to their own account, even in the same browser", async () => {
    // Leo found every new member account showing his favorite (2026-11-21): favorites were saved per browser.
    const pat = createLocalAccountService(testAccount("member", { uid: "pat", name: "Pat Golfer" }));
    const { unmount } = render(<App store={createBrowserRatingStore()} accounts={pat} />);
    await openMemberSection("Caddie Shack");
    await userEvent.type(screen.getByLabelText("Caddy number"), "B-38");
    await userEvent.click(screen.getByLabelText("Excellent"));
    await userEvent.click(screen.getByRole("button", { name: "Deposit card" }));
    await userEvent.click(screen.getByRole("button", { name: "Add Ella Hilton to favorites" }));
    unmount();

    const sam = createLocalAccountService(testAccount("member", { uid: "sam", name: "Sam Friend" }));
    render(<App store={createBrowserRatingStore()} accounts={sam} />);
    await openMemberSection("Caddie Shack");
    await userEvent.click(screen.getByRole("button", { name: "Favorites" }));
    expect(screen.getByText(/No favorites yet/)).toBeInTheDocument();
  });

  it("offers favorites first in the rating form", async () => {
    render(<App store={createBrowserRatingStore()} accounts={signedInAsMaster()} />);
    const emmaFaley = SAMPLE.find("Emma Fairbanks")!;
    await submitRating("Emma Fairbanks", "Good", "Pat Golfer");
    await userEvent.click(screen.getByRole("button", { name: "Add Emma Fairbanks to favorites" }));

    // Before typing, favorites are one tap away.
    await userEvent.click(screen.getByRole("button", { name: `Emma Fairbanks ${emmaFaley.number} favorite` }));
    expect(screen.getByLabelText("Caddy number")).toHaveValue("Emma Fairbanks");

    // When typing, the favorite comes before other matches (Emma Dorsey is earlier in the roster).
    await userEvent.clear(screen.getByLabelText("Caddy number"));
    await userEvent.type(screen.getByLabelText("Caddy number"), "emma");
    const suggestionNames = screen
      .getAllByRole("button")
      .map((button) => button.textContent ?? "")
      .filter((text) => text.startsWith("Emma"));
    expect(suggestionNames[0]).toMatch(/^Emma Fairbanks/);
    expect(suggestionNames[1]).toMatch(/^Emma Dorsey/);
  });

  it("matches the club's paper rating card (UI finish line)", () => {
    render(<App store={createBrowserRatingStore()} accounts={signedInAsMaster()} />);
    expect(screen.getByRole("heading", { name: "Confidential Caddy Rating" })).toBeInTheDocument();
    expect(screen.getByText(/carefully grade this part of the card/)).toBeInTheDocument();

    const ratings = screen.getByRole("group", { name: /carefully grade/ });
    expect(
      within(ratings)
        .getAllByRole("radio")
        .map((radio) => radio.closest("label")?.textContent),
    ).toEqual(["Excellent", "Good", "Fair", "Poor"]);
    // Typed from Leo's photo of the card: left column top to bottom, then the right column.
    const needs = screen.getByRole("group", { name: "Caddy needs instruction in:" });
    expect(
      within(needs)
        .getAllByRole("checkbox")
        .map((box) => box.closest("label")?.textContent),
    ).toEqual([
      "Replacing divots",
      "Raking traps",
      "Locating ball",
      "Taking flag",
      "Cleaning ball",
      "Cleaning clubs",
      "Courtesy",
      "Talking",
      "Lagging",
      "Swinging clubs",
      "Appearance",
      "Attentiveness",
    ]);
  });

  describe("with a shared database", () => {
    /** A stand-in for the Firestore store that never finishes loading, fails to load, or fails to save. */
    function fakeStore(overrides: Partial<RatingStore>): RatingStore {
      return {
        ...createBrowserRatingStore(),
        kind: "shared",
        subscribe: () => () => {},
        add: () => Promise.resolve(),
        ...overrides,
      };
    }

    it("says ratings are loading until the database answers", async () => {
      render(<App store={fakeStore({})} accounts={signedInAsMaster()} />);
      await userEvent.click(screen.getByRole("button", { name: "Leaderboard" }));
      expect(screen.getByRole("status")).toHaveTextContent("Loading ratings…");
      expect(screen.queryByText(/saved in this browser only/)).toBeNull();
    });

    it("explains when ratings can't be loaded", async () => {
      const store = fakeStore({
        subscribe: (_onChange, onError) => {
          onError("Couldn't load ratings. Check your internet connection, then reload the page.");
          return () => {};
        },
      });
      render(<App store={store} accounts={signedInAsMaster()} />);
      await userEvent.click(screen.getByRole("button", { name: "Leaderboard" }));
      expect(screen.getByRole("alert")).toHaveTextContent("Couldn't load ratings");
    });

    it("keeps the golfer's card filled in when saving fails", async () => {
      const store = fakeStore({
        subscribe: (onChange) => {
          onChange([]);
          return () => {};
        },
        add: () =>
          Promise.reject(new Error("Your rating couldn't be saved. Check your internet connection and try again.")),
      });
      render(<App store={store} accounts={signedInAsMaster()} />);
      await submitRating("B-38", "Excellent", "Pat Golfer");

      expect(screen.getByRole("alert")).toHaveTextContent("couldn't be saved");
      expect(screen.getByLabelText("Caddy number")).toHaveValue("B-38");
      expect(screen.getByRole("button", { name: "Deposit card" })).toBeEnabled();
    });

    it("shows Saving… while the database confirms, then thanks the golfer", async () => {
      let finishSaving = () => {};
      const store = fakeStore({
        subscribe: (onChange) => {
          onChange([]);
          return () => {};
        },
        add: () => new Promise<void>((resolve) => (finishSaving = resolve)),
      });
      render(<App store={store} accounts={signedInAsMaster()} />);
      await submitRating("B-38", "Excellent", "Pat Golfer");
      expect(screen.getByRole("button", { name: "Saving…" })).toBeDisabled();

      await act(async () => finishSaving());
      expect(screen.getByRole("status")).toHaveTextContent("Ella Hilton (B-38) was rated Excellent");
    });
  });
});
