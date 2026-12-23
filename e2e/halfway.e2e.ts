// The halfway house in a real browser, against the real database rules: staff put an item on the menu, a member
// orders it, staff see the order arrive and mark it ready, and the member's bell lights up (Leo's finish line,
// 2026-11-23).
import { expect, test } from "@playwright/test";
import {
  closeAllWindows,
  giveRole,
  makeCaddieMaster,
  openAllMenuSections,
  openMemberSection,
  resetLocalServices,
  setRecord,
  signIn,
  signUpAsMember,
} from "./helpers";

const master = { name: "Morgan Master", email: "master@example.com" };
const staff = { name: "Hal Staff", email: "hal@example.com" };
const member = { name: "Pat Golfer", email: "pat@example.com" };
const caddie = { name: "Ella Hilton", email: "ella@example.com" };

test.afterEach(closeAllWindows);
test.beforeEach(resetLocalServices);

/** These tests build their own small menu, so the starting menu counts as already loaded. */
const menuAlreadySetUp = () => setRecord("halfwaySettings/menu", { startingMenuLoaded: true });

test("a member's order reaches the halfway house, and the member hears when it's ready", async ({ browser }) => {
  await menuAlreadySetUp();
  const staffPage = await signIn(browser, staff);
  await signUpAsMember(staffPage);
  const memberPage = await signIn(browser, member);
  await signUpAsMember(memberPage);

  // The caddie master approves both and makes one halfway house staff.
  await giveRole(staff.email, "staff", ["halfway"]);
  await giveRole(member.email, "member");

  // Staff put an item on the menu.
  await staffPage.getByRole("navigation").getByRole("button", { name: "Menu" }).click();
  await staffPage.getByLabel("New item").fill("Hot dog");
  await staffPage.getByLabel("Price").fill("4.50");
  await staffPage.getByRole("button", { name: "Add item" }).click();
  await expect(staffPage.getByText("$4.50")).toBeVisible();
  await staffPage.getByRole("navigation").getByRole("button", { name: "Orders" }).click();

  // The member orders two.
  await openMemberSection(memberPage, "Course");
  await memberPage.getByRole("navigation").getByRole("button", { name: "Halfway House" }).click();
  await openAllMenuSections(memberPage);
  await memberPage.getByRole("button", { name: "One more Hot Dog" }).click();
  await memberPage.getByRole("button", { name: "One more Hot Dog" }).click();
  await memberPage.getByRole("button", { name: "Place order" }).click();
  await expect(memberPage.getByRole("status")).toContainText("charged to your club account");

  // Staff see it arrive without reloading, and mark it ready while the member is elsewhere in the app.
  await expect(staffPage.getByText("New order from Pat Golfer: 2 × Hot Dog.")).toBeVisible();
  await memberPage.getByRole("button", { name: "‹ Home" }).click();
  await staffPage.getByRole("button", { name: "Ready: Pat Golfer's order" }).click();

  await expect(memberPage.getByText("Your halfway house order is ready: 2 × Hot Dog.")).toBeVisible();
  const bell = memberPage.getByRole("button", { name: /^Notifications, / });
  await expect(bell).toHaveAccessibleName("Notifications, 1 new");
  await bell.click();
  await expect(memberPage.getByText("Ready to pick up · $9.00")).toBeVisible();
  await expect(bell).toHaveAccessibleName("Notifications, nothing new");
});

