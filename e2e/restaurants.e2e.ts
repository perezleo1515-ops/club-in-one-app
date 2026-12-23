// The clubhouse menu and the pool house in a real browser, against the real database rules (Leo's finish line,
// 2026-12-06): staff add to each menu, and a member sees each one's own menu, laid out the same way, and orders ahead
// from the pool house.
import { expect, test, type Page } from "@playwright/test";
import {
  closeAllWindows,
  giveRole,
  openAllMenuSections,
  openMemberSection,
  resetLocalServices,
  signIn,
  signUpAsMember,
} from "./helpers";

const clubhouseStaff = { name: "Casey Clubhouse", email: "casey@example.com" };
const poolStaff = { name: "Pia Pool", email: "pia@example.com" };
const member = { name: "Pat Golfer", email: "pat@example.com" };

test.afterEach(closeAllWindows);
test.beforeEach(resetLocalServices);

async function addItem(page: Page, name: string, price: string, section: string) {
  await page.getByLabel("New item").fill(name);
  await page.getByLabel("Price").fill(price);
  await page.getByLabel("Section", { exact: true }).selectOption(section);
  await page.getByRole("button", { name: "Add item" }).click();
  await expect(page.getByRole("region", { name: section }).getByText(name)).toBeVisible();
}

test("staff fill in the clubhouse and pool house menus, and a member reads one and orders from the other", async ({
  browser,
}) => {
  const clubhousePage = await signIn(browser, clubhouseStaff);
  await signUpAsMember(clubhousePage);
  const poolPage = await signIn(browser, poolStaff);
  await signUpAsMember(poolPage);
  const memberPage = await signIn(browser, member);
  await signUpAsMember(memberPage);
  await giveRole(clubhouseStaff.email, "staff", ["dining"]);
  await giveRole(poolStaff.email, "staff", ["pool"]);
  await giveRole(member.email, "member");

  // Each menu's sections set themselves up the first time its staff open it.
  await clubhousePage.getByRole("navigation").getByRole("button", { name: "Menu" }).click();
  // The sample dinner menu loads with the sections; staff add to it.
  await expect(clubhousePage.getByRole("button", { name: "Edit Filet Mignon" })).toBeVisible();
  await addItem(clubhousePage, "Surf And Turf", "68", "Entrées");
  await poolPage.getByRole("navigation").getByRole("button", { name: "Menu" }).click();
  await expect(poolPage.getByRole("button", { name: "Edit Cheeseburger" })).toBeVisible();
  await addItem(poolPage, "Lobster Roll", "12", "Grill");
  await poolPage.getByRole("navigation").getByRole("button", { name: "Orders" }).click();

  await openMemberSection(memberPage, "Clubhouse");
  await memberPage.getByRole("navigation").getByRole("button", { name: "Menu" }).click();
  await openAllMenuSections(memberPage);
  await expect(memberPage.getByRole("region", { name: "Entrées" }).getByText("Surf And Turf")).toBeVisible();
  // Two different menus: the pool house's dishes aren't on the clubhouse's.
  await expect(memberPage.getByText("Lobster Roll", { exact: true })).toHaveCount(0);
  await expect(memberPage.getByText("Frozen Margarita")).toHaveCount(0);

  await openMemberSection(memberPage, "Pool House");
  await openAllMenuSections(memberPage);
  await expect(memberPage.getByRole("region", { name: "Grill" }).getByText("Lobster Roll")).toBeVisible();
  await expect(memberPage.getByText("Surf And Turf")).toHaveCount(0);
  await expect(memberPage.getByText("Filet Mignon")).toHaveCount(0);
  await memberPage.getByRole("button", { name: "One more Lobster Roll" }).click();
  await memberPage.getByRole("button", { name: "Place order" }).click();
  await expect(memberPage.getByRole("status")).toContainText("ready at the pool house");

  await expect(poolPage.getByText("New pool house order from Pat Golfer: 1 × Lobster Roll.")).toBeVisible();
  await poolPage.getByRole("button", { name: "Ready for pickup: Pat Golfer's order" }).click();
  await expect(
    memberPage.getByText("Your pool house order is ready at the pool house: 1 × Lobster Roll."),
  ).toBeVisible();
});
