// Club staff can do several duties (Leo, 2026-12-06: "I want a club staff to be able to perform multiple duties, like
// halfway house, clubhouse, and pro shop"), set by the Club manager, not the caddie master ("Their job is to take care
// of the caddies").
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { createLocalAccountService, dutiesOf, officeFor, type Account, type AccountService } from "./accounts";
import App from "./App";
import { createBrowserRatingStore } from "./ratingStore";
import { testAccount } from "./testAccounts";

const manager = testAccount("manager", { uid: "gm", name: "Morgan Manager" });

function openApp(accounts: AccountService) {
  return render(<App store={createBrowserRatingStore()} accounts={accounts} />);
}

async function accountOf(accounts: AccountService, uid: string): Promise<Account> {
  const all = await new Promise<Account[]>((resolve) => accounts.subscribeToAllAccounts(resolve, () => {}));
  return all.find((account) => account.uid === uid)!;
}

function tabNames(): string[] {
  const nav = screen.queryByRole("navigation");
  return nav
    ? within(nav)
        .getAllByRole("button")
        .map((button) => button.textContent ?? "")
    : [];
}

describe("club staff duties", () => {
  it("lets the Club manager give someone two duties, and take one away (finish line)", async () => {
    const accounts = createLocalAccountService(manager, [
      testAccount("pending", { uid: "jo", name: "Jo Staff", signedUpAs: "staff" }),
    ]);
    const managerApp = openApp(accounts);
    expect(screen.getByRole("heading", { name: "Staff" })).toBeInTheDocument();
    expect(screen.getByText("Signed up as club staff")).toBeInTheDocument();
    // A Club staff account needs at least one duty.
    await userEvent.click(screen.getByRole("button", { name: "Approve Jo Staff" }));
    expect(screen.getByText("Tick at least one thing they do.")).toBeInTheDocument();
    await userEvent.click(screen.getByLabelText("Halfway House"));
    await userEvent.click(screen.getByLabelText("Pro Shop"));
    await userEvent.click(screen.getByRole("button", { name: "Approve Jo Staff" }));
    expect(screen.getByText("Now: Club staff: Halfway House, Pro Shop")).toBeInTheDocument();
    managerApp.unmount();

    // Jo starts on a home screen with a card for each duty, and no Clubhouse.
    const joApp = openApp(createLocalAccountService(await accountOf(accounts, "jo")));
    expect(screen.getByRole("heading", { name: "Welcome, Jo" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Halfway House/ })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Clubhouse/ })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: /^Pro Shop/ }));
    expect(tabNames()).toEqual(["‹ Home", "Orders", "Items", "Categories"]);
    joApp.unmount();

    // The manager takes the pro shop away; Jo is left with the halfway house's tabs.
    openApp(accounts);
    await userEvent.click(screen.getByRole("button", { name: "Change role or duties" }));
    await userEvent.click(screen.getByLabelText("Pro Shop"));
    await userEvent.click(screen.getByRole("button", { name: "Save role for Jo Staff" }));
    expect(screen.getByText("Now: Club staff: Halfway House")).toBeInTheDocument();
    const jo = await accountOf(accounts, "jo");
    expect(dutiesOf(jo)).toEqual(["halfway"]);
  });

  it("shows staff with one duty that duty's tabs, with no home screen", () => {
    openApp(createLocalAccountService(testAccount("staff", { name: "Jo Staff", duties: ["halfway"] })));
    expect(tabNames()).toEqual(["Orders", "Menu"]);
  });

  it("tells staff with no duties yet who to ask", () => {
    openApp(createLocalAccountService(testAccount("staff", { name: "Jo Staff", duties: [] })));
    expect(screen.getByText(/haven't been given anything to do in the app yet. Ask the Club manager/)).toBeVisible();
  });

  it("keeps older one-job staff accounts working, as Club staff with that duty", () => {
    const old = testAccount("dining", { uid: "casey", name: "Casey Clubhouse" });
    expect(dutiesOf(old)).toEqual(["dining"]);
    openApp(createLocalAccountService(old));
    expect(tabNames()).toEqual(["Reservations", "Settings", "Menu", "Sections"]);
  });

  it("lets the Club manager make golf pros and caddie masters, but leaves caddies and members alone", async () => {
    const accounts = createLocalAccountService(manager, [
      testAccount("pending", { uid: "pro", name: "Pat Pro", signedUpAs: "staff" }),
      testAccount("pending", { uid: "kid", name: "Ella Hilton", signedUpAs: "caddie", graduationYear: 2100 }),
      testAccount("pending", { uid: "golfer", name: "Gail Golfer", signedUpAs: "member" }),
      testAccount("caddie", { uid: "b38", name: "Ben Caddie", caddieNumber: "B-38" }),
    ]);
    openApp(accounts);
    expect(screen.queryByText("Ella Hilton")).toBeNull();
    expect(screen.queryByText("Gail Golfer")).toBeNull();
    expect(screen.queryByText("Ben Caddie")).toBeNull();
    await userEvent.selectOptions(screen.getByLabelText("Role for Pat Pro"), "Golf pro");
    // Duties are only for Club staff.
    expect(screen.queryByLabelText("Halfway House")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Approve Pat Pro" }));
    expect(screen.getByText("Now: Golf pro")).toBeInTheDocument();
  });

  it("knows which office looks after each account", () => {
    expect(officeFor({ role: "pending", signedUpAs: "caddie" })).toBe("caddies");
    expect(officeFor({ role: "pending", graduationYear: 2100 })).toBe("caddies");
    expect(officeFor({ role: "declined", signedUpAs: "member" })).toBe("members");
    expect(officeFor({ role: "pending", signedUpAs: "staff" })).toBe("staff");
    expect(officeFor({ role: "shack" })).toBe("caddies");
    expect(officeFor({ role: "master" })).toBe("staff");
    expect(officeFor({ role: "proshop" })).toBe("staff");
  });
});