// Leo's finish line, 2026-12-05: the menu in categories, and food for the caddie at the caddie window, never alcohol.
test("a member orders for their caddie, staff see it by window, and the caddie hears it's ready", async ({
  browser,
}) => {
  await setRecord("caddies/B-38", { name: "Ella Hilton" });
  await menuAlreadySetUp();
  const masterPage = await signIn(browser, master);
  await makeCaddieMaster(master.email);
  const staffPage = await signIn(browser, staff);
  await signUpAsMember(staffPage);
  const memberPage = await signIn(browser, member);
  await signUpAsMember(memberPage);
  const caddiePage = await signIn(browser, caddie);
  await caddiePage.getByLabel("Yes, I caddie").check();
  await caddiePage.getByLabel(/What grade are you in/).selectOption("Junior in high school");
  await caddiePage.getByLabel("Yes, I'm returning").check();
  await caddiePage.getByLabel("What was your caddie number last summer?").fill("B-38");
  await caddiePage.getByRole("button", { name: "Save" }).click();
  await expect(caddiePage.getByRole("status")).toContainText("last summer B-38");

  // The caddie master approves the caddie; the staff member and the member are set up directly.
  await masterPage.getByRole("navigation").getByRole("button", { name: "Accounts" }).click();
  await masterPage.getByRole("button", { name: "Approve Ella Hilton" }).click();
  await giveRole(staff.email, "staff", ["halfway"]);
  await giveRole(member.email, "member");

  // Staff add items in different categories.
  await staffPage.getByRole("navigation").getByRole("button", { name: "Menu" }).click();
  for (const [name, price, category] of [
    ["Hot Dog", "4.50", "Food"],
    ["Gatorade", "3", "Non-alcoholic beverages"],
    ["Beer", "6", "Alcoholic beverages"],
  ]) {
    await staffPage.getByLabel("New item").fill(name);
    await staffPage.getByLabel("Price").fill(price);
    await staffPage.getByLabel("Category").selectOption(category);
    await staffPage.getByRole("button", { name: "Add item" }).click();
    await expect(staffPage.getByRole("region", { name: category }).getByText(name)).toBeVisible();
  }
  await staffPage.getByRole("navigation").getByRole("button", { name: "Orders" }).click();

  // The member orders a hot dog for themselves, and a hot dog and a Gatorade for Ella. No "for my caddie" on beer.
  await openMemberSection(memberPage, "Course");
  await memberPage.getByRole("navigation").getByRole("button", { name: "Halfway House" }).click();
  await openAllMenuSections(memberPage);
  const row = (name: string) => memberPage.getByRole("listitem").filter({ hasText: name });
  await expect(row("Beer").getByLabel("For my caddie")).toHaveCount(0);
  await memberPage.getByRole("button", { name: "One more Hot Dog", exact: true }).click();
  await row("Hot Dog").getByLabel("For my caddie").check();
  await row("Gatorade").getByLabel("For my caddie").check();
  await memberPage.getByLabel("Your caddie", { exact: true }).fill("B-38");
  await memberPage.getByRole("button", { name: "Place order" }).click();
  await expect(memberPage.getByRole("status")).toContainText("caddie window");

  // Staff see it split by window, and mark it ready.
  await expect(staffPage.getByText("Caddie window, for Ella Hilton:")).toBeVisible();
  await expect(staffPage.getByText("Member window:")).toBeVisible();
  await staffPage.getByRole("button", { name: "Ready: Pat Golfer's order" }).click();

  // Ella's phone hears it, and so does the member's.
  await expect(
    caddiePage.getByText(
      "Pat Golfer got you food at the halfway house. It's ready at the caddie window: 1 × Gatorade, 1 × Hot Dog.",
    ),
  ).toBeVisible();
  await expect(caddiePage.getByRole("button", { name: /^Notifications, / })).toHaveAccessibleName(
    "Notifications, 1 new",
  );
  await expect(memberPage.getByText(/Your halfway house order is ready/)).toBeVisible();
});

// Leo, 2026-12-05: a starting menu with a picture for every item, and real choices for the burger.
test("the starting menu loads by itself for staff, and a member orders a burger with their choices", async ({
  browser,
}) => {
  const staffPage = await signIn(browser, staff);
  await signUpAsMember(staffPage);
  const memberPage = await signIn(browser, member);
  await signUpAsMember(memberPage);
  await giveRole(staff.email, "staff", ["halfway"]);
  await giveRole(member.email, "member");

  await staffPage.getByRole("navigation").getByRole("button", { name: "Menu" }).click();
  await expect(staffPage.getByRole("region", { name: "Golf essentials" }).getByText("Golf Glove")).toBeVisible();
  await staffPage.getByRole("navigation").getByRole("button", { name: "Orders" }).click();

  await openMemberSection(memberPage, "Course");
  await memberPage.getByRole("navigation").getByRole("button", { name: "Halfway House" }).click();
  await openAllMenuSections(memberPage);
  await memberPage.getByRole("button", { name: "Choose Burger" }).click();
  const choices = memberPage.getByRole("group", { name: "Choices for Burger" });
  await choices.getByLabel("Swiss").check();
  await choices.getByLabel("Bacon (+$1.50)").check();
  await choices.getByLabel("Tomato").check();
  await choices.getByRole("button", { name: "Add Burger · $12.50" }).click();
  await memberPage.getByRole("button", { name: "One more Coors Light" }).click();
  await memberPage.getByRole("button", { name: "Place order" }).click();
  await expect(memberPage.getByRole("status")).toContainText("Order sent!");

  await expect(staffPage.getByText("Member window:").locator("..")).toHaveText(
    "Member window: 1 × Coors Light, 1 × Burger (Swiss, Bacon, Tomato)",
  );
  await expect(staffPage.getByText(/\$18\.50/)).toBeVisible();
});
