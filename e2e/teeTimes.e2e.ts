// Tee times in a real browser, against the real database rules (Leo's finish line, 2026-12-07): a member books with a
// partner and a guest, the partner sees it, the pro sees it on the tee sheet and blocks times for an event, and
// cancelling opens the time again.
import { expect, test } from "@playwright/test";
import { closeAllWindows, giveRole, openMemberSection, resetLocalServices, signIn, signUpAsMember } from "./helpers";

const pro = { name: "Pro Pete", email: "pete@example.com" };
const pat = { name: "Pat Golfer", email: "pat@example.com" };
const lee = { name: "Lee Smith", email: "lee@example.com" };

test.afterEach(closeAllWindows);
test.beforeEach(resetLocalServices);

test("a member books with a partner, the pro sees it and blocks times, and cancelling opens it", async ({
  browser,
}) => {
  const proPage = await signIn(browser, pro);
  await signUpAsMember(proPage);
  const patPage = await signIn(browser, pat);
  await signUpAsMember(patPage);
  const leePage = await signIn(browser, lee);
  await signUpAsMember(leePage);
  await giveRole(pro.email, "pro");
  await giveRole(lee.email, "member");
  await giveRole(pat.email, "member");

  // Lee opens Tee Times, which puts Lee on the list partners pick from.
  await openMemberSection(leePage, "Course");
  await leePage.getByRole("button", { name: "Tee Times" }).click();
  await expect(leePage.getByText("No upcoming tee times.")).toBeVisible();

  // Pat books tomorrow at 9:10 with Lee and a guest.
  await openMemberSection(patPage, "Course");
  await patPage.getByRole("button", { name: "Tee Times" }).click();
  await patPage.getByRole("group", { name: "Day" }).getByRole("button", { name: "Tomorrow" }).click();
  await patPage.getByRole("group", { name: "Time" }).getByRole("button", { name: "9:10 AM", exact: true }).click();
  await patPage.getByLabel("Add a member").fill("lee");
  await patPage.getByRole("button", { name: "Lee Smith" }).click();
  await patPage.getByLabel("Add a guest").fill("Sam Guest");
  await patPage.getByRole("button", { name: "Add guest" }).click();
  await patPage.getByRole("button", { name: "Book 9:10 AM · threesome" }).click();
  await expect(patPage.getByRole("status")).toContainText("You're booked");

  // Lee sees it without reloading.
  const leeTeeTimes = leePage.getByRole("region", { name: "Your tee times" });
  await expect(leeTeeTimes.getByText("Tomorrow at 9:10 AM")).toBeVisible();
  await expect(leeTeeTimes.getByText("Booked by Pat Golfer")).toBeVisible();

  // The pro sees the group, and blocks 8:00 to 8:30 for an event.
  await proPage.getByRole("button", { name: "Tee sheet", exact: true }).click();
  await proPage.getByLabel("Day", { exact: true }).selectOption({ label: "Tomorrow" });
  await expect(proPage.getByText("Pat Golfer, Lee Smith, and Sam Guest (guest)")).toBeVisible();
  await proPage.getByLabel("From", { exact: true }).fill("8:00");
  await proPage.getByLabel("To", { exact: true }).fill("8:30");
  await proPage.getByLabel("What it's for").fill("Member-guest");
  await proPage.getByRole("button", { name: "Block these times" }).click();
  await expect(proPage.getByRole("status")).toContainText("Blocked 4 times on Tomorrow.");

  // Members can't book a blocked time.
  await patPage.getByRole("button", { name: "Book another tee time" }).click();
  await patPage.getByRole("group", { name: "Day" }).getByRole("button", { name: "Tomorrow" }).click();
  const patTimes = patPage.getByRole("group", { name: "Time" });
  await expect(patTimes.getByRole("button", { name: "8:00 AM, Member-guest" })).toBeDisabled();
  await expect(patTimes.getByRole("button", { name: "9:10 AM, Taken" })).toBeDisabled();

  // Pat cancels, and the time opens for everyone, the pro's sheet included.
  await patPage.getByRole("button", { name: "Cancel tee time Tomorrow at 9:10 AM" }).click();
  await patPage.getByRole("button", { name: "Yes, cancel 9:10 AM" }).click();
  await expect(patTimes.getByRole("button", { name: "9:10 AM", exact: true })).toBeEnabled();
  await expect(leeTeeTimes.getByText("No upcoming tee times.")).toBeVisible();
  await expect(proPage.getByText("Pat Golfer, Lee Smith, and Sam Guest (guest)")).toBeHidden();
});
