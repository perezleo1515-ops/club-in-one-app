// The virtual pay card: members pay their caddie in the app instead of on paper, charged to their club account, and
// only the caddie master can change a card once it's sent (Leo, 2026-11-28).
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { createLocalAccountService, type Account } from "./accounts";
import App from "./App";
import { caddieClassOf, copyRates, formatRange, rateProblem, ratesFrom, SUGGESTED_RATES } from "./payCards";
import { createLocalPayCardStore, type PayCardStore } from "./payCardStore";
import { createBrowserRatingStore } from "./ratingStore";
import { openMemberSection, testAccount } from "./testAccounts";

const member = testAccount("member", { uid: "pat", name: "Pat Golfer" });
const ratWithAccount = testAccount("rat", { uid: "riley", name: "Riley Rat" });

function openAppAs(account: Account, payCards: PayCardStore) {
  // Riley is a Rat with an account; the sample roster's Rats (like Sargon Abbott) have none.
  const others = [member, ratWithAccount].filter((other) => other.uid !== account.uid);
  return render(
    <App
      store={createBrowserRatingStore()}
      accounts={createLocalAccountService(account, others)}
      payCards={payCards}
    />,
  );
}

async function openPayCard() {
  await openMemberSection("Caddie Shack");
  await userEvent.click(screen.getByRole("button", { name: "Pay card" }));
}

async function sendPayCard(caddie: string, total: string) {
  await userEvent.type(screen.getByLabelText("Caddie #"), caddie);
  await userEvent.type(screen.getByLabelText("Total (including tip)"), total);
  await userEvent.click(screen.getByRole("button", { name: "Send pay card" }));
}

describe("pay card", () => {
  it("sends members to the caddie master for the amount, and sends the card to the club account", async () => {
    openAppAs(member, createLocalPayCardStore());
    await openPayCard();
    // No member number to type: it comes from the member's account.
    expect(screen.queryByLabelText("Member #")).toBeNull();
    expect(
      screen.getByText("Ask the caddie master what to pay your caddie, then enter that total."),
    ).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("Caddie #"), "B-38");
    // No suggested amount, so the conversation with the caddie master still happens (Leo, 2026-12-05).
    expect(
      screen.getByText("Ask the caddie master what to pay Ella Hilton, then enter that total."),
    ).toBeInTheDocument();
    expect(screen.queryByText(/\$\d/)).toBeNull();
    await userEvent.click(screen.getByLabelText("9 holes"));
    await userEvent.click(screen.getByLabelText("Forecaddie"));
    expect(screen.queryByText(/\$\d/)).toBeNull();

    await userEvent.type(screen.getByLabelText("Total (including tip)"), "20");
    await userEvent.click(screen.getByRole("button", { name: "Send pay card" }));
    expect(screen.getByText("Sent! $20.00 for Ella Hilton, charged to your club account.")).toBeInTheDocument();
    const yours = within(screen.getByRole("region", { name: "Your pay cards" }));
    expect(yours.getByText("$20.00 · 9 holes · Forecaddie")).toBeInTheDocument();
  });

  it("lists Rats with accounts, and not the test Rats without one", async () => {
    openAppAs(member, createLocalPayCardStore());
    await openPayCard();
    await userEvent.type(screen.getByLabelText("Caddie #"), "Riley");
    expect(screen.getByRole("button", { name: /Riley Rat/ })).toBeInTheDocument();
    await userEvent.clear(screen.getByLabelText("Caddie #"));
    await userEvent.type(screen.getByLabelText("Caddie #"), "Sargon");
    expect(screen.queryByRole("button", { name: /Sargon Abbott/ })).toBeNull();
  });

  it("explains what's missing before sending", async () => {
    openAppAs(member, createLocalPayCardStore());
    await openPayCard();
    await userEvent.click(screen.getByRole("button", { name: "Send pay card" }));
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("Enter your caddie's name or number");
    expect(alert).toHaveTextContent("Enter the total, including tip");
  });

  it("lets only the caddie master change a sent card, recorded under their name", async () => {
    const payCards = createLocalPayCardStore();
    const memberApp = openAppAs(member, payCards);
    await openPayCard();
    await sendPayCard("B-38", "40");
    // Members can't change a card once it's sent.
    expect(within(screen.getByRole("region", { name: "Your pay cards" })).queryByRole("button")).toBeNull();
    memberApp.unmount();

    openAppAs(testAccount("master", { name: "Morgan Master" }), payCards);
    await userEvent.click(screen.getByRole("button", { name: "Pay cards" }));
    expect(screen.getByText("$40.00 · 18 holes · Walking / carry", { exact: false })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Edit Pat Golfer → Ella Hilton" }));
    const total = screen.getByLabelText("Total");
    await userEvent.clear(total);
    await userEvent.type(total, "50");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(
      screen.getByText(/\$50\.00 · 18 holes · Walking \/ carry · .* · changed by Morgan Master/),
    ).toBeInTheDocument();
  });
});

