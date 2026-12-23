// The pro shop: members buy the club's merchandise, picked up at the pro shop or delivered to their locker; pro shop
// staff keep the items and categories up to date (Leo, 2026-12-06).
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { createLocalAccountService, type Account, type AccountService } from "./accounts";
import App from "./App";
import { describeShopNews, type ShopCategory, type ShopItem, type ShopOrder } from "./proShop";
import { createLocalStorefrontStore, type StorefrontStore } from "./storefrontStore";
import { createBrowserRatingStore } from "./ratingStore";
import { PRO_SHOP } from "./storefronts";
import { menuSectionNames, openAllMenuSections, openMemberSection, testAccount } from "./testAccounts";

const member = testAccount("member", { uid: "pat", name: "Pat Golfer" });
const staff = testAccount("proshop", { uid: "sam", name: "Sam Shopkeeper" });

function openAppAs(account: Account | AccountService, proShop: StorefrontStore) {
  const accounts = "subscribe" in account ? account : createLocalAccountService(account);
  return render(<App store={createBrowserRatingStore()} accounts={accounts} proShop={proShop} />);
}

const mens: ShopCategory = { id: "mens", name: "Men's Apparel", position: 0, picture: "shirt" };
const headwear: ShopCategory = { id: "hats", name: "Headwear", position: 1, picture: "hat" };
const polo: ShopItem = {
  id: "polo",
  name: "Logo Polo",
  price: 8500,
  categoryId: "mens",
  available: true,
  options: [{ name: "Size", pickOne: true, choices: ["S", "M", "L", "XL"].map((name) => ({ name, extra: 0 })) }],
  maxExtra: 0,
};
const cap: ShopItem = { id: "cap", name: "Logo Cap", price: 3000, categoryId: "hats", available: true };

function shopWithItems() {
  return createLocalStorefrontStore([mens, headwear], [polo, cap]);
}

async function goToProShop() {
  await openMemberSection("Pro Shop");
  await openAllMenuSections();
}

