// Dinner reservations: members book a table in a few taps, confirmed on the spot; clubhouse staff see each night and
// set the hours and capacity (Leo, 2026-11-30).
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { createLocalAccountService, type Account } from "./accounts";
import App from "./App";
import { DEFAULT_DINING_SETTINGS, seatingState, seatingTimes, type DiningSettings } from "./dining";
import { createLocalDiningStore, type DiningStore } from "./diningStore";
import { createBrowserRatingStore } from "./ratingStore";
import { addDays, dateKey } from "./requests";
import { openMemberSection, testAccount } from "./testAccounts";

const member = testAccount("member", { uid: "pat", name: "Pat Golfer" });
const otherMember = testAccount("member", { uid: "sam", name: "Sam Other" });
const staff = testAccount("dining", { uid: "chef", name: "Casey Clubhouse" });
const tomorrow = dateKey(addDays(new Date(), 1));

function openAppAs(account: Account, dining: DiningStore) {
  return render(
    <App store={createBrowserRatingStore()} accounts={createLocalAccountService(account)} dining={dining} />,
  );
}

/** Taps − or + until the party is the size wanted, like a member would. */
async function setPartySize(size: number) {
  const party = within(screen.getByRole("group", { name: "Party size" }));
  const shown = () => Number(party.getByText(/^\d+$/).textContent);
  while (shown() !== size) {
    await userEvent.click(party.getByRole("button", { name: shown() < size ? "More guests" : "Fewer guests" }));
  }
}

async function bookTomorrow(partySize: number, time: string, notes = "") {
  await openMemberSection("Clubhouse");
  await setPartySize(partySize);
  await userEvent.click(within(screen.getByRole("group", { name: "Night" })).getByRole("button", { name: /Tomorrow/ }));
  await userEvent.click(within(screen.getByRole("group", { name: "Time" })).getByRole("button", { name: time }));
  if (notes) {
    await userEvent.type(screen.getByLabelText("Occasion or requests (optional)"), notes);
  }
  await userEvent.click(screen.getByRole("button", { name: /^Reserve · / }));
}

