// Dinner reservations in a real browser, against the real database rules: a member books a table, clubhouse staff see
// it arrive, and cancelling frees the seats (Leo's request, 2026-11-30).
import { expect, test } from "@playwright/test";
import { closeAllWindows, giveRole, openMemberSection, resetLocalServices, signIn, signUpAsMember } from "./helpers";

const staff = { name: "Casey Clubhouse", email: "casey@example.com" };
const member = { name: "Pat Golfer", email: "pat@example.com" };

test.afterEach(closeAllWindows);
test.beforeEach(resetLocalServices);

test("a member books a table, the clubhouse sees it, and cancelling frees the seats", async ({ browser }) => {
  const staffPage = await signIn(browser, staff);
  await signUpAsMember(staffPage);
  const memberPage = await signIn(browser, member);
  await signUpAsMember(memberPage);

  await giveRole(staff.email, "staff", ["dining"]);
  await giveRole(member.email, "member");
  await staffPage
    .getByRole("group", { name: "Night" })
    .getByRole("button", { name: /Tomorrow/ })
    .click();
  await expect(staffPage.getByText("No reservations this night.")).toBeVisible();

  // The member books 2 at 6:30 tomorrow.
  await openMemberSection(memberPage, "Clubhouse");
  await memberPage
    .getByRole("group", { name: "Night" })
    .getByRole("button", { name: /Tomorrow/ })
    .click();
  await memberPage.getByRole("group", { name: "Time" }).getByRole("button", { name: "6:30 PM", exact: true }).click();
  await memberPage.getByLabel("Occasion or requests (optional)").fill("Anniversary");
  await memberPage.getByRole("button", { name: /^Reserve · Party of 2 · Tomorrow at 6:30 PM/ }).click();
  await expect(memberPage.getByRole("status")).toContainText("You're all set: party of 2, Tomorrow at 6:30 PM.");

  // The clubhouse sees it without reloading.
  await expect(staffPage.getByText(/New reservation: Pat Golfer, party of 2, Tomorrow at 6:30 PM/)).toBeVisible();
  const seating = staffPage.getByRole("region", { name: "6:30 PM seating" });
  await expect(seating.getByText("2 of 20 guests")).toBeVisible();
  await expect(seating.getByText("Party of 2 · Anniversary")).toBeVisible();

  // The member cancels, and the table disappears from the clubhouse's list.
  await memberPage.getByRole("button", { name: "Cancel reservation" }).click();
  await memberPage.getByRole("button", { name: "Yes, cancel" }).click();
  await expect(memberPage.getByRole("region", { name: "Your reservations" }).getByText("Cancelled")).toBeVisible();
  await expect(staffPage.getByText("No reservations this night.")).toBeVisible();
});
