// The pay card in a real browser, against the real database rules. Members don't see a suggested amount, so they still
// ask the caddie master what to pay (Leo, 2026-12-05); the caddie master keeps the rate table and sees the card arrive.
import { expect, test } from "@playwright/test";
import {
  closeAllWindows,
  giveRole,
  makeCaddieMaster,
  openMemberSection,
  resetLocalServices,
  setRecord,
  signIn,
  signUpAsMember,
} from "./helpers";

const master = { name: "Morgan Master", email: "master@example.com" };
const member = { name: "Pat Golfer", email: "pat@example.com" };

test.afterEach(closeAllWindows);
test.beforeEach(async () => {
  await resetLocalServices();
  await setRecord("caddies/B-38", { name: "Ella Hilton" });
});

test("a member asks the caddie master what to pay, and the caddie master sees the card", async ({ browser }) => {
  const masterPage = await signIn(browser, master);
  await makeCaddieMaster(master.email);
  const memberPage = await signIn(browser, member);
  await signUpAsMember(memberPage);
  await giveRole(member.email, "member");

  // The member's pay card names the caddie master, and shows no amount.
  await openMemberSection(memberPage, "Caddie Shack");
  await memberPage.getByRole("navigation").getByRole("button", { name: "Pay card" }).click();
  await memberPage.getByLabel("Caddie #").fill("B-38");
  await expect(
    memberPage.getByText("Ask the caddie master what to pay Ella Hilton, then enter that total."),
  ).toBeVisible();
  await expect(memberPage.getByText(/\$\d/)).toHaveCount(0);
  await memberPage.getByLabel("Total (including tip)").fill("45");
  await memberPage.getByRole("button", { name: "Send pay card" }).click();
  await expect(memberPage.getByText("Sent! $45.00 for Ella Hilton, charged to your club account.")).toBeVisible();

  // The caddie master still has the rate table, and sees the card.
  await masterPage.getByRole("navigation").getByRole("button", { name: "Pay cards" }).click();
  await expect(masterPage.getByText(/Members don't see these/)).toBeVisible();
  await expect(masterPage.getByText(/\$45\.00/)).toBeVisible();
});
