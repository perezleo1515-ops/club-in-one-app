// Returning caddies give last summer's number at sign-up, and the caddie master checks it (Leo, 2026-11-22).
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { createLocalAccountService, type Account } from "./accounts";
import App from "./App";
import { createBrowserRatingStore } from "./ratingStore";
import { graduationYearFor } from "./schoolYear";
import { testAccount } from "./testAccounts";

const juniorYear = () => graduationYearFor("Junior in high school", new Date());

function renderAs(account: Account, others: Account[] = []) {
  const accounts = createLocalAccountService(account, others);
  render(<App store={createBrowserRatingStore()} accounts={accounts} />);
  return accounts;
}

function returning(name: string, previousNumber: string, uid = "back") {
  return testAccount("pending", {
    uid,
    name,
    signedUpAs: "caddie",
    graduationYear: juniorYear(),
    returningCaddie: true,
    previousNumber,
  });
}

async function openAccounts() {
  await userEvent.click(screen.getByRole("button", { name: "Accounts" }));
}

describe("signing up as a returning caddie", () => {
  it("asks for last summer's number and saves it in standard form", async () => {
    const accounts = renderAs(testAccount("pending", { name: "Ella Hilton" }));
    await userEvent.click(screen.getByLabelText("Yes, I caddie"));
    await userEvent.selectOptions(screen.getByLabelText(/What grade are you in/), "Junior in high school");
    await userEvent.click(screen.getByLabelText("Yes, I'm returning"));
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(screen.getByRole("status")).toHaveTextContent("Type your caddie number from last summer, like A-60.");

    await userEvent.type(screen.getByLabelText("What was your caddie number last summer?"), "b38");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(screen.getByRole("status")).toHaveTextContent("last summer B-38");
    let saved: Account | null = null;
    accounts.subscribe(
      (account) => (saved = account),
      () => {},
    );
    expect(saved).toMatchObject({ returningCaddie: true, previousNumber: "B-38" });
  });

  it("doesn't ask new caddies or Rats for a number", async () => {
    renderAs(testAccount("pending"));
    await userEvent.click(screen.getByLabelText("Yes, I caddie"));
    await userEvent.selectOptions(screen.getByLabelText(/What grade are you in/), "Junior in high school");
    await userEvent.click(screen.getByLabelText("No, I'm new this year"));
    expect(screen.queryByLabelText("What was your caddie number last summer?")).toBeNull();
    await userEvent.selectOptions(screen.getByLabelText(/What grade are you in/), "Freshman in college");
    await userEvent.click(screen.getByLabelText("Yes, I'm returning"));
    expect(screen.queryByLabelText("What was your caddie number last summer?")).toBeNull();
  });
});

describe("approving a returning caddie", () => {
  it("fills in their number and confirms it matches their name (finish line)", async () => {
    renderAs(testAccount("master"), [returning("Ella Hilton", "B-38")]);
    await openAccounts();
    expect(screen.getByText(/Says they were B-38/)).toBeInTheDocument();
    expect(screen.getByLabelText("Which caddie is Ella Hilton?")).toHaveValue("B-38");
    expect(screen.getByText("✓ B-38 is Ella Hilton, matching their name.")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Approve Ella Hilton" }));
    const approved = screen.getByRole("region", { name: /Approved/ });
    expect(within(approved).getByText("Now: Caddie (B-38 Ella Hilton)")).toBeInTheDocument();
  });

  it("warns when the number belongs to someone else's name, but still lets the caddie master approve", async () => {
    renderAs(testAccount("master"), [returning("Sneaky Friend", "B-38")]);
    await openAccounts();
    expect(
      screen.getByText("⚠ The roster has B-38 as Ella Hilton, not Sneaky Friend. Check with them before approving."),
    ).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Approve Sneaky Friend" }));
    expect(screen.getByText("Now: Caddie (B-38 Ella Hilton)")).toBeInTheDocument();
  });

  it("refuses a number that already belongs to another account", async () => {
    renderAs(testAccount("master"), [
      testAccount("caddie", { uid: "ella", name: "Ella Hilton", caddieNumber: "B-38" }),
      returning("Sneaky Friend", "B-38"),
    ]);
    await openAccounts();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "B-38 already belongs to Ella Hilton's account. Pick a different caddie.",
    );
    await userEvent.click(screen.getByRole("button", { name: "Approve Sneaky Friend" }));
    expect(screen.getByRole("status")).toHaveTextContent("B-38 already belongs to Ella Hilton's account.");
    expect(within(screen.getByRole("region", { name: /Waiting/ })).getByText("Sneaky Friend")).toBeInTheDocument();
  });

  it("says when their number isn't on the roster, so they're found by name", async () => {
    renderAs(testAccount("master"), [returning("Ella Hilton", "H-99")]);
    await openAccounts();
    expect(screen.getByText("⚠ They said H-99, but it isn't on the roster. Find them by name.")).toBeInTheDocument();
    await userEvent.clear(screen.getByLabelText("Which caddie is Ella Hilton?"));
    await userEvent.type(screen.getByLabelText("Which caddie is Ella Hilton?"), "Ella Hilton");
    await userEvent.click(screen.getByRole("button", { name: "Approve Ella Hilton" }));
    expect(screen.getByText("Now: Caddie (B-38 Ella Hilton)")).toBeInTheDocument();
  });
});
