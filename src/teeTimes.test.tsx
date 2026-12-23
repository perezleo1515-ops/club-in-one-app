// Tee times (Leo, 2026-12-07): members book an open time with partners instead of calling the pro shop, and the golf
// pro runs the tee sheet.
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { createLocalAccountService, type Account } from "./accounts";
import App from "./App";
import { createBrowserRatingStore } from "./ratingStore";
import { createLocalTeeTimeStore, type TeeTimeStore } from "./teeTimeStore";
import { describePlayers, groupProblem, teeTimesOfDay, timesBetween, DEFAULT_TEE_SHEET_SETTINGS } from "./teeTimes";
import { openMemberSection, testAccount } from "./testAccounts";

const pat = testAccount("member", { uid: "pat", name: "Pat Golfer" });
const lee = testAccount("member", { uid: "lee", name: "Lee Smith" });
const kim = testAccount("member", { uid: "kim", name: "Kim Park" });
const pro = testAccount("pro", { uid: "pro", name: "Pro Pete" });

function openAppAs(account: Account, teeTimes: TeeTimeStore) {
  return render(
    <App store={createBrowserRatingStore()} accounts={createLocalAccountService(account)} teeTimes={teeTimes} />,
  );
}

async function openTeeTimes() {
  await openMemberSection("Course");
  await userEvent.click(screen.getByRole("button", { name: "Tee Times" }));
}

const times = () => within(screen.getByRole("group", { name: "Time" }));

