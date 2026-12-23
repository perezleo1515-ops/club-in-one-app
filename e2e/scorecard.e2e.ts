// The scorecard in a real browser: scores survive a reload mid-round, and a round finished with no signal waits on
// the phone, then reaches the member's account once signal comes back (Leo's finish line, 2026-11-23).
import { expect, test, type Page } from "@playwright/test";
import { closeAllWindows, giveRole, openMemberSection, resetLocalServices, signIn, signUpAsMember } from "./helpers";

const member = { name: "Pat Golfer", email: "pat@example.com" };

test.afterEach(closeAllWindows);
test.beforeEach(resetLocalServices);

const score = (page: Page, value: number) =>
  page.getByRole("group", { name: "Pat Golfer's score" }).getByRole("button", { name: `Pat Golfer: ${value}` });

test("scores survive a reload and a dead zone, and the round reaches the account", async ({ browser }) => {
  const page = await signIn(browser, member);
  await signUpAsMember(page);
  await giveRole(member.email, "member");
  await expect(page.getByRole("heading", { name: "Welcome, Pat" })).toBeVisible();

  await openMemberSection(page, "Course");
  await page.getByRole("navigation").getByRole("button", { name: "Scorecard" }).click();
  await page.getByLabel("First nine").selectOption("Blue");
  await page.getByRole("button", { name: "Start round" }).click();
  for (let hole = 1; hole <= 3; hole++) {
    await score(page, 4).click();
  }
  await expect(page.getByRole("heading", { name: "Hole 4 of 9" })).toBeVisible();

  // Close and reopen the page mid-round: everything is still there.
  await page.reload();
  await openMemberSection(page, "Course");
  await page.getByRole("navigation").getByRole("button", { name: "Scorecard" }).click();
  await expect(page.getByRole("heading", { name: "Hole 4 of 9" })).toBeVisible();
  await expect(page.getByText("Total 12")).toBeVisible();

  // Lose signal for the rest of the round, and finish in the dead zone.
  await page.context().setOffline(true);
  for (let hole = 4; hole <= 9; hole++) {
    await score(page, 5).click();
  }
  await page.getByRole("button", { name: "Finish round" }).click();
  await expect(
    page.getByText("Saved on this phone. It will go to your account as soon as you have signal."),
  ).toBeVisible();
  await expect(page.getByText("Waiting for signal to upload")).toBeVisible();

  // Signal comes back: the round goes to the account by itself.
  await page.context().setOffline(false);
  await expect(page.getByText("Saved to your account.")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("Waiting for signal to upload")).toHaveCount(0);
  await expect(
    page.getByRole("region", { name: "Past rounds" }).locator("summary strong", { hasText: "42" }),
  ).toBeVisible();
});
