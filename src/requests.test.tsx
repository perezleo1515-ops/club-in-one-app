// Caddie requests: the member asks, the caddie answers first, then the caddie master approves.
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { accountFlagChanges, createLocalAccountService, type Account } from "./accounts";
import App from "./App";
import { createBrowserRatingStore } from "./ratingStore";
import { addDays, applyAnswer, dateKey, parseTypedTime, type CaddieRequest } from "./requests";
import { createLocalRequestStore, type RequestStore } from "./requestStore";
import { openMemberSection, testAccount } from "./testAccounts";

const member = testAccount("member", { name: "Pat Golfer" });
const caddie = testAccount("caddie", { name: "Ella Hilton", caddieNumber: "B-38" });
const master = testAccount("master", { name: "Leo Perez" });
const otherMember = testAccount("member", { uid: "sam", name: "Sam Other" });
const ratWithAccount = testAccount("rat", { uid: "riley", name: "Riley Rat" });
const everyone = [member, caddie, master, otherMember, ratWithAccount];
const tomorrow = dateKey(addDays(new Date(), 1));

/** Signs in as `account` on its own "phone", sharing one set of requests with everyone else. */
function openAppAs(account: Account, requests: RequestStore) {
  cleanup();
  const others = everyone.filter((other) => other.uid !== account.uid);
  render(
    <App
      store={createBrowserRatingStore()}
      accounts={createLocalAccountService(account, others)}
      requests={requests}
    />,
  );
}

async function openRequestsTab(label = "Requests") {
  // Members find requests in the Caddie Shack section.
  if (label === "Request a caddie" && !screen.queryByRole("button", { name: label })) {
    await openMemberSection("Caddie Shack");
  }
  await userEvent.click(within(screen.getByRole("navigation")).getByRole("button", { name: label }));
}

async function sendRequest(caddieText: string, date: string, time: string) {
  await openRequestsTab("Request a caddie");
  await userEvent.type(screen.getByLabelText("Caddie"), caddieText);
  fireEvent.change(screen.getByLabelText("Day"), { target: { value: date } });
  fireEvent.change(screen.getByLabelText("About what time?"), { target: { value: time } });
  await userEvent.click(screen.getByRole("button", { name: "Send request" }));
}

const bell = () => screen.getByRole("button", { name: /^Notifications, / });

