import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { createLocalAccountService } from "./accounts";
import App from "./App";
import { applyClubTheme, BUTTERFIELD, type ClubSettings } from "./club";
import { createBrowserRatingStore } from "./ratingStore";
import { SignInScreen } from "./SignInScreen";

describe("sign-in screen", () => {
  it("is unmistakably Butterfield: crest, name, and place (sign-in finish line)", async () => {
    render(<App store={createBrowserRatingStore()} accounts={createLocalAccountService(null)} />);
    await userEvent.click(screen.getByRole("button", { name: /Butterfield Country Club/ }));
    expect(screen.getByRole("heading", { name: "Butterfield Country Club" })).toBeInTheDocument();
    expect(screen.getByText("Oak Brook, Illinois · Est. 1920")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Butterfield Country Club crest" })).toHaveAttribute(
      "src",
      "/club-crest.png",
    );
    expect(screen.getByRole("button", { name: "Sign in with Google" })).toBeInTheDocument();
  });

  it("shows a monogram until the crest image is added", () => {
    render(<SignInScreen club={BUTTERFIELD} onSignIn={() => {}} error={null} />);
    fireEvent.error(screen.getByRole("img", { name: "Butterfield Country Club crest" }));
    const monogram = screen.getByRole("img", { name: "Butterfield Country Club crest" });
    expect(monogram).toHaveTextContent("1920B");
  });

  it("works for another club from its settings alone", () => {
    const otherClub: ClubSettings = {
      ...BUTTERFIELD,
      name: "Maple Ridge Golf Club",
      location: "Springfield, Illinois",
      founded: 1955,
    };
    render(<SignInScreen club={otherClub} onSignIn={() => {}} error={null} />);
    expect(screen.getByRole("heading", { name: "Maple Ridge Golf Club" })).toBeInTheDocument();
    expect(screen.getByText("Springfield, Illinois · Est. 1955")).toBeInTheDocument();
  });

  it("is called Club in One for every club, with the club's own name first (Leo, 2026-11-30)", () => {
    render(<SignInScreen club={BUTTERFIELD} onSignIn={() => {}} error={null} />);
    expect(screen.getByRole("heading", { name: "Club in One" })).toBeInTheDocument();
    applyClubTheme({ ...BUTTERFIELD, name: "Ridgemoor Country Club" });
    expect(document.title).toBe("Ridgemoor Country Club · Club in One");
  });
});

// Club in One first, then the club's sign-in (Leo, 2026-11-30).
describe("the Club in One first page", () => {
  const openSignedOut = () =>
    render(<App store={createBrowserRatingStore()} accounts={createLocalAccountService(null)} />);

  it("comes first, lists the clubs, and picking one shows its sign-in (finish line)", async () => {
    openSignedOut();
    expect(screen.getByRole("heading", { name: "Club in One" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Pick your club" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Sign in with Google" })).toBeNull();
    expect(document.title).toBe("Club in One");
    await userEvent.click(screen.getByRole("button", { name: /Butterfield Country Club.*Oak Brook, Illinois/ }));
    expect(screen.getByRole("button", { name: "Sign in with Google" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Butterfield Country Club" })).toBeInTheDocument();
  });

  it("remembers the club on this phone, and lets you pick a different one", async () => {
    const first = openSignedOut();
    await userEvent.click(screen.getByRole("button", { name: /Butterfield Country Club/ }));
    first.unmount();
    // Reopened: straight to Butterfield's sign-in.
    openSignedOut();
    expect(screen.getByRole("button", { name: "Sign in with Google" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "‹ Pick a different club" }));
    expect(screen.getByRole("heading", { name: "Pick your club" })).toBeInTheDocument();
  });
});
