// The same person can use two clubs, like a member of Butterfield and Butler, or a caddie at both (Leo, 2026-12-06).
// Each club has its own copy of the app and approves its own people; Switch club moves between them, and the first
// page lists the person's own clubs first. Butler and LaGrange are listed for testing and have no copy yet.
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { createLocalAccountService } from "./accounts";
import App from "./App";
import { CLUB_DIRECTORY, rememberClubs, switchLink } from "./club";
import { createBrowserRatingStore } from "./ratingStore";
import { testAccount } from "./testAccounts";

const member = testAccount("member", { uid: "pat", name: "Pat Golfer" });

function clubNames(heading: string): string[] {
  return within(screen.getByRole("region", { name: heading }))
    .getAllByRole("button")
    .map((button) => button.querySelector("strong")?.textContent ?? "");
}

afterEach(() => window.history.replaceState(null, "", "/"));

describe("more than one club", () => {
  it("lists Butterfield, Butler, and LaGrange on the first page", () => {
    render(<App store={createBrowserRatingStore()} accounts={createLocalAccountService(null)} />);
    expect(clubNames("Pick your club")).toEqual([
      "Butterfield Country Club",
      "Butler Country Club",
      "LaGrange Country Club",
    ]);
  });

  it("lets a signed-in member switch clubs, with this club under Your clubs (finish line)", async () => {
    render(<App store={createBrowserRatingStore()} accounts={createLocalAccountService(member)} />);
    await userEvent.click(screen.getByRole("button", { name: "Switch club" }));
    expect(clubNames("Your clubs")).toEqual(["Butterfield Country Club"]);
    expect(clubNames("Other clubs")).toEqual(["Butler Country Club", "LaGrange Country Club"]);

    // Butler has no copy of the app yet, so it says so, with a way back.
    await userEvent.click(screen.getByRole("button", { name: /Butler Country Club/ }));
    expect(
      screen.getByText("Butler Country Club isn't on Club in One yet. Ask the club's staff about it."),
    ).toBeVisible();
    await userEvent.click(screen.getByRole("button", { name: "‹ Back to the clubs" }));

    // Picking this club goes straight back in.
    await userEvent.click(screen.getByRole("button", { name: /Butterfield Country Club/ }));
    expect(screen.getByRole("heading", { name: "Welcome, Pat" })).toBeInTheDocument();
  });

  it("remembers the clubs handed along by Switch club from another club's copy", () => {
    window.history.replaceState(null, "", "/?clubs=Butler%20Country%20Club");
    render(<App store={createBrowserRatingStore()} accounts={createLocalAccountService(null)} />);
    expect(clubNames("Your clubs")).toEqual(["Butler Country Club"]);
    // The address bar is tidied: the club list isn't left in the link.
    expect(window.location.search).toBe("");
  });

  it("hands this person's clubs along in the link to another club's copy", () => {
    rememberClubs(["Butterfield Country Club", "Butler Country Club"]);
    expect(switchLink("https://lagrange.example/")).toBe(
      "https://lagrange.example/?clubs=Butterfield+Country+Club%7CButler+Country+Club",
    );
    // Only this copy's own club is "here"; the rest go to their own copies once they have them.
    expect(CLUB_DIRECTORY.filter((listing) => listing.here).map((listing) => listing.club.name)).toEqual([
      "Butterfield Country Club",
    ]);
  });
});
