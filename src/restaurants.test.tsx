// The clubhouse's dinner menu (members read it) and the pool house (a walk-up restaurant members order ahead from),
// laid out the same way (Leo, 2026-12-06).
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { createLocalAccountService, type Account } from "./accounts";
import App from "./App";
import { createBrowserRatingStore } from "./ratingStore";
import { optionsFromDraft, draftFrom } from "./halfway";
import { CLUBHOUSE_MENU, POOL_HOUSE, PRO_SHOP } from "./storefronts";
import { createLocalStorefrontStore, type StorefrontStore } from "./storefrontStore";
import { menuSectionNames, openAllMenuSections, openMemberSection, testAccount } from "./testAccounts";

const member = testAccount("member", { uid: "pat", name: "Pat Golfer" });
const clubhouseStaff = testAccount("staff", { uid: "casey", name: "Casey Clubhouse", duties: ["dining"] });
const poolStaff = testAccount("staff", { uid: "pia", name: "Pia Pool", duties: ["pool"] });

function openAppAs(account: Account, stores: { clubhouseMenu?: StorefrontStore; poolHouse?: StorefrontStore }) {
  return render(<App store={createBrowserRatingStore()} accounts={createLocalAccountService(account)} {...stores} />);
}

async function addItem(name: string, price: string, section: string, picture: string) {
  await userEvent.type(screen.getByLabelText("New item"), name);
  await userEvent.type(screen.getByLabelText("Price"), price);
  const sections = screen.getByLabelText("Section");
  await userEvent.selectOptions(sections, within(sections).getByRole("option", { name: section }));
  await userEvent.selectOptions(screen.getByLabelText("Picture"), picture);
  await userEvent.click(screen.getByRole("button", { name: "Add item" }));
}