describe("pro shop", () => {
  it("sets up the starting categories the first time staff open the app, and never again", async () => {
    const shop = createLocalStorefrontStore();
    const first = openAppAs(staff, shop);
    await userEvent.click(screen.getByRole("button", { name: "Categories" }));
    const names = (await screen.findAllByRole("button", { name: /^Rename / })).map((button) =>
      button.getAttribute("aria-label")!.replace("Rename ", ""),
    );
    expect(names).toEqual(PRO_SHOP.startingCategories.map((category) => category.name));
    // Staff remove one; opening the app again doesn't bring it back.
    await userEvent.click(screen.getByRole("button", { name: "Remove Gift Cards" }));
    first.unmount();
    openAppAs(staff, shop);
    await userEvent.click(screen.getByRole("button", { name: "Categories" }));
    expect(screen.queryByRole("button", { name: "Rename Gift Cards" })).toBeNull();
    expect(screen.getAllByRole("button", { name: /^Rename / })).toHaveLength(PRO_SHOP.startingCategories.length - 1);
  });

  it("lets staff add a polo with sizes, a member buy a Medium, and the member hear it's ready (finish line)", async () => {
    const shop = createLocalStorefrontStore([mens, headwear], []);
    const staffApp = openAppAs(staff, shop);
    await userEvent.click(screen.getByRole("button", { name: "Items" }));
    await userEvent.type(screen.getByLabelText("New item"), "logo polo");
    await userEvent.type(screen.getByLabelText("Price"), "85");
    await userEvent.selectOptions(screen.getByLabelText("Category"), "Men's Apparel");
    await userEvent.click(screen.getByRole("button", { name: "+ Add a set of choices" }));
    await userEvent.type(screen.getByLabelText("Name of this set"), "Size");
    await userEvent.type(screen.getByLabelText("Size choice 1"), "S");
    await userEvent.type(screen.getByLabelText("Size choice 2"), "M");
    await userEvent.click(screen.getByRole("button", { name: "+ Add a choice" }));
    await userEvent.type(screen.getByLabelText("Size choice 3"), "L");
    await userEvent.click(screen.getByRole("button", { name: "Add item" }));
    expect(within(screen.getByRole("region", { name: "Men's Apparel" })).getByText("Logo Polo")).toBeInTheDocument();
    staffApp.unmount();

    const memberApp = openAppAs(member, shop);
    await goToProShop();
    await userEvent.click(screen.getByRole("button", { name: "Choose Logo Polo" }));
    await userEvent.click(screen.getByLabelText("M"));
    await userEvent.click(screen.getByRole("button", { name: "Add Logo Polo · $85.00" }));
    expect(screen.getByText(/1 × Logo Polo \(M\) · \$85\.00/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Place order" }));
    expect(screen.getByRole("status")).toHaveTextContent("You'll hear when it's ready at the pro shop.");
    const yours = within(screen.getByRole("region", { name: "Your pro shop orders" }));
    expect(yours.getByText("Order placed · $85.00")).toBeInTheDocument();
    memberApp.unmount();

    const staffAgain = openAppAs(staff, shop);
    const toFill = within(screen.getByRole("region", { name: "Orders to fill" }));
    expect(toFill.getByText("1 × Logo Polo (M)")).toBeInTheDocument();
    expect(toFill.getByText("Pick up at the pro shop")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Ready for pickup: Pat Golfer's order" }));
    staffAgain.unmount();

    openAppAs(member, shop);
    expect(screen.getByRole("button", { name: /^Notifications, / })).toHaveAccessibleName("Notifications, 1 new");
    await userEvent.click(screen.getByRole("button", { name: /^Notifications, / }));
    expect(screen.getByText("Ready at the pro shop · $85.00")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Notifications, / })).toHaveAccessibleName("Notifications, nothing new");
  });

  it("delivers to the member's locker, saved on their account for next time", async () => {
    const shop = shopWithItems();
    const accounts = createLocalAccountService(member);
    const memberApp = openAppAs(accounts, shop);
    await goToProShop();
    await userEvent.click(screen.getByRole("button", { name: "One more Logo Cap" }));
    await userEvent.click(screen.getByLabelText("Deliver to my locker"));
    await userEvent.click(screen.getByRole("button", { name: "Place order" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Type your locker number");
    await userEvent.type(screen.getByLabelText("Locker number"), "112");
    await userEvent.click(screen.getByRole("button", { name: "Place order" }));
    expect(screen.getByRole("status")).toHaveTextContent("It'll be delivered to locker 112");
    memberApp.unmount();

    const staffApp = openAppAs(staff, shop);
    expect(screen.getByText("Deliver to locker 112")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Delivered to locker 112: Pat Golfer's order" }));
    expect(
      within(screen.getByRole("region", { name: "Done this week" })).getByText(/Delivered to locker 112/),
    ).toBeVisible();
    staffApp.unmount();

    // Next time, the locker is already there.
    openAppAs(accounts, shop);
    expect(screen.getByRole("button", { name: /^Notifications, / })).toHaveAccessibleName("Notifications, 1 new");
    await goToProShop();
    expect(screen.getByText("Delivered to locker 112 · $30.00")).toBeInTheDocument();
    expect(screen.getByLabelText(/Deliver to my locker \(112\)/)).toBeInTheDocument();
    await userEvent.click(screen.getByLabelText(/Deliver to my locker/));
    expect(screen.getByLabelText("Locker number")).toHaveValue("112");
  });

  it("lets staff mark a size sold out, so members can't pick it", async () => {
    const shop = shopWithItems();
    const staffApp = openAppAs(staff, shop);
    await userEvent.click(screen.getByRole("button", { name: "Items" }));
    await userEvent.click(screen.getByRole("button", { name: "Sold out choices for Logo Polo" }));
    await userEvent.click(screen.getByLabelText("XL"));
    expect(screen.getByText("Sold out: XL")).toBeInTheDocument();
    staffApp.unmount();

    openAppAs(member, shop);
    await goToProShop();
    await userEvent.click(screen.getByRole("button", { name: "Choose Logo Polo" }));
    expect(screen.getByLabelText("XL (sold out)")).toBeDisabled();
    expect(screen.getByLabelText("S")).toBeChecked();
  });

  it("lets staff rename, reorder, add, and remove categories, but not one with items", async () => {
    openAppAs(staff, shopWithItems());
    await userEvent.click(screen.getByRole("button", { name: "Categories" }));
    expect(screen.getByRole("button", { name: "Move Men's Apparel up" })).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Remove Men's Apparel" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Move Headwear up" }));
    const order = () =>
      screen.getAllByRole("button", { name: /^Rename / }).map((button) => button.getAttribute("aria-label"));
    expect(order()).toEqual(["Rename Headwear", "Rename Men's Apparel"]);

    await userEvent.click(screen.getByRole("button", { name: "Rename Headwear" }));
    const rename = screen.getByLabelText("New name for Headwear");
    await userEvent.clear(rename);
    await userEvent.type(rename, "Hats & Visors");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(order()).toEqual(["Rename Hats & Visors", "Rename Men's Apparel"]);

    await userEvent.type(screen.getByLabelText("New category"), "outerwear");
    await userEvent.click(screen.getByRole("button", { name: "Add category" }));
    expect(order()).toEqual(["Rename Hats & Visors", "Rename Men's Apparel", "Rename Outerwear"]);
    await userEvent.click(screen.getByRole("button", { name: "Remove Outerwear" }));
    expect(order()).toHaveLength(2);
  });

  it("shows members the shop by category, in staff's order, with a picture for each item", async () => {
    openAppAs(member, shopWithItems());
    await goToProShop();
    expect(menuSectionNames()).toEqual(["Men's Apparel", "Headwear"]);
    expect(screen.getByText("Logo Cap").closest("li")!.querySelector(".menu-picture")).not.toBeNull();
  });

  it("tells members when there's nothing for sale yet", async () => {
    openAppAs(member, createLocalStorefrontStore([mens], []));
    await goToProShop();
    expect(screen.getByText(/Nothing for sale yet/)).toBeInTheDocument();
  });

  it("tells the member where to find their order", () => {
    const order = { status: "delivered", locker: "112" } as ShopOrder;
    expect(describeShopNews(order, "1 × Logo Cap", PRO_SHOP)).toBe(
      "Your pro shop order is in locker 112: 1 × Logo Cap.",
    );
    expect(describeShopNews({ ...order, status: "ready" }, "1 × Logo Cap", PRO_SHOP)).toBe(
      "Your pro shop order is ready at the pro shop: 1 × Logo Cap.",
    );
  });
});
