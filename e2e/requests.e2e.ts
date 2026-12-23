// A caddie request from start to finish, the way real people would do it, each on their own "phone": a caddie and a
// member sign up, the caddie master approves them, the member requests the caddie, the caddie accepts, and the
// caddie master confirms. Runs against the real database rules (Leo's finish line, 2026-11-23).
import { expect, test, type Page } from "@playwright/test";
import {
  closeAllWindows,
  daysFromToday,
  giveRole,
  makeCaddieMaster,
  openMemberSection,
  resetLocalServices,
  setRecord,
  signIn,
  signUpAsMember,
} from "./helpers";

const master = { name: "Morgan Master", email: "master@example.com" };
const caddie = { name: "Ella Hilton", email: "ella@example.com" };
const member = { name: "Pat Golfer", email: "pat@example.com" };
const otherMember = { name: "Sam Other", email: "sam@example.com" };

test.afterEach(closeAllWindows);

test.beforeEach(async () => {
  await resetLocalServices();
  // Last year's list, as it would be loaded: Ella is B-38.
  await setRecord("caddies/B-38", { name: "Ella Hilton" });
  await setRecord("caddies/B-12", { name: "Joe Caddie" });
});

const tab = (page: Page, name: string) => page.getByRole("navigation").getByRole("button", { name });
const bell = (page: Page) => page.getByRole("button", { name: /^Notifications, / });

async function signUpAsReturningCaddie(page: Page, number: string) {
  await page.getByLabel("Yes, I caddie").check();
  await page.getByLabel(/What grade are you in/).selectOption("Junior in high school");
  await page.getByLabel("Yes, I'm returning").check();
  await page.getByLabel("What was your caddie number last summer?").fill(number);
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("status")).toContainText(`last summer ${number}`);
}

/** Everyone signs up; the caddie master approves the caddie, and the members are approved. Returns each person's page. */
async function setUpClub(browser: import("@playwright/test").Browser, members = [member]) {
  const masterPage = await signIn(browser, master);
  await makeCaddieMaster(master.email);
  await expect(tab(masterPage, "Accounts")).toBeVisible();

  const caddiePage = await signIn(browser, caddie);
  await signUpAsReturningCaddie(caddiePage, "B-38");
  const memberPages: Page[] = [];
  for (const person of members) {
    const page = await signIn(browser, person);
    await signUpAsMember(page);
    memberPages.push(page);
  }

  await tab(masterPage, "Accounts").click();
  await expect(masterPage.getByText("✓ B-38 is Ella Hilton, matching their name.")).toBeVisible();
  await masterPage.getByRole("button", { name: "Approve Ella Hilton" }).click();
  // Members are the membership office's to approve, not the caddie master's.
  for (const person of members) {
    await giveRole(person.email, "member");
  }
  // Approval switches each open app to its screens without a reload.
  await expect(tab(caddiePage, "Requests")).toBeVisible();
  for (const page of memberPages) {
    await expect(page.getByRole("heading", { name: /^Welcome,/ })).toBeVisible();
  }
  return { masterPage, caddiePage, memberPages };
}

async function requestCaddie(page: Page, caddieText: string, day: string, time: string) {
  await openMemberSection(page, "Caddie Shack");
  await tab(page, "Request a caddie").click();
  await page.getByLabel("Caddie", { exact: true }).fill(caddieText);
  await page.getByLabel("Day").fill(day);
  await page.getByLabel("About what time?").fill(time);
  await page.getByRole("button", { name: "Send request" }).click();
}

test("a request goes member → caddie → caddie master → confirmed", async ({ browser }) => {
  const { masterPage, caddiePage, memberPages } = await setUpClub(browser);
  const [memberPage] = memberPages;
  const tomorrow = daysFromToday(1);

  await requestCaddie(memberPage, "B-38", tomorrow, "845");
  await expect(memberPage.getByRole("status")).toContainText("Sent! Your request for Ella Hilton");
  await expect(memberPage.getByText("Waiting for the caddie", { exact: true })).toBeVisible();

  // The caddie master isn't bothered until the caddie says yes.
  await expect(bell(masterPage)).toHaveAccessibleName("Notifications, nothing new");
  await expect(bell(caddiePage)).toHaveAccessibleName("Notifications, 1 new");
  await bell(caddiePage).click();
  await caddiePage.getByRole("button", { name: /^Accept: Pat Golfer/ }).click();
  await expect(caddiePage.getByText("Nothing waiting on you.")).toBeVisible();

  await expect(bell(masterPage)).toHaveAccessibleName("Notifications, 1 new");
  await bell(masterPage).click();
  await masterPage.getByRole("button", { name: /^Approve: Pat Golfer/ }).click();

  // Both still have their requests open, so the news appears there, marked New, rather than on the bell.
  await expect(memberPage.getByText("Confirmed", { exact: true })).toBeVisible();
  await expect(memberPage.getByText("New", { exact: true })).toBeVisible();
  await expect(caddiePage.getByText("Confirmed", { exact: true })).toBeVisible();
});

test("a confirmed caddie is booked: another member's request that day is declined, and nobody can ask again", async ({
  browser,
}) => {
  const { masterPage, caddiePage, memberPages } = await setUpClub(browser, [member, otherMember]);
  const [patPage, samPage] = memberPages;
  const tomorrow = daysFromToday(1);

  await requestCaddie(patPage, "B-38", tomorrow, "9am");
  await expect(patPage.getByRole("status")).toContainText("Sent!");
  await requestCaddie(samPage, "B-38", tomorrow, "1pm");
  await expect(samPage.getByRole("status")).toContainText("Sent!");

  await bell(caddiePage).click();
  await caddiePage.getByRole("button", { name: /^Accept: Pat Golfer/ }).click();
  await bell(masterPage).click();
  await masterPage.getByRole("button", { name: /^Approve: Pat Golfer/ }).click();

  await expect(samPage.getByText(/Declined: booked by someone else that day/)).toBeVisible();
  await samPage.getByLabel("Caddie", { exact: true }).fill("B-38");
  await samPage.getByLabel("Day").fill(tomorrow);
  await samPage.getByLabel("About what time?").fill("3pm");
  await samPage.getByRole("button", { name: "Send request" }).click();
  await expect(samPage.getByRole("alert")).toContainText("Ella Hilton is already booked that day.");
});

test("a caddie without an account can't be requested", async ({ browser }) => {
  const { memberPages } = await setUpClub(browser);
  const [memberPage] = memberPages;
  await openMemberSection(memberPage, "Caddie Shack");
  await tab(memberPage, "Request a caddie").click();
  await memberPage.getByLabel("Caddie", { exact: true }).fill("B-12");
  await expect(
    memberPage.getByText("Joe Caddie doesn't have an active account, so they can't be requested."),
  ).toBeVisible();
});