describe("dinner reservations", () => {
  it("books a table in a few taps, and the clubhouse sees it (finish line)", async () => {
    const dining = createLocalDiningStore();
    const memberApp = openAppAs(member, dining);
    await bookTomorrow(2, "6:30 PM", "Anniversary");
    expect(screen.getByRole("status")).toHaveTextContent("You're all set: party of 2, Tomorrow at 6:30 PM.");
    const yours = within(screen.getByRole("region", { name: "Your reservations" }));
    expect(yours.getByText("Tomorrow at 6:30 PM")).toBeInTheDocument();
    expect(yours.getByText("Party of 2 · Anniversary")).toBeInTheDocument();
    // The confirmation reads like a fine restaurant's.
    const confirmed = within(screen.getByRole("status"));
    expect(confirmed.getByText("Pat Golfer")).toBeInTheDocument();
    expect(confirmed.getByText("Party of two")).toBeInTheDocument();
    expect(confirmed.getByText("We look forward to welcoming you.")).toBeInTheDocument();
    // One table a night: going back, the times give way to a note about the one already booked.
    await userEvent.click(screen.getByRole("button", { name: "Reserve another table" }));
    expect(screen.getByText(/You already have a table tomorrow at 6:30 PM/)).toBeInTheDocument();
    memberApp.unmount();

    openAppAs(staff, dining);
    await userEvent.click(
      within(screen.getByRole("group", { name: "Night" })).getByRole("button", { name: /Tomorrow/ }),
    );
    const seating = within(screen.getByRole("region", { name: "6:30 PM seating" }));
    expect(seating.getByText("2 of 20 guests")).toBeInTheDocument();
    expect(seating.getByText("Pat Golfer")).toBeInTheDocument();
    expect(seating.getByText("Party of 2 · Anniversary")).toBeInTheDocument();
  });

  it("won't book a seating that would go over capacity, and frees seats when a member cancels", async () => {
    const dining = createLocalDiningStore({ ...DEFAULT_DINING_SETTINGS, maxGuestsPerSeating: 6 });
    await dining.book(
      { memberUid: "sam", memberName: "Sam Other", date: tomorrow, time: "18:30", partySize: 4, notes: "" },
      6,
    );
    openAppAs(member, dining);
    await openMemberSection("Clubhouse");
    await setPartySize(4);
    await userEvent.click(
      within(screen.getByRole("group", { name: "Night" })).getByRole("button", { name: /Tomorrow/ }),
    );
    expect(screen.getByRole("button", { name: "6:30 PM, full" })).toBeDisabled();
    // A smaller party still fits.
    await setPartySize(2);
    expect(screen.getByRole("button", { name: "6:30 PM" })).toBeEnabled();
    await userEvent.click(screen.getByRole("button", { name: "6:30 PM" }));
    await userEvent.click(screen.getByRole("button", { name: /^Reserve · / }));
    expect(screen.getByRole("status")).toHaveTextContent("You're all set");
    await userEvent.click(screen.getByRole("button", { name: "Reserve another table" }));

    await userEvent.click(screen.getByRole("button", { name: "Cancel reservation" }));
    await userEvent.click(screen.getByRole("button", { name: "Yes, cancel" }));
    expect(
      within(screen.getByRole("region", { name: "Your reservations" })).getByText("Cancelled"),
    ).toBeInTheDocument();
    // Pat's 2 seats are free again: 4 of 6 taken, so a party of 2 fits.
    expect(screen.getByRole("button", { name: "6:30 PM" })).toBeEnabled();
  });

  it("tells a member the seating just filled if someone else booked it first", async () => {
    const dining = createLocalDiningStore({ ...DEFAULT_DINING_SETTINGS, maxGuestsPerSeating: 4 });
    await expect(
      dining.book({ memberUid: "pat", memberName: "Pat", date: tomorrow, time: "18:00", partySize: 5, notes: "" }, 4),
    ).rejects.toThrow("That time just filled up.");
  });

  it("lets the clubhouse cancel a table, and tells the member", async () => {
    const dining = createLocalDiningStore();
    await dining.book(
      { memberUid: "pat", memberName: "Pat Golfer", date: tomorrow, time: "19:00", partySize: 3, notes: "" },
      20,
    );
    const staffApp = openAppAs(staff, dining);
    await userEvent.click(
      within(screen.getByRole("group", { name: "Night" })).getByRole("button", { name: /Tomorrow/ }),
    );
    await userEvent.click(screen.getByRole("button", { name: "Cancel Pat Golfer's reservation" }));
    await userEvent.click(screen.getByRole("button", { name: "Yes, cancel" }));
    expect(screen.getByText("No reservations this night.")).toBeInTheDocument();
    staffApp.unmount();

    openAppAs(member, dining);
    const bell = screen.getByRole("button", { name: /^Notifications, / });
    expect(bell).toHaveAccessibleName("Notifications, 1 new");
    await userEvent.click(bell);
    expect(screen.getByText(/Cancelled by the clubhouse/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Notifications, / })).toHaveAccessibleName("Notifications, nothing new");
  });

  it("shows clubhouse staff a new reservation the moment it's made", async () => {
    const dining = createLocalDiningStore();
    openAppAs(staff, dining);
    await act(() =>
      dining.book(
        { memberUid: "sam", memberName: "Sam Other", date: tomorrow, time: "17:30", partySize: 4, notes: "" },
        20,
      ),
    );
    expect(screen.getByText("New reservation: Sam Other, party of 4, Tomorrow at 5:30 PM.")).toBeInTheDocument();
  });

  it("lets clubhouse staff change the hours and close a night, and members see it", async () => {
    const dining = createLocalDiningStore();
    const staffApp = openAppAs(staff, dining);
    await userEvent.click(screen.getByRole("button", { name: "Settings" }));
    const last = screen.getByLabelText("Last seating");
    await userEvent.clear(last);
    await userEvent.type(last, "7pm");
    fireEvent.change(screen.getByLabelText("Night to close"), { target: { value: tomorrow } });
    await userEvent.click(screen.getByRole("button", { name: "Close this night" }));
    await userEvent.click(screen.getByRole("button", { name: "Save settings" }));
    expect(screen.getByRole("status")).toHaveTextContent("Saved.");
    staffApp.unmount();

    openAppAs(otherMember, dining);
    await openMemberSection("Clubhouse");
    // Tonight's times now end at 7:00 PM (if it isn't already too late for them).
    expect(screen.queryByRole("button", { name: /^7:30 PM/ })).toBeNull();
    await userEvent.click(
      within(screen.getByRole("group", { name: "Night" })).getByRole("button", { name: /Tomorrow/ }),
    );
    expect(screen.getByText(/The dining room is closed tomorrow/)).toBeInTheDocument();
  });

  it("shows members the hours and the dress code staff set, under the heading (2026-12-06)", async () => {
    const dining = createLocalDiningStore();
    const staffApp = openAppAs(staff, dining);
    await userEvent.click(screen.getByRole("button", { name: "Settings" }));
    await userEvent.type(screen.getByLabelText("Dress code (optional)"), "Jackets preferred");
    await userEvent.click(screen.getByRole("button", { name: "Save settings" }));
    staffApp.unmount();

    openAppAs(otherMember, dining);
    await openMemberSection("Clubhouse");
    expect(screen.getByRole("heading", { name: "Dinner at the Clubhouse" })).toBeInTheDocument();
    expect(screen.getByText("Seatings 5:00 PM to 8:30 PM · Jackets preferred")).toBeInTheDocument();
  });

  it("refuses settings that don't make sense", async () => {
    openAppAs(staff, createLocalDiningStore());
    await userEvent.click(screen.getByRole("button", { name: "Settings" }));
    const last = screen.getByLabelText("Last seating");
    await userEvent.clear(last);
    await userEvent.type(last, "4pm");
    await userEvent.click(screen.getByRole("button", { name: "Save settings" }));
    expect(screen.getByRole("alert")).toHaveTextContent("The last seating has to be after the first.");
  });
});

describe("seatings", () => {
  const settings: DiningSettings = { ...DEFAULT_DINING_SETTINGS, firstSeating: "17:00", lastSeating: "18:30" };

  it("lists every seating from the first to the last", () => {
    expect(seatingTimes(settings)).toEqual(["17:00", "17:30", "18:00", "18:30"]);
    expect(seatingTimes({ ...settings, intervalMinutes: 60 })).toEqual(["17:00", "18:00"]);
  });

  it("closes seatings that have passed tonight, and fills at capacity", () => {
    const sixPm = new Date(2099, 5, 1, 18, 0);
    expect(seatingState(settings, "2099-06-01", "17:30", 0, 2, sixPm)).toBe("past");
    expect(seatingState(settings, "2099-06-01", "18:30", 0, 2, sixPm)).toBe("open");
    expect(seatingState(settings, "2099-06-01", "18:30", 19, 2, sixPm)).toBe("full");
    expect(seatingState(settings, "2099-06-02", "17:00", 18, 2, sixPm)).toBe("open");
  });
});

describe("a page left open past midnight (2026-11-30 review)", () => {
  it("treats every seating on a night that's already gone as past", () => {
    const afterMidnight = new Date(2099, 5, 2, 0, 5);
    expect(seatingState(DEFAULT_DINING_SETTINGS, "2099-06-01", "20:30", 0, 2, afterMidnight)).toBe("past");
  });
});