describe("tee times", () => {
  it("books tomorrow at 9:10 with a member and a guest, which the partner sees and nobody else can take (finish line)", async () => {
    const sheet = createLocalTeeTimeStore(undefined, [{ uid: "lee", name: "Lee Smith" }]);
    const patApp = openAppAs(pat, sheet);
    await openTeeTimes();
    await userEvent.click(screen.getByRole("button", { name: "Tomorrow" }));
    await userEvent.click(times().getByRole("button", { name: "9:10 AM" }));
    await userEvent.type(screen.getByLabelText("Add a member"), "lee");
    await userEvent.click(screen.getByRole("button", { name: "Lee Smith" }));
    await userEvent.type(screen.getByLabelText("Add a guest"), "Sam Guest");
    await userEvent.click(screen.getByRole("button", { name: "Add guest" }));
    await userEvent.click(screen.getByRole("button", { name: "Book 9:10 AM · threesome" }));
    expect(screen.getByRole("status")).toHaveTextContent("You're booked");
    const yours = within(screen.getByRole("region", { name: "Your tee times" }));
    expect(yours.getByText("Tomorrow at 9:10 AM")).toBeInTheDocument();
    expect(yours.getByText("Pat Golfer, Lee Smith, and Sam Guest (guest)")).toBeInTheDocument();
    patApp.unmount();

    // Lee was added, so it's on Lee's account too, but only Pat can cancel it.
    const leeApp = openAppAs(lee, sheet);
    await openTeeTimes();
    const leeSees = within(screen.getByRole("region", { name: "Your tee times" }));
    expect(leeSees.getByText("Booked by Pat Golfer")).toBeInTheDocument();
    expect(leeSees.queryByRole("button", { name: /^Cancel/ })).toBeNull();
    leeApp.unmount();

    // Someone else sees the time taken, with no names.
    const kimApp = openAppAs(kim, sheet);
    await openTeeTimes();
    await userEvent.click(screen.getByRole("button", { name: "Tomorrow" }));
    expect(times().getByRole("button", { name: "9:10 AM, Taken" })).toBeDisabled();
    expect(screen.queryByText(/Pat Golfer/)).toBeNull();
    kimApp.unmount();

    // Pat cancels, and the time opens again.
    openAppAs(pat, sheet);
    await openTeeTimes();
    await userEvent.click(screen.getByRole("button", { name: "Cancel tee time Tomorrow at 9:10 AM" }));
    await userEvent.click(screen.getByRole("button", { name: "Yes, cancel 9:10 AM" }));
    expect(screen.getByText("No upcoming tee times.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Tomorrow" }));
    expect(times().getByRole("button", { name: "9:10 AM" })).toBeEnabled();
  });

  it("opens the caddie request form on the tee time's day and time when Request a caddie is ticked", async () => {
    openAppAs(pat, createLocalTeeTimeStore());
    await openTeeTimes();
    await userEvent.click(screen.getByRole("button", { name: "Tomorrow" }));
    await userEvent.click(times().getByRole("button", { name: "10:00 AM" }));
    await userEvent.click(screen.getByLabelText("Request a caddie"));
    await userEvent.click(screen.getByRole("button", { name: "Book 10:00 AM · single" }));
    expect(screen.getByRole("heading", { name: "Request a caddie" })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(/Your tee time is booked for .* at 10:00 AM. Now pick/);
    expect(screen.getByLabelText("About what time?")).toHaveValue("10:00 AM");
    expect(screen.getByText("✓ 10:00 AM")).toBeInTheDocument();
  });

  it("lets the pro see every group and block times for an event, which members then can't book", async () => {
    const sheet = createLocalTeeTimeStore();
    const today = new Date();
    const tomorrow = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
    const tomorrowKey = `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, "0")}-${String(
      tomorrow.getDate(),
    ).padStart(2, "0")}`;
    await sheet.book({
      date: tomorrowKey,
      time: "08:10",
      bookedByUid: "lee",
      bookedByName: "Lee Smith",
      players: [{ name: "Lee Smith", uid: "lee" }],
    });

    const proApp = openAppAs(pro, sheet);
    await userEvent.click(screen.getByRole("button", { name: "Tee sheet" }));
    await userEvent.selectOptions(screen.getByLabelText("Day"), tomorrowKey);
    expect(screen.getByText("1 group booked.")).toBeInTheDocument();
    expect(screen.getByText(/^Lee Smith/).closest("li")).toHaveTextContent("8:10 AMLee Smith · single");
    await userEvent.type(screen.getByLabelText("From"), "8:00");
    await userEvent.type(screen.getByLabelText("To"), "8:30");
    await userEvent.type(screen.getByLabelText("What it's for"), "Member-guest");
    await userEvent.click(screen.getByRole("button", { name: "Block these times" }));
    // 8:00, 8:20, and 8:30 are blocked; Lee's 8:10 group stays.
    expect(screen.getByRole("status")).toHaveTextContent(
      "Blocked 3 times on Tomorrow. 1 already booked or blocked was left alone.",
    );
    expect(screen.getAllByText("Blocked: Member-guest")).toHaveLength(3);
    proApp.unmount();

    openAppAs(pat, sheet);
    await openTeeTimes();
    await userEvent.click(screen.getByRole("button", { name: "Tomorrow" }));
    expect(times().getByRole("button", { name: "8:00 AM, Member-guest" })).toBeDisabled();
    expect(times().getByRole("button", { name: "8:40 AM" })).toBeEnabled();
  });

  it("lets the pro change the tee sheet's hours and spacing", async () => {
    const sheet = createLocalTeeTimeStore();
    openAppAs(pro, sheet);
    await userEvent.click(screen.getByRole("button", { name: "Tee sheet settings" }));
    await userEvent.clear(screen.getByLabelText("First tee time"));
    await userEvent.type(screen.getByLabelText("First tee time"), "6:30 am");
    await userEvent.selectOptions(screen.getByLabelText("Time between tee times"), "8 minutes");
    await userEvent.click(screen.getByRole("button", { name: "Save settings" }));
    expect(screen.getByRole("status")).toHaveTextContent("Saved.");
    let saved = DEFAULT_TEE_SHEET_SETTINGS;
    sheet.subscribeSettings(
      (settings) => (saved = settings),
      () => {},
    );
    expect(saved).toMatchObject({ firstTime: "06:30", intervalMinutes: 8 });
  });

  it("works out the day's times, a block's times, and who's in a group", () => {
    const settings = { ...DEFAULT_TEE_SHEET_SETTINGS, firstTime: "07:00", lastTime: "07:30", intervalMinutes: 10 };
    expect(teeTimesOfDay(settings)).toEqual(["07:00", "07:10", "07:20", "07:30"]);
    expect(timesBetween(settings, "07:05", "07:20")).toEqual(["07:10", "07:20"]);
    expect(
      groupProblem([
        { name: "Lee Smith", uid: "lee" },
        { name: "lee smith", uid: null },
      ]),
    ).toBe("That player is already in your group.");
    expect(groupProblem([1, 2, 3, 4].map((n) => ({ name: `Guest ${n}`, uid: null })))).toBe(
      "A group is up to four players.",
    );
    expect(
      describePlayers([
        { name: "Pat Golfer", uid: "pat" },
        { name: "Sam", uid: null },
      ]),
    ).toBe("Pat Golfer and Sam (guest)");
  });
});