describe("caddie requests", () => {
  it("goes to the caddie first, then the caddie master, then back to the member (finish line)", async () => {
    const requests = createLocalRequestStore();

    openAppAs(member, requests);
    await sendRequest("B-38", tomorrow, "09:00");
    expect(screen.getByRole("status")).toHaveTextContent(/Sent! Your request for Ella Hilton .* goes to them first/);
    expect(screen.getByText("Waiting for the caddie")).toBeInTheDocument();

    // The caddie master isn't bothered until the caddie says yes.
    openAppAs(master, requests);
    expect(bell()).toHaveAccessibleName("Notifications, nothing new");

    openAppAs(caddie, requests);
    expect(bell()).toHaveAccessibleName("Notifications, 1 new");
    await userEvent.click(bell());
    expect(screen.getByText("From Pat Golfer")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /^Accept: Pat Golfer/ }));
    expect(screen.getByText("Nothing waiting on you.")).toBeInTheDocument();
    expect(bell()).toHaveAccessibleName("Notifications, nothing new");

    openAppAs(master, requests);
    expect(bell()).toHaveAccessibleName("Notifications, 1 new");
    await openRequestsTab();
    const needsApproval = screen.getByRole("region", { name: "Needs your approval" });
    expect(within(needsApproval).getByText("Pat Golfer → Ella Hilton (B-38)")).toBeInTheDocument();
    await userEvent.click(within(needsApproval).getByRole("button", { name: /^Approve: Pat Golfer/ }));

    openAppAs(member, requests);
    expect(bell()).toHaveAccessibleName("Notifications, 1 new");
    await openRequestsTab("Request a caddie");
    const mine = screen.getByRole("region", { name: "Your requests" });
    expect(within(mine).getByText("Confirmed")).toBeInTheDocument();
    expect(within(mine).getByText("New")).toBeInTheDocument();
    // Opening the list counts as seeing it.
    expect(bell()).toHaveAccessibleName("Notifications, nothing new");

    // The caddie hears about the confirmation too.
    openAppAs(caddie, requests);
    expect(bell()).toHaveAccessibleName("Notifications, 1 new");
  });

  it("never reaches the caddie master when the caddie declines", async () => {
    const requests = createLocalRequestStore();
    openAppAs(member, requests);
    await sendRequest("Ella", tomorrow, "08:30");
    // "Ella" alone needs a tap on the suggestion first.
    expect(screen.getByRole("alert")).toHaveTextContent("Tap the caddie you mean");
    await userEvent.click(screen.getByRole("button", { name: /Ella Hilton/ }));
    await userEvent.click(screen.getByRole("button", { name: "Send request" }));

    openAppAs(caddie, requests);
    await openRequestsTab();
    await userEvent.click(screen.getByRole("button", { name: /^Decline: Pat Golfer/ }));

    openAppAs(master, requests);
    expect(bell()).toHaveAccessibleName("Notifications, nothing new");
    await openRequestsTab();
    expect(
      within(screen.getByRole("region", { name: "Needs your approval" })).getByText("Nothing waiting on you."),
    ).toBeInTheDocument();

    openAppAs(member, requests);
    await openRequestsTab("Request a caddie");
    expect(screen.getByText("Declined by the caddie")).toBeInTheDocument();
  });

  it("explains what's missing or wrong before sending", async () => {
    const requests = createLocalRequestStore();
    openAppAs(member, requests);
    await sendRequest("B-38", "", "");
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("Pick the day you're playing.");
    expect(alert).toHaveTextContent("Type about what time you'd like to go out, like 8:45 or 2 pm.");

    fireEvent.change(screen.getByLabelText("Day"), { target: { value: dateKey(addDays(new Date(), -1)) } });
    fireEvent.change(screen.getByLabelText("About what time?"), { target: { value: "09:00" } });
    await userEvent.click(screen.getByRole("button", { name: "Send request" }));
    expect(screen.getByRole("alert")).toHaveTextContent("That day has already passed.");

    // Asking twice for the same caddie on the same day is caught.
    fireEvent.change(screen.getByLabelText("Day"), { target: { value: tomorrow } });
    await userEvent.click(screen.getByRole("button", { name: "Send request" }));
    await sendRequest("B-38", tomorrow, "10:00");
    expect(screen.getByRole("alert")).toHaveTextContent("You've already asked for this caddie that day.");
  });

  it("takes a typed time with one click, and shows how it read it (Leo, 2026-11-22)", async () => {
    openAppAs(member, createLocalRequestStore());
    await openRequestsTab("Request a caddie");
    await userEvent.type(screen.getByLabelText("Caddie"), "B-38");
    fireEvent.change(screen.getByLabelText("Day"), { target: { value: tomorrow } });
    const timeBox = screen.getByLabelText("About what time?");
    await userEvent.click(timeBox);
    await userEvent.keyboard("845");
    expect(timeBox).toHaveAccessibleDescription("✓ 8:45 AM");
    await userEvent.clear(timeBox);
    await userEvent.type(timeBox, "half past");
    expect(timeBox).toHaveAccessibleDescription("Not a time yet, like 8:45");
    await userEvent.clear(timeBox);
    await userEvent.type(timeBox, "1:30");
    expect(timeBox).toHaveAccessibleDescription("✓ 1:30 PM");
    await userEvent.click(screen.getByRole("button", { name: "Send request" }));
    expect(screen.getByRole("status")).toHaveTextContent("around 1:30 PM");
  });

  it("only lets members ask up to a week ahead", async () => {
    openAppAs(member, createLocalRequestStore());
    await sendRequest("B-38", dateKey(addDays(new Date(), 8)), "09:00");
    expect(screen.getByRole("alert")).toHaveTextContent("You can ask up to 7 days ahead.");
    fireEvent.change(screen.getByLabelText("Day"), { target: { value: dateKey(addDays(new Date(), 7)) } });
    await userEvent.click(screen.getByRole("button", { name: "Send request" }));
    expect(screen.getByRole("status")).toHaveTextContent(/Sent!/);
  });

  it("lets members request a Rat, who answers first if they have an account", async () => {
    const requests = createLocalRequestStore();
    openAppAs(member, requests);
    await sendRequest("Riley", tomorrow, "09:00");
    await userEvent.click(screen.getByRole("button", { name: /Riley Rat/ }));
    await userEvent.click(screen.getByRole("button", { name: "Send request" }));
    expect(screen.getByText("Riley Rat (Rat)")).toBeInTheDocument();
    expect(screen.getByText("Waiting for the caddie")).toBeInTheDocument();

    openAppAs(ratWithAccount, requests);
    expect(bell()).toHaveAccessibleName("Notifications, 1 new");
    await openRequestsTab();
    await userEvent.click(screen.getByRole("button", { name: /^Accept: Pat Golfer/ }));

    openAppAs(master, requests);
    expect(bell()).toHaveAccessibleName("Notifications, 1 new");
  });

  it("only offers caddies and Rats with an active account", async () => {
    openAppAs(member, createLocalRequestStore());
    await openRequestsTab("Request a caddie");
    // Sargon Abbott is a Rat on the roster with no account; B-12 is a caddie with no account.
    await userEvent.type(screen.getByLabelText("Caddie"), "Sargon Abbott");
    expect(
      screen.getByText("Sargon Abbott doesn't have an active account, so they can't be requested."),
    ).toBeInTheDocument();
    await userEvent.clear(screen.getByLabelText("Caddie"));
    await userEvent.type(screen.getByLabelText("Caddie"), "B-12");
    fireEvent.change(screen.getByLabelText("Day"), { target: { value: tomorrow } });
    fireEvent.change(screen.getByLabelText("About what time?"), { target: { value: "09:00" } });
    await userEvent.click(screen.getByRole("button", { name: "Send request" }));
    expect(screen.getByRole("alert")).toHaveTextContent(/doesn't have an active account/);
    // A partial name only suggests people who have signed up.
    await userEvent.clear(screen.getByLabelText("Caddie"));
    await userEvent.type(screen.getByLabelText("Caddie"), "Sargon");
    expect(screen.queryByRole("button", { name: /Sargon Abbott/ })).toBeNull();
  });

  it("books a confirmed caddie for the day: others' requests are declined, and nobody can ask again", async () => {
    const requests = createLocalRequestStore();
    openAppAs(member, requests);
    await sendRequest("B-38", tomorrow, "09:00");
    openAppAs(otherMember, requests);
    await sendRequest("B-38", tomorrow, "13:00");

    openAppAs(caddie, requests);
    await openRequestsTab();
    await userEvent.click(screen.getByRole("button", { name: /^Accept: Pat Golfer/ }));
    openAppAs(master, requests);
    await openRequestsTab();
    await userEvent.click(screen.getByRole("button", { name: /^Approve: Pat Golfer/ }));

    openAppAs(otherMember, requests);
    expect(bell()).toHaveAccessibleName("Notifications, 1 new");
    await openRequestsTab("Request a caddie");
    expect(screen.getByText(/Declined: booked by someone else that day/)).toBeInTheDocument();
    await sendRequest("B-38", tomorrow, "15:00");
    expect(screen.getByRole("alert")).toHaveTextContent("Ella Hilton is already booked that day.");
    // Another day is fine.
    fireEvent.change(screen.getByLabelText("Day"), { target: { value: dateKey(addDays(new Date(), 2)) } });
    await userEvent.click(screen.getByRole("button", { name: "Send request" }));
    expect(screen.getByRole("status")).toHaveTextContent(/Sent!/);
  });

  it("lets the member cancel, and tells the caddie once they had accepted", async () => {
    const requests = createLocalRequestStore();
    openAppAs(member, requests);
    await sendRequest("B-38", tomorrow, "09:00");

    openAppAs(caddie, requests);
    await openRequestsTab();
    await userEvent.click(screen.getByRole("button", { name: /^Accept: Pat Golfer/ }));

    openAppAs(member, requests);
    await openRequestsTab("Request a caddie");
    await userEvent.click(screen.getByRole("button", { name: /^Cancel request: Pat Golfer/ }));
    expect(screen.getByText("Cancelled")).toBeInTheDocument();

    openAppAs(caddie, requests);
    expect(bell()).toHaveAccessibleName("Notifications, 1 new");
    openAppAs(master, requests);
    expect(bell()).toHaveAccessibleName("Notifications, 1 new");
  });

  it("shows a banner when a request arrives while the app is open", async () => {
    const requests = createLocalRequestStore();
    openAppAs(caddie, requests);
    expect(screen.queryByText(/asked for you/)).toBeNull();

    await act(() =>
      requests.add({
        memberUid: "member-uid",
        memberName: "Pat Golfer",
        caddieKey: "B-38",
        caddieName: "Ella Hilton",
        date: tomorrow,
        time: "14:15",
      }),
    );
    expect(screen.getByText(/Pat Golfer asked for you .* around 2:15 PM\./)).toBeInTheDocument();
    expect(bell()).toHaveAccessibleName("Notifications, 1 new");

    await userEvent.click(screen.getByRole("button", { name: "View" }));
    expect(screen.getByRole("region", { name: "Requests for you" })).toBeInTheDocument();
  });
});