describe("restaurants", () => {
  it("lets clubhouse staff set up the dinner menu, and members read it (finish line)", async () => {
    const clubhouseMenu = createLocalStorefrontStore([], [], { duty: "dining" });
    const staffApp = openAppAs(clubhouseStaff, { clubhouseMenu });
    await userEvent.click(screen.getByRole("button", { name: "Sections" }));
    // The starting sections set themselves up the first time.
    const sections = (await screen.findAllByRole("button", { name: /^Rename / })).map((button) =>
      button.getAttribute("aria-label")!.replace("Rename ", ""),
    );
    expect(sections).toEqual(CLUBHOUSE_MENU.startingCategories.map((section) => section.name));
    await userEvent.click(screen.getByRole("button", { name: "Menu" }));
    // The sample dinner menu is already there; staff add their own dishes to it.
    expect(await screen.findByRole("button", { name: "Edit Filet Mignon" })).toBeInTheDocument();
    await addItem("surf and turf", "68", "Entrées", "Steak");
    staffApp.unmount();

    openAppAs(member, { clubhouseMenu });
    await openMemberSection("Clubhouse");
    expect(screen.getByRole("button", { name: "Reserve a table" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Menu" }));
    await openAllMenuSections();
    const menu = within(screen.getByRole("region", { name: "Clubhouse menu" }));
    expect(menuSectionNames()).toEqual(CLUBHOUSE_MENU.startingCategories.map((section) => section.name));
    const entrees = within(menu.getByRole("region", { name: "Entrées" }));
    expect(entrees.getByText("Surf And Turf")).toBeInTheDocument();
    expect(entrees.getByText("$68.00")).toBeInTheDocument();
    // The sample dishes say what you choose, in one short line.
    const filet = entrees.getByText("Filet Mignon").closest("li")!;
    expect(within(filet).getByText("Choice of temperature")).toBeInTheDocument();
    const burgers = within(menu.getByRole("region", { name: "Burgers & Sandwiches" }));
    const clubBurger = burgers.getByText("Club Burger").closest("li")!;
    expect(within(clubBurger).getByText("Choice of temperature, cheese, toppings, and side")).toBeInTheDocument();
    // Members only read it: nothing to order with.
    expect(screen.queryByRole("button", { name: /Place order|One more/ })).toBeNull();
  });

  it("lets pool house staff add to the menu, and members order ahead for pickup (finish line)", async () => {
    const poolHouse = createLocalStorefrontStore([], [], { duty: "pool" });
    const staffApp = openAppAs(poolStaff, { poolHouse });
    await userEvent.click(screen.getByRole("button", { name: "Menu" }));
    await screen.findByRole("button", { name: "Edit Cheeseburger" });
    await addItem("lobster roll", "12", "Grill", "Plate");
    await addItem("watermelon juice", "4", "Drinks", "Lemonade");
    staffApp.unmount();

    const memberApp = openAppAs(member, { poolHouse });
    await openMemberSection("Pool House");
    await openAllMenuSections();
    expect(menuSectionNames()).toEqual(POOL_HOUSE.startingCategories.map((section) => section.name));
    await userEvent.click(screen.getByRole("button", { name: "One more Lobster Roll" }));
    await userEvent.click(screen.getByRole("button", { name: "One more Watermelon Juice" }));
    // Picked up at the pool house: there's no locker delivery here.
    expect(screen.queryByLabelText("Deliver to my locker")).toBeNull();
    expect(screen.getByText(/Pick it up at the pool house\./)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Place order" }));
    expect(screen.getByRole("status")).toHaveTextContent("You'll hear when it's ready at the pool house.");
    memberApp.unmount();

    const staffAgain = openAppAs(poolStaff, { poolHouse });
    const toFill = within(screen.getByRole("region", { name: "Orders to fill" }));
    expect(toFill.getByText("1 × Lobster Roll, 1 × Watermelon Juice")).toBeInTheDocument();
    expect(toFill.getByText("Pick up at the pool house")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Ready for pickup: Pat Golfer's order" }));
    staffAgain.unmount();

    openAppAs(member, { poolHouse });
    expect(screen.getByRole("button", { name: /^Notifications, / })).toHaveAccessibleName("Notifications, 1 new");
    await openMemberSection("Pool House");
    expect(screen.getByRole("region", { name: "Your pool house orders" })).toHaveTextContent(
      "Ready at the pool house · $16.00",
    );
  });

  it("shows members the pool house and the clubhouse menu laid out the same way", async () => {
    const section = { id: "s", name: "Specials", position: 0, picture: "plate" as const };
    const dish = { id: "d", name: "Lobster Roll", price: 2400, categoryId: "s", available: true };
    openAppAs(member, {
      clubhouseMenu: createLocalStorefrontStore([section], [dish]),
      poolHouse: createLocalStorefrontStore([section], [dish], { duty: "pool" }),
    });
    await openMemberSection("Clubhouse");
    await userEvent.click(screen.getByRole("button", { name: "Menu" }));
    await openAllMenuSections();
    const clubhouseRow = screen.getByText("Lobster Roll").closest("li")!;
    await openMemberSection("Pool House");
    await openAllMenuSections();
    const poolRow = screen.getByText("Lobster Roll").closest("li")!;
    // The same picture, name, and price, in the same kind of list.
    expect(clubhouseRow.querySelector(".menu-picture")).not.toBeNull();
    expect(poolRow.querySelector(".menu-picture")).not.toBeNull();
    expect(clubhouseRow.closest("ul")!.className).toBe(poolRow.closest("ul")!.className);
  });

  it("shows each section as a dropdown: closed at first, then open, with what's in your order (2026-12-06)", async () => {
    // The sample menu, loaded the way staff load it when they first open the app.
    const poolHouse = createLocalStorefrontStore([], [], { duty: "pool" });
    await poolHouse.setUpOnce(POOL_HOUSE.startingCategories, POOL_HOUSE.startingItems);
    openAppAs(member, { poolHouse });
    await openMemberSection("Pool House");
    // Every section starts closed: just its name and how many items.
    const snacks = screen.getByRole("button", { name: /^Snacks/ });
    expect(snacks).toHaveAttribute("aria-expanded", "false");
    expect(snacks).toHaveTextContent("Snacks5 items");
    expect(screen.queryByText("Basket of Fries")).toBeNull();

    await userEvent.click(snacks);
    expect(snacks).toHaveAttribute("aria-expanded", "true");
    await userEvent.click(screen.getByRole("button", { name: "One more Basket of Fries" }));
    await userEvent.click(screen.getByRole("button", { name: "One more Basket of Fries" }));
    // Closing it keeps the order, and the row says what's in it.
    await userEvent.click(snacks);
    expect(screen.queryByText("Basket of Fries")).toBeNull();
    expect(snacks).toHaveTextContent("2 in your order");
    expect(screen.getByText("$14.00")).toBeInTheDocument();
  });

  it("tells members when a menu isn't up yet", async () => {
    openAppAs(member, {});
    await openMemberSection("Pool House");
    expect(screen.getByText(/The menu isn't up yet/)).toBeInTheDocument();
  });

  it("gives staff with the pool house and clubhouse both, each on its own card", async () => {
    openAppAs(testAccount("staff", { name: "Jo Staff", duties: ["dining", "pool"] }), {});
    expect(screen.getByRole("button", { name: /^Clubhouse/ })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /^Pool House/ }));
    expect(
      within(screen.getByRole("navigation"))
        .getAllByRole("button")
        .map((b) => b.textContent),
    ).toEqual(["‹ Home", "Orders", "Menu", "Sections"]);
    expect(POOL_HOUSE.ordering).toBe(true);
  });

  it("starts each restaurant with its own sample menu, every dish in a real section with valid choices", () => {
    for (const storefront of [CLUBHOUSE_MENU, POOL_HOUSE]) {
      const sections = storefront.startingCategories.map((section) => section.name);
      const names = storefront.startingItems.map((item) => item.name);
      expect(new Set(names).size).toBe(names.length);
      for (const item of storefront.startingItems) {
        expect(sections).toContain(item.section);
        expect(storefront.pictures).toContain(item.picture);
        expect(item.price).toBeGreaterThan(0);
        expect(optionsFromDraft(draftFrom(item.options))).toEqual({ options: item.options ?? [] });
      }
      // Every section has something in it.
      expect(new Set(storefront.startingItems.map((item) => item.section)).size).toBe(sections.length);
    }
    // Two different menus: a sit-down dinner and a poolside grill.
    const clubhouse = new Set(CLUBHOUSE_MENU.startingItems.map((item) => item.name));
    const shared = POOL_HOUSE.startingItems.filter((item) => clubhouse.has(item.name)).map((item) => item.name);
    expect(shared).toEqual(["Caesar Salad"]);
    expect(PRO_SHOP.startingItems).toEqual([]);
  });
});
