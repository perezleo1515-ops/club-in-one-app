// Every role opens every one of its screens against the real database rules, and none of them shows an error, gets
// stuck loading, goes blank, or logs an error. Catches a rule that forgets a role, or a screen that can't load
// (added 2026-11-30, when Leo asked for a sweep of everything built so far).
import { expect, test, type Page } from "@playwright/test";
import {
  closeAllWindows,
  makeCaddieMaster,
  resetLocalServices,
  setAccount,
  setRecord,
  signIn,
  signUpAsMember,
  uidForEmail,
} from "./helpers";

test.afterEach(closeAllWindows);
test.beforeEach(async () => {
  await resetLocalServices();
  await setRecord("caddies/B-38", { name: "Ella Hilton" });
  await setRecord("caddies/A-6", { name: "Andy A" });
});

const MEMBER_SECTIONS = ["Course", "Caddie Shack", "Clubhouse", "Pool House", "Pro Shop"];

/** Collects console errors and page crashes while a test runs. */
function watchForErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("console", (message) => {
    // Firestore logs refused reads as errors: exactly what this test is looking for.
    if (message.type() === "error") {
      errors.push(message.text());
    }
  });
  page.on("pageerror", (error) => errors.push(error.message));
  return errors;
}

/** Pictures of every screen go here when SCREENSHOT_DIR is set, for a person to look over. */
const screenshotDir = process.env.SCREENSHOT_DIR;

/**
 * The screen has settled into real content: no error, nothing still loading, and not blank. It also fits the phone:
 * the whole page never slides sideways because something is wider than the screen.
 */
async function expectScreenWorks(page: Page, where: string) {
  const main = page.getByRole("main");
  await expect(main.getByText(/Loading/), `${where}: still loading`).toHaveCount(0, { timeout: 10_000 });
  await expect(main.locator(".load-error"), `${where}: shows an error`).toHaveCount(0);
  await expect(main, `${where}: blank`).not.toBeEmpty();
  expect((await main.innerText()).trim().length, `${where}: blank`).toBeGreaterThan(20);
  const tooWide = await page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    // A strip that scrolls sideways on purpose (like the dinner dates) is fine; only the page itself mustn't.
    if (document.documentElement.scrollWidth <= width) {
      return [];
    }
    return [...document.querySelectorAll("body *")]
      .filter((element) => element.getBoundingClientRect().right > width + 1)
      .map((element) => `${element.tagName.toLowerCase()}.${element.className}: ${element.textContent?.slice(0, 40)}`)
      .slice(0, 5);
  });
  expect(tooWide, `${where}: wider than the screen`).toEqual([]);
  if (screenshotDir) {
    await page.screenshot({ path: `${screenshotDir}/${where.replace(/[^\w]+/g, "-")}.png`, fullPage: true });
  }
}

/** Opens every tab in the navigation, one at a time. */
async function visitEveryTab(page: Page, where: string) {
  await expectScreenWorks(page, where);
  const nav = page.getByRole("navigation");
  if ((await nav.count()) === 0) {
    return;
  }
  const tabs = (await nav.getByRole("button").allInnerTexts()).filter((name) => !name.includes("Home"));
  for (const name of tabs) {
    await nav.getByRole("button", { name, exact: true }).click();
    await expectScreenWorks(page, `${where} → ${name}`);
  }
}

/** Opens each section on a home screen (members, and staff with several duties), and every tab inside it. */
async function visitEverySection(page: Page, sections: string[], where: string) {
  for (const section of sections) {
    const home = page.getByRole("button", { name: "‹ Home" });
    if (await home.isVisible()) {
      await home.click();
    }
    await page.getByRole("button", { name: new RegExp(`^${section}`) }).click();
    await visitEveryTab(page, `${where} → ${section}`);
  }
}

test("every role can open every one of its screens", async ({ browser }) => {
  test.setTimeout(180_000);
  const masterPage = await signIn(browser, { name: "Morgan Master", email: "master@example.com" });
  const masterErrors = watchForErrors(masterPage);
  await makeCaddieMaster("master@example.com");
  await expect(masterPage.getByRole("navigation").getByRole("button", { name: "Accounts" })).toBeVisible();

  // Everyone signs up; roles that aren't about approving accounts are set directly.
  const people = [
    { name: "Ella Hilton", email: "ella@example.com", role: "caddie" },
    { name: "Riley Rat", email: "riley@example.com", role: "rat" },
    { name: "Pat Pro", email: "pro@example.com", role: "pro" },
    { name: "Hal Staff", email: "hal@example.com", role: "halfway" }, // an older one-job role, still working
    { name: "Shack Screen", email: "shack@example.com", role: "shack" },
    { name: "Gina Manager", email: "gina@example.com", role: "manager" },
    { name: "Mo Office", email: "mo@example.com", role: "staff", duties: ["membership"] },
  ];
  const pages: { person: { role: string; name: string }; page: Page; errors: string[] }[] = [];
  for (const person of people) {
    const page = await signIn(browser, person);
    pages.push({ person, page, errors: watchForErrors(page) });
    await signUpAsMember(page);
    await setAccount(person.email, {
      role: person.role,
      ...(person.duties && { duties: person.duties }),
      ...(person.role === "caddie" && { caddieNumber: "B-38" }),
    });
    if (person.role === "rat") {
      await setRecord(`rats/${await uidForEmail(person.email)}`, { name: person.name, hasAccount: true });
    }
  }
  const pageOf = (name: string) => pages.find((entry) => entry.person.name === name)!.page;

  // The membership office approves a member, and the Club manager approves club staff with four duties.
  const memberPage = await signIn(browser, { name: "Pat Golfer", email: "pat@example.com" });
  pages.push({ person: { role: "member", name: "Pat Golfer" }, page: memberPage, errors: watchForErrors(memberPage) });
  await signUpAsMember(memberPage);
  await pageOf("Mo Office").getByRole("button", { name: "Approve Pat Golfer" }).click();
  const staffPage = await signIn(browser, { name: "Jo Staff", email: "jo@example.com" });
  pages.push({ person: { role: "staff", name: "Jo Staff" }, page: staffPage, errors: watchForErrors(staffPage) });
  await staffPage.getByLabel("No, I work at the club").check();
  await expect(staffPage.getByRole("status")).toContainText("Saved.");
  const manager = pageOf("Gina Manager");
  for (const duty of ["Halfway House", "Clubhouse", "Pool House", "Pro Shop"]) {
    await manager.getByLabel(duty).check();
  }
  await manager.getByRole("button", { name: "Approve Jo Staff" }).click();
  await expect(staffPage.getByRole("heading", { name: "Welcome, Jo" })).toBeVisible();

  await visitEveryTab(masterPage, "caddie master");
  for (const { person, page } of pages) {
    if (person.role === "member") {
      await visitEverySection(page, MEMBER_SECTIONS, "member");
    } else if (person.name === "Jo Staff") {
      await visitEverySection(page, ["Halfway House", "Clubhouse", "Pool House", "Pro Shop"], "club staff");
    } else {
      await visitEveryTab(page, person.name);
    }
    if (person.role === "shack") {
      // The shack screen is a big TV, not a phone.
      await page.setViewportSize({ width: 1920, height: 1080 });
      await visitEveryTab(page, "shack (big screen)");
    }
  }

  for (const { person, errors } of [{ person: { role: "master" }, errors: masterErrors }, ...pages]) {
    expect(errors, `${person.role}: console errors`).toEqual([]);
  }
});
