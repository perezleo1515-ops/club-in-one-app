// Today's official: only the golf pro sets it, and everyone sees it live (Leo, 2026-11-23).
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { createLocalAccountService, type Account } from "./accounts";
import App from "./App";
import { createLocalOfficialStore, type OfficialStore } from "./officials";
import { createBrowserRatingStore } from "./ratingStore";
import { addDays, dateKey } from "./requests";
import { openMemberSection, testAccount } from "./testAccounts";

const pro = testAccount("pro", { name: "Pat Pro" });
const member = testAccount("member", { name: "Mia Member" });
const today = dateKey(new Date());

function renderAs(account: Account, officials: OfficialStore) {
  render(
    <App store={createBrowserRatingStore()} accounts={createLocalAccountService(account)} officials={officials} />,
  );
}

const header = () => screen.getByRole("banner");

describe("today's official", () => {
  it("lets the pro set it, and shows it in the header and on the Course tab (finish line)", async () => {
    const officials = createLocalOfficialStore();
    renderAs(pro, officials);
    expect(within(header()).getByText("Today's official: not set yet")).toBeInTheDocument();

    await userEvent.selectOptions(screen.getByLabelText("First nine"), "Blue");
    await userEvent.selectOptions(screen.getByLabelText("Second nine"), "White");
    await userEvent.click(screen.getByRole("button", { name: "Save official" }));

    expect(screen.getByRole("status")).toHaveTextContent("Blue → White. Everyone's app shows it now.");
    expect(within(header()).getByText("Today's official: Blue → White")).toBeInTheDocument();
    expect(screen.getByText(/set by Pat Pro at/)).toBeInTheDocument();
    // The Course tab opens on the first nine of the official.
    expect(screen.getByRole("heading", { name: "Blue · Hole 1" })).toBeInTheDocument();
  });

  it("reaches a member's open app without a reload, and members can't change it", async () => {
    const officials = createLocalOfficialStore();
    renderAs(member, officials);
    await openMemberSection("Course");
    expect(screen.queryByRole("button", { name: "Save official" })).toBeNull();
    expect(screen.getByRole("heading", { name: "Red · Hole 1" })).toBeInTheDocument();

    await act(() => officials.set(today, { first: "White", second: "Red" }, { uid: "pro-uid", name: "Pat Pro" }));
    expect(within(header()).getByText("Today's official: White → Red")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "White · Hole 1" })).toBeInTheDocument();
  });

  it("shows caddies the official too", async () => {
    const officials = createLocalOfficialStore();
    await officials.set(today, { first: "Red", second: "Blue" }, { uid: "pro-uid", name: "Pat Pro" });
    renderAs(testAccount("caddie", { caddieNumber: "B-38" }), officials);
    expect(within(header()).getByText("Today's official: Red → Blue")).toBeInTheDocument();
  });

  it("lets the pro set a day ahead without changing today", async () => {
    const officials = createLocalOfficialStore();
    renderAs(pro, officials);
    const tomorrow = dateKey(addDays(new Date(), 1));
    fireEvent.change(screen.getByLabelText("Day"), { target: { value: tomorrow } });
    expect(await screen.findByText(/: not set yet\./)).toBeInTheDocument();
    await userEvent.selectOptions(screen.getByLabelText("First nine"), "Red");
    await userEvent.selectOptions(screen.getByLabelText("Second nine"), "White");
    await userEvent.click(screen.getByRole("button", { name: "Save official" }));
    expect(screen.getByRole("status")).toHaveTextContent("Red → White");
    expect(within(header()).getByText("Today's official: not set yet")).toBeInTheDocument();
  });

  it("won't save the same nine twice, or a missing nine", async () => {
    renderAs(pro, createLocalOfficialStore());
    await userEvent.click(screen.getByRole("button", { name: "Save official" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Pick the first nine and the second nine.");
    await userEvent.selectOptions(screen.getByLabelText("First nine"), "Blue");
    await userEvent.selectOptions(screen.getByLabelText("Second nine"), "Blue");
    await userEvent.click(screen.getByRole("button", { name: "Save official" }));
    expect(screen.getByRole("alert")).toHaveTextContent("The first and second nines have to be different.");
  });
});

describe("the golf pro's account", () => {
  it("has the Course tab, with the control for setting the official, and the tee sheet (Leo, 2026-12-07)", () => {
    renderAs(pro, createLocalOfficialStore());
    const tabs = within(screen.getByRole("navigation"))
      .getAllByRole("button")
      .map((tab) => tab.textContent);
    expect(tabs).toEqual(["Course", "Tee sheet", "Tee sheet settings"]);
    expect(screen.getByRole("heading", { name: "Set the official" })).toBeInTheDocument();
    expect(screen.getByText(/Golf pro/)).toBeInTheDocument();
  });
});

describe("changing the role of someone who's signed in", () => {
  it("switches their open app to the new role's screens (found by the browser tests, 2026-11-23)", async () => {
    const accounts = createLocalAccountService(testAccount("member", { uid: "pat", name: "Pat Pro" }));
    render(<App store={createBrowserRatingStore()} accounts={accounts} officials={createLocalOfficialStore()} />);
    expect(screen.getByRole("heading", { name: "Welcome, Pat" })).toBeInTheDocument();

    await act(() => accounts.updateAccount("pat", { role: "pro" }));
    expect(screen.getByRole("heading", { name: "Set the official" })).toBeInTheDocument();
  });
});
