// The pro shop in a real browser, against the real database rules (Leo's finish line, 2026-12-06): pro shop staff
// find the categories set up, add a polo with sizes, a member buys a Medium for their locker, and staff deliver it.
import { expect, test } from "@playwright/test";
import {
  closeAllWindows,
  giveRole,
  openAllMenuSections,
  openMemberSection,
  resetLocalServices,
  signIn,
  signUpAsMember,
} from "./helpers";

const staff = { name: "Sam Shopkeeper", email: "sam@example.com" };
const member = { name: "Pat Golfer", email: "pat@example.com" };

test.afterEach(closeAllWindows);
test.beforeEach(resetLocalServices);

test("staff add a polo, a member buys a Medium for their locker, and staff deliver it", async ({ browser }) => {
  const staffPage = await signIn(browser, staff);
  await signUpAsMember(staffPage);
  const memberPage = await signIn(browser, member);
  await signUpAsMember(memberPage);
  await giveRole(staff.email, "staff", ["proshop"]);
  await giveRole(member.email, "member");

  // The categories are already there the first time staff open the shop.
  await staffPage.getByRole("navigation").getByRole("button", { name: "Categories" }).click();
  await expect(staffPage.getByRole("button", { name: "Rename Gift Cards" })).toBeVisible();
  await staffPage.getByRole("navigation").getByRole("button", { name: "Items" }).click();
  await staffPage.getByLabel("New item").fill("Logo Polo");
  await staffPage.getByLabel("Price").fill("85");
  await staffPage.getByLabel("Category").selectOption("Men's Apparel");
  await staffPage.getByRole("button", { name: "+ Add a set of choices" }).click();
  await staffPage.getByLabel("Name of this set").fill("Size");
  await staffPage.getByLabel("Size choice 1", { exact: true }).fill("M");
  await staffPage.getByLabel("Size choice 2", { exact: true }).fill("L");
  await staffPage.getByRole("button", { name: "Add item" }).click();
  await expect(staffPage.getByRole("region", { name: "Men's Apparel" }).getByText("Logo Polo")).toBeVisible();
  await staffPage.getByRole("navigation").getByRole("button", { name: "Orders" }).click();

  await openMemberSection(memberPage, "Pro Shop");
  await openAllMenuSections(memberPage);
  await memberPage.getByRole("button", { name: "Choose Logo Polo" }).click();
  await memberPage.getByLabel("M", { exact: true }).check();
  await memberPage.getByRole("button", { name: "Add Logo Polo · $85.00" }).click();
  await memberPage.getByLabel("Deliver to my locker").check();
  await memberPage.getByLabel("Locker number").fill("112");
  await memberPage.getByRole("button", { name: "Place order" }).click();
  await expect(memberPage.getByRole("status")).toContainText("delivered to locker 112");

  await expect(staffPage.getByText("Deliver to locker 112")).toBeVisible();
  await staffPage.getByRole("button", { name: "Delivered to locker 112: Pat Golfer's order" }).click();
  await expect(memberPage.getByText("Your pro shop order is in locker 112: 1 × Logo Polo (M).")).toBeVisible();
});
