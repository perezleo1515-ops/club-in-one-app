// Milestone 3: each role sees only its own screens. New accounts are approved by their own office (Leo, 2026-12-06):
// the caddie master for caddies and Rats, the membership office for members, and the Club manager for club staff.
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { createLocalAccountService, type Account, type AccountService } from "./accounts";
import App from "./App";
import { createBrowserRatingStore } from "./ratingStore";
import { loadRatingCards } from "./storage";
import { openMemberSection, testAccount } from "./testAccounts";

function renderAs(account: Account | null, otherAccounts: Account[] = []) {
  const accounts = createLocalAccountService(account, otherAccounts);
  render(<App store={createBrowserRatingStore()} accounts={accounts} />);
  return accounts;
}

/** The tab names in the navigation, or [] when there's no navigation. */
function tabNames(): string[] {
  const nav = screen.queryByRole("navigation");
  return nav
    ? within(nav)
        .getAllByRole("button")
        .map((button) => button.textContent ?? "")
    : [];
}

describe("roles", () => {
  it("asks people who aren't signed in to sign in, and shows nothing else", async () => {
    renderAs(null);
    await userEvent.click(screen.getByRole("button", { name: /Butterfield Country Club/ }));
    expect(screen.getByRole("button", { name: "Sign in with Google" })).toBeInTheDocument();
    expect(tabNames()).toEqual([]);
    expect(screen.queryByLabelText("Caddy number")).toBeNull();
  });

  it("tells a new account it's waiting for the caddie master", () => {
    renderAs(testAccount("pending", { name: "New Golfer" }));
    expect(screen.getByRole("heading", { name: "Waiting for approval" })).toBeInTheDocument();
    expect(tabNames()).toEqual([]);
  });

  it("shows a member a home screen with four sections, and the rating card with their name filled in", async () => {
    renderAs(testAccount("member", { name: "Pat Golfer" }));
    expect(screen.getByRole("heading", { name: "Welcome, Pat" })).toBeInTheDocument();
    for (const section of ["Course", "Caddie Shack", "Clubhouse", "Pro Shop"]) {
      expect(screen.getByRole("button", { name: new RegExp(`^${section}`) })).toBeInTheDocument();
    }
    expect(tabNames()).toEqual([]);

    await openMemberSection("Caddie Shack");
    expect(tabNames()).toEqual(["‹ Home", "Rate a caddie", "Pay card", "Request a caddie", "Favorites"]);
    expect(screen.queryByLabelText("Member's name")).toBeNull();
    // Their name is already on the "Member's name" line of the card.
    expect(screen.getByText("Pat Golfer")).toHaveClass("paper-signature");

    await userEvent.type(screen.getByLabelText("Caddy number"), "B-38");
    await userEvent.click(screen.getByLabelText("Good"));
    await userEvent.click(screen.getByRole("button", { name: "Deposit card" }));
    expect(loadRatingCards()[0]).toMatchObject({ golferName: "Pat Golfer", golferUid: "member-uid" });
  });

  it("gives members a Course section with Holes, Scorecard, Halfway House, and Tee Times (Leo, 2026-11-23)", async () => {
    renderAs(testAccount("member", { name: "Pat Golfer" }));
    await openMemberSection("Course");
    expect(tabNames()).toEqual(["‹ Home", "Holes", "Scorecard", "Halfway House", "Tee Times"]);
    // Course opens on the holes.
    expect(screen.getByRole("heading", { name: "Red · Hole 1" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Halfway House" }));
    expect(screen.getByText(/The menu isn't up yet/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Tee Times" }));
    expect(screen.getByText(/Book a tee time/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Scorecard" }));
    expect(screen.getByRole("heading", { name: "Start a round" })).toBeInTheDocument();
  });

  it("shows members the Clubhouse (dinner reservations) and the Pro Shop", async () => {
    renderAs(testAccount("member", { name: "Pat Golfer" }));
    await openMemberSection("Clubhouse");
    expect(screen.getByRole("heading", { name: "Dinner at the Clubhouse" })).toBeInTheDocument();
    await openMemberSection("Pro Shop");
    expect(screen.getByText(/Nothing for sale yet/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "‹ Home" }));
    expect(screen.getByRole("heading", { name: "Welcome, Pat" })).toBeInTheDocument();
  });

  it("shows pro shop staff their orders, items, and categories, and nothing else", () => {
    renderAs(testAccount("proshop", { name: "Sam Shopkeeper" }));
    expect(tabNames()).toEqual(["Orders", "Items", "Categories"]);
    expect(screen.getByText(/Signed in as Sam Shopkeeper · Pro shop staff/)).toBeInTheDocument();
  });

  it("shows a caddie their reviews, the leaderboard, and the roster, but no rating form", () => {
    renderAs(testAccount("caddie", { name: "Ella Hilton", caddieNumber: "B-38" }));
    expect(tabNames()).toEqual(["My reviews", "Requests", "Today", "Leaderboard", "Roster"]);
    expect(screen.queryByLabelText("Caddy number")).toBeNull();
    expect(screen.getByText(/Signed in as Ella Hilton · Caddie B-38/)).toBeInTheDocument();
  });

  it("shows the shack screen the leaderboard and today's loops", () => {
    renderAs(testAccount("shack", { name: "Caddie shack" }));
    expect(tabNames()).toEqual(["Leaderboard", "Today"]);
    expect(screen.getByRole("heading", { name: "Leaderboard" })).toBeInTheDocument();
  });

  it("lets the caddie master approve and link a caddie, and leaves members to the membership office", async () => {
    const people = [
      testAccount("pending", { uid: "friend", name: "Sam Friend", signedUpAs: "member" }),
      testAccount("pending", { uid: "caddie", name: "Ella Hilton", signedUpAs: "caddie", graduationYear: 2100 }),
    ];
    const accounts = createLocalAccountService(testAccount("master", { name: "Leo Perez" }), people);
    const masterApp = render(<App store={createBrowserRatingStore()} accounts={accounts} />);
    await userEvent.click(screen.getByRole("button", { name: "Accounts" }));
    const waiting = () => screen.getByRole("region", { name: /Waiting for approval/ });
    // Only the caddie: the member isn't the caddie master's to approve.
    expect(within(waiting()).getAllByRole("listitem")).toHaveLength(1);
    expect(screen.queryByText("Sam Friend")).toBeNull();
    // A high school caddie only needs their number picked.
    await userEvent.type(screen.getByLabelText("Which caddie is Ella Hilton?"), "B-38");
    await userEvent.click(screen.getByRole("button", { name: "Approve Ella Hilton" }));
    expect(within(waiting()).getByText("Nobody is waiting.")).toBeInTheDocument();
    expect(
      within(screen.getByRole("region", { name: /Approved/ })).getByText("Now: Caddie (B-38 Ella Hilton)"),
    ).toBeInTheDocument();
    masterApp.unmount();

    // The membership office approves the member, and sees no caddies.
    const office = testAccount("staff", { uid: "office", name: "Mo Office", duties: ["membership"] });
    render(<App store={createBrowserRatingStore()} accounts={signedInAs(accounts, office)} />);
    // One duty, so no tabs: straight to the members list.
    expect(screen.getByRole("heading", { name: "Members" })).toBeInTheDocument();
    expect(screen.queryByText("Ella Hilton")).toBeNull();
    expect(within(waiting()).getByText("Signed up as a member")).toBeInTheDocument();
    // No role menu: Approve gives the role they signed up for.
    expect(screen.queryByLabelText("Role for Sam Friend")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Approve Sam Friend" }));
    expect(within(screen.getByRole("region", { name: /Approved/ })).getByText("Now: Member")).toBeInTheDocument();
  });

  it("won't approve a caddie account without a caddie number", async () => {
    renderAs(testAccount("master"), [
      testAccount("pending", { uid: "someone", name: "Someone", signedUpAs: "caddie", graduationYear: 2100 }),
    ]);
    await userEvent.click(screen.getByRole("button", { name: "Accounts" }));
    await userEvent.click(screen.getByRole("button", { name: "Approve Someone" }));
    expect(screen.getByText("Pick which caddie this account belongs to first.")).toBeInTheDocument();
  });

  it("waits to approve until the person says who they are (Leo, 2026-11-30)", async () => {
    const office = testAccount("staff", { name: "Mo Office", duties: ["membership"] });
    const accounts = renderAs(office, [testAccount("pending", { uid: "new", name: "New Person" })]);
    expect(screen.getByRole("button", { name: "Approve New Person" })).toBeDisabled();
    expect(screen.getByText(/Waiting for them to say whether they caddie/)).toBeInTheDocument();

    // They answer from their phone that they caddie, so they move to the caddie master's list.
    await act(() =>
      saveAnswerAs(accounts, "new", { signedUpAs: "caddie", graduationYear: 2100, returningCaddie: false }),
    );
    expect(screen.queryByText("New Person")).toBeNull();
  });

  it("lets the membership office decline a member, and change their mind later", async () => {
    renderAs(testAccount("staff", { name: "Mo Office", duties: ["membership"] }), [
      testAccount("pending", { uid: "stranger", name: "Stranger", signedUpAs: "member" }),
    ]);
    await userEvent.click(screen.getByRole("button", { name: "Decline Stranger" }));
    const declined = screen.getByRole("region", { name: /Declined/ });
    expect(within(declined).getByText("Stranger")).toBeInTheDocument();
    await userEvent.click(within(declined).getByRole("button", { name: "Approve Stranger" }));
    expect(screen.queryByRole("region", { name: /Declined/ })).toBeNull();
    expect(screen.getByText("Now: Member")).toBeInTheDocument();
    // Members are only ever members, so there's no role menu.
    expect(screen.queryByRole("button", { name: /Change role/ })).toBeNull();
  });

  it("lets the caddie master remove a caddie's access, with the role menu tucked away", async () => {
    renderAs(testAccount("master"), [
      testAccount("caddie", {
        uid: "ella",
        name: "Ella Hilton",
        caddieNumber: "B-38",
        signedUpAs: "caddie",
        graduationYear: 2100,
      }),
    ]);
    await userEvent.click(screen.getByRole("button", { name: "Accounts" }));
    expect(screen.queryByLabelText("Role for Ella Hilton")).toBeNull();

    await userEvent.click(screen.getByRole("button", { name: "Change role" }));
    expect(
      Array.from((screen.getByLabelText("Role for Ella Hilton") as HTMLSelectElement).options).map((o) => o.text),
    ).toEqual(["Caddie", "Rat (college caddie)", "Shack screen"]);
    await userEvent.selectOptions(screen.getByLabelText("Role for Ella Hilton"), "shack");
    await userEvent.click(screen.getByRole("button", { name: "Save role for Ella Hilton" }));
    expect(screen.getByText("Now: Shack screen")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Remove access for Ella Hilton" }));
    expect(within(screen.getByRole("region", { name: /Declined/ })).getByText("Ella Hilton")).toBeInTheDocument();
  });

  it("tells a declined account it has no access, and lets them ask again", async () => {
    renderAs(testAccount("declined", { name: "Stranger", signedUpAs: "member" }));
    expect(screen.getByRole("heading", { name: "No access" })).toBeInTheDocument();
    expect(tabNames()).toEqual([]);
    expect(screen.queryByLabelText("Caddy number")).toBeNull();

    await userEvent.click(screen.getByRole("button", { name: "Request access again" }));
    expect(await screen.findByRole("heading", { name: "Waiting for approval" })).toBeInTheDocument();
    // Their earlier answer is still there.
    expect(screen.getByLabelText("No, I'm a member")).toBeChecked();
  });

  it("switches a waiting account to its screens as soon as it's approved", async () => {
    const accounts = renderAs(testAccount("pending", { name: "New Golfer" }));
    await accounts.updateAccount("pending-uid", { role: "member" });
    expect(await screen.findByRole("heading", { name: "Welcome, New" })).toBeInTheDocument();
  });
});

/**
 * Stands in for another person answering on their own phone: the in-memory account service only saves answers for the
 * signed-in account, so this sets the answer on their stored account, then nudges the service to tell every screen.
 */
async function saveAnswerAs(
  accounts: ReturnType<typeof createLocalAccountService>,
  uid: string,
  answer: Partial<Account>,
) {
  const all = await new Promise<Account[]>((resolve) => accounts.subscribeToAllAccounts(resolve, () => {}));
  const account = all.find((candidate) => candidate.uid === uid)!;
  Object.assign(account, answer);
  await accounts.updateAccount(uid, { role: "pending" });
}

/** The same accounts, seen by someone else signed in on their own phone. */
function signedInAs(accounts: AccountService, person: Account): AccountService {
  return { ...accounts, subscribe: (onChange) => (onChange(person), () => {}) };
}