describe("reading a typed time", () => {
  it.each([
    ["8:45", "08:45"],
    ["845", "08:45"],
    ["0845", "08:45"],
    ["8", "08:00"],
    ["8:45am", "08:45"],
    ["8.45 a.m.", "08:45"],
    ["12:30", "12:30"],
    ["1:30", "13:30"],
    ["2pm", "14:00"],
    ["2 PM", "14:00"],
    ["12am", "00:00"],
    ["12 pm", "12:00"],
    ["14:30", "14:30"],
    ["noon", "12:00"],
  ])("reads %s as %s", (typed, expected) => {
    expect(parseTypedTime(typed)).toBe(expected);
  });

  it.each(["", "abc", "25:00", "8:75", "13pm", "8:4"])("rejects %j", (typed) => {
    expect(parseTypedTime(typed)).toBeNull();
  });
});

describe("request steps", () => {
  const waiting: CaddieRequest = {
    id: "r1",
    memberUid: "member-uid",
    memberName: "Pat Golfer",
    caddieKey: "B-38",
    caddieName: "Ella Hilton",
    date: tomorrow,
    time: "09:00",
    status: "waitingForCaddie",
    unseenBy: [],
    createdAt: new Date().toISOString(),
  };

  it("won't let the caddie master approve before the caddie accepts", () => {
    expect(applyAnswer(waiting, { by: "master", accept: true })).toBeNull();
  });

  it("won't let the caddie answer twice", () => {
    const accepted = applyAnswer(waiting, { by: "caddie", accept: true })!;
    expect(accepted.status).toBe("waitingForMaster");
    expect(applyAnswer(accepted, { by: "caddie", accept: false })).toBeNull();
  });

  it("doesn't bother the caddie or caddie master when a member cancels before the caddie answers", () => {
    expect(applyAnswer(waiting, { by: "member", cancel: true })).toMatchObject({ status: "cancelled", unseenBy: [] });
  });

  it("can't cancel a declined request", () => {
    const declined = applyAnswer(waiting, { by: "caddie", accept: false })!;
    expect(declined).toMatchObject({ status: "declined", declinedBy: "caddie", unseenBy: ["member"] });
    expect(applyAnswer(declined, { by: "member", cancel: true })).toBeNull();
  });
});

describe("'has an account' flags", () => {
  it("flags caddies and Rats with accounts, clears stale flags, and leaves removed caddies alone", () => {
    const caddies = [
      { number: "B-38", name: "Ella Hilton" }, // linked, not flagged yet
      { number: "B-12", name: "Joe Caddie", hasAccount: true }, // flagged, but nobody's linked anymore
      { number: "B-40", name: "Gone Caddie", removed: true }, // removed: never touched
      { number: "B-41", name: "Kept Caddie", hasAccount: true },
    ];
    const rats = [
      { id: "riley", name: "Riley Rat" },
      { id: "named1", name: "Sargon Abbott" },
    ];
    const accounts = [
      caddie,
      testAccount("caddie", { uid: "kept", caddieNumber: "B-41" }),
      testAccount("caddie", { uid: "gone", caddieNumber: "B-40" }),
      ratWithAccount,
    ];
    expect(accountFlagChanges(accounts, caddies, rats)).toEqual({
      caddies: [
        { number: "B-38", hasAccount: true },
        { number: "B-12", hasAccount: false },
      ],
      rats: [{ id: "riley", hasAccount: true }],
    });
  });
});