describe("suggested rates", () => {
  it("matches the paper card for each class", () => {
    expect(caddieClassOf("H-3")).toBe("Honor");
    expect(caddieClassOf("A-60")).toBe("A");
    expect(caddieClassOf("rat:abc")).toBe("Rat");
    expect(formatRange(SUGGESTED_RATES.carry.Rat[18])).toBe("$100 to $120+");
    expect(SUGGESTED_RATES.carry.Honor[9].rate).toBe(30);
  });
});

// The caddie master changes the suggested rates in the app when the club raises them (handoff audit, 2026-11-30).
describe("changing the suggested rates", () => {
  const master = testAccount("master", { name: "Morgan Master" });

  async function openRates() {
    await userEvent.click(screen.getByRole("button", { name: "Pay cards" }));
    await userEvent.click(screen.getByRole("button", { name: "Change rates" }));
  }

  async function setBox(label: string, value: string) {
    const input = screen.getByLabelText(label);
    await userEvent.clear(input);
    if (value) {
      await userEvent.type(input, value);
    }
  }

  it("lets the caddie master raise a rate for their own reference, which members don't see", async () => {
    const payCards = createLocalPayCardStore();
    const masterApp = openAppAs(master, payCards);
    await userEvent.click(screen.getByRole("button", { name: "Pay cards" }));
    // The paper card's rates to start: a B caddie, 18 holes walking, $30 · $35 to $50.
    expect(
      within(screen.getByRole("table", { name: "Walking / carry rates" })).getByRole("row", { name: /^B/ }),
    ).toHaveTextContent("$30 · $35 to $50");
    await userEvent.click(screen.getByRole("button", { name: "Change rates" }));
    await setBox("Walking / carry, B, 18 holes: rate", "35");
    await setBox("Walking / carry, B, 18 holes: fair", "40");
    await setBox("Walking / carry, B, 18 holes: excellent", "60");
    await userEvent.click(screen.getByRole("button", { name: "Save rates" }));
    expect(screen.getByRole("status")).toHaveTextContent("Saved.");
    expect(
      within(screen.getByRole("table", { name: "Walking / carry rates" })).getByRole("row", { name: /^B/ }),
    ).toHaveTextContent("$35 · $40 to $60");
    masterApp.unmount();

    openAppAs(member, payCards);
    await openPayCard();
    await userEvent.type(screen.getByLabelText("Caddie #"), "B-38");
    expect(
      screen.getByText("Ask the caddie master what to pay Ella Hilton, then enter that total."),
    ).toBeInTheDocument();
    expect(screen.queryByText(/\$35|\$40 to \$60/)).toBeNull();
  });

  it("refuses a rate that doesn't make sense, and says which box", async () => {
    const payCards = createLocalPayCardStore();
    openAppAs(master, payCards);
    await openRates();
    await setBox("Forecaddie, A, 9 holes: fair", "50");
    await userEvent.click(screen.getByRole("button", { name: "Save rates" }));
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Forecaddie, A, 9 holes: the fair amount can't be more than the excellent amount.",
    );
    await setBox("Forecaddie, A, 9 holes: fair", "");
    await userEvent.click(screen.getByRole("button", { name: "Save rates" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Forecaddie, A, 9 holes: use whole dollars from 0 to 1000.");
    // Cancel leaves the rates as they were.
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(
      within(screen.getByRole("table", { name: "Forecaddie rates" })).getByRole("row", { name: /^A/ }),
    ).toHaveTextContent("$15 · $20 to $30");
  });

  it("falls back to the paper card's rate for any saved box that doesn't make sense", () => {
    const saved = JSON.parse(JSON.stringify(SUGGESTED_RATES));
    saved.carry.A["18"] = { rate: "lots" };
    delete saved.forecaddie.B;
    saved.carry.Honor["9"] = { rate: 35, low: 45, high: 65, plus: false };
    const rates = ratesFrom(saved);
    expect(rates.carry.A[18]).toEqual(SUGGESTED_RATES.carry.A[18]);
    expect(rates.forecaddie.B).toEqual(SUGGESTED_RATES.forecaddie.B);
    expect(rates.carry.Honor[9]).toEqual({
      rate: 35,
      low: 45,
      high: 65,
      plus: false,
    });
    expect(ratesFrom(undefined)).toEqual(SUGGESTED_RATES);
  });

  it("checks every box: whole dollars, fair no more than excellent", () => {
    expect(rateProblem(SUGGESTED_RATES)).toBeNull();
    const broken = copyRates(SUGGESTED_RATES);
    broken.carry.Rat[9].high = 1001;
    expect(rateProblem(broken)).toMatch(/Walking \/ carry, Rat, 9 holes/);
  });
});
