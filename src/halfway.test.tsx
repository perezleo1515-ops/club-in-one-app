// The halfway house: members order ahead, charged to their club account; staff see orders live, mark them ready,
// and keep the menu up to date (Leo, 2026-11-23).
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { createLocalAccountService, type Account } from "./accounts";
import App from "./App";
import {
  AGE_RESTRICTED,
  describeOrder,
  formatPrice,
  HALFWAY_STARTING_MENU,
  MENU_PICTURES,
  draftFrom,
  maxExtra,
  optionsFromDraft,
  orderTotal,
  parsePrice,
} from "./halfway";
import { createLocalHalfwayStore, type HalfwayStore } from "./halfwayStore";
import { createBrowserRatingStore } from "./ratingStore";
import { createLocalRequestStore } from "./requestStore";
import { menuSectionNames, openAllMenuSections, openMemberSection, testAccount } from "./testAccounts";

const member = testAccount("member", { uid: "pat", name: "Pat Golfer" });
const staff = testAccount("halfway", { uid: "hh", name: "Hal Staff" });
const today = (() => {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
})();

function openAppAs(account: Account, halfway: HalfwayStore) {
  return render(
    <App store={createBrowserRatingStore()} accounts={createLocalAccountService(account)} halfway={halfway} />,
  );
}

function storeWithMenu() {
  return createLocalHalfwayStore([
    {
      id: "dog",
      name: "Hot Dog",
      price: 450,
      available: true,
      category: "food",
    },
    {
      id: "lem",
      name: "Lemonade",
      price: 300,
      available: true,
      category: "drinks",
    },
    {
      id: "beer",
      name: "Beer",
      price: 600,
      available: true,
      category: "alcohol",
    },
    { id: "chips", name: "Chips", price: 200, available: true },
    {
      id: "gone",
      name: "Chili",
      price: 600,
      available: false,
      category: "food",
    },
  ]);
}

async function goToHalfwayHouse() {
  await openMemberSection("Course");
  await userEvent.click(screen.getByRole("button", { name: "Halfway House" }));
  await openAllMenuSections();
}

describe("halfway house", () => {
  it("lets a member order, staff mark it ready, and the member see it's ready (finish line)", async () => {
    const halfway = storeWithMenu();
    const { unmount } = openAppAs(member, halfway);
    await goToHalfwayHouse();
    // Hidden (sold-out) items don't show.
    expect(screen.queryByText("Chili")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "One more Hot Dog" }));
    await userEvent.click(screen.getByRole("button", { name: "One more Hot Dog" }));
    await userEvent.click(screen.getByRole("button", { name: "One more Lemonade" }));
    await userEvent.selectOptions(screen.getByLabelText("Which nine are you finishing?"), "Blue");
    await userEvent.type(screen.getByLabelText("Note (optional)"), "no onions");
    expect(screen.getByText("$12.00")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Place order" }));
    expect(screen.getByRole("status")).toHaveTextContent("charged to your club account");
    const yours = within(screen.getByRole("region", { name: "Your orders today" }));
    expect(yours.getByText("2 × Hot Dog, 1 × Lemonade")).toBeInTheDocument();
    expect(yours.getByText("Order placed · $12.00")).toBeInTheDocument();
    unmount();

    const staffApp = openAppAs(staff, halfway);
    const toMake = within(screen.getByRole("region", { name: "Orders to make" }));
    expect(toMake.getByText("Pat Golfer")).toBeInTheDocument();
    expect(toMake.getByText("Note: no onions")).toBeInTheDocument();
    expect(toMake.getByText(/finishing Blue/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Ready: Pat Golfer's order" }));
    expect(toMake.getByText(/Ready to pick up/)).toBeInTheDocument();
    staffApp.unmount();

    // The member's bell lights up, and it takes them to their order.
    openAppAs(member, halfway);
    const bell = screen.getByRole("button", { name: /^Notifications, / });
    expect(bell).toHaveAccessibleName("Notifications, 1 new");
    await userEvent.click(bell);
    expect(screen.getByText("Ready to pick up · $12.00")).toBeInTheDocument();
    // Seeing it there clears the bell.
    expect(screen.getByRole("button", { name: /^Notifications, / })).toHaveAccessibleName("Notifications, nothing new");
  });

  it("shows staff a new order the moment it's placed, without a reload", async () => {
    const halfway = storeWithMenu();
    openAppAs(staff, halfway);
    expect(screen.getByText("No orders waiting.")).toBeInTheDocument();
    await act(() =>
      halfway.placeOrder({
        memberUid: "pat",
        memberName: "Pat Golfer",
        date: today,
        lines: [{ itemId: "lem", name: "Lemonade", price: 300, quantity: 1 }],
        turnAfter: "",
        note: "",
        caddieKey: "",
        caddieName: "",
      }),
    );
    expect(screen.getByText("New order from Pat Golfer: 1 × Lemonade.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Ready: Pat Golfer's order" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Notifications, 1 new" })).toBeInTheDocument();
  });

  it("lets staff add, edit, hide, and remove menu items", async () => {
    const halfway = createLocalHalfwayStore([], { menuSetUp: true });
    openAppAs(staff, halfway);
    await userEvent.click(screen.getByRole("button", { name: "Menu" }));
    expect(screen.getByText(/No items\. Members see/)).toBeInTheDocument();

    await userEvent.type(screen.getByLabelText("New item"), "hot dog");
    await userEvent.type(screen.getByLabelText("Price"), "4.5");
    await userEvent.click(screen.getByRole("button", { name: "Add item" }));
    expect(screen.getByText("Hot Dog")).toBeInTheDocument();
    expect(screen.getByText("$4.50")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Edit Hot Dog" }));
    const price = screen.getByLabelText("Price for Hot Dog");
    await userEvent.clear(price);
    await userEvent.type(price, "5");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(screen.getByText("$5.00")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Hide Hot Dog" }));
    expect(screen.getByText(/hidden from members/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Remove Hot Dog" }));
    expect(screen.getByText(/No items\. Members see/)).toBeInTheDocument();
  });

  it("keeps the next item staff are typing when the last save is confirmed late (2026-12-06)", async () => {
    // On the live database a new item shows before the save is confirmed; the confirmation used to wipe the form.
    const local = createLocalHalfwayStore([], { menuSetUp: true });
    let confirm = () => {};
    const slow: HalfwayStore = {
      ...local,
      addMenuItem: async (item) => {
        await local.addMenuItem(item);
        await new Promise<void>((resolve) => (confirm = resolve));
      },
    };
    openAppAs(staff, slow);
    await userEvent.click(screen.getByRole("button", { name: "Menu" }));
    await userEvent.type(screen.getByLabelText("New item"), "Hot Dog");
    await userEvent.type(screen.getByLabelText("Price"), "4.50");
    await userEvent.click(screen.getByRole("button", { name: "Add item" }));
    expect(await screen.findByRole("button", { name: "Edit Hot Dog" })).toBeInTheDocument();
    await userEvent.clear(screen.getByLabelText("New item"));
    await userEvent.type(screen.getByLabelText("New item"), "Pretzel");
    await act(async () => confirm());
    expect(screen.getByLabelText("New item")).toHaveValue("Pretzel");
  });

  it("refuses a menu item without a name or a real price", async () => {
    openAppAs(staff, createLocalHalfwayStore([], { menuSetUp: true }));
    await userEvent.click(screen.getByRole("button", { name: "Menu" }));
    await userEvent.click(screen.getByRole("button", { name: "Add item" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Type the item's name.");
    await userEvent.type(screen.getByLabelText("New item"), "Pretzel");
    await userEvent.type(screen.getByLabelText("Price"), "cheap");
    await userEvent.click(screen.getByRole("button", { name: "Add item" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Type a price like 4.50.");
  });

  it("asks for at least one item, and lets a member cancel before it's ready", async () => {
    openAppAs(member, storeWithMenu());
    await goToHalfwayHouse();
    await userEvent.click(screen.getByRole("button", { name: "Place order" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Add at least one item to your order.");
    await userEvent.click(screen.getByRole("button", { name: "One more Lemonade" }));
    await userEvent.click(screen.getByRole("button", { name: "Place order" }));
    await userEvent.click(screen.getByRole("button", { name: "Cancel order" }));
    expect(screen.getByText(/Cancelled · \$3\.00/)).toBeInTheDocument();
  });

  it("groups the menu by category, and items from before categories show under Food", async () => {
    openAppAs(member, storeWithMenu());
    await goToHalfwayHouse();
    const headings = menuSectionNames();
    expect(headings).toEqual(["Food", "Non-alcoholic beverages", "Alcoholic beverages"]);
    const food = within(screen.getByRole("region", { name: "Food" }));
    expect(food.getByText("Hot Dog")).toBeInTheDocument();
    expect(food.getByText("Chips")).toBeInTheDocument();
  });

  it("lets a member order for their caddie, at the caddie window, but not alcohol (finish line)", async () => {
    const halfway = storeWithMenu();
    const { unmount } = openAppAs(member, halfway);
    await goToHalfwayHouse();
    // No "for my caddie" on alcohol: most caddies are in high school.
    const beerRow = screen.getByText("Beer").closest("li")!;
    expect(within(beerRow).queryByLabelText("For my caddie")).toBeNull();

    await userEvent.click(screen.getByRole("button", { name: "One more Hot Dog" }));
    const dogRow = screen.getByText("Hot Dog").closest("li")!;
    await userEvent.click(within(dogRow).getByLabelText("For my caddie"));
    const lemonadeRow = screen.getByText("Lemonade").closest("li")!;
    await userEvent.click(within(lemonadeRow).getByLabelText("For my caddie"));
    await userEvent.click(screen.getByRole("button", { name: "One more Lemonade for your caddie" }));
    expect(screen.getByText("$15.00")).toBeInTheDocument();

    // The caddie has to be picked before it can be sent.
    await userEvent.click(screen.getByRole("button", { name: "Place order" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Enter your caddie's name or number");
    await userEvent.type(screen.getByLabelText("Your caddie"), "B-38");
    await userEvent.click(screen.getByRole("button", { name: "Place order" }));
    expect(screen.getByRole("status")).toHaveTextContent("Your caddie's items will be at the caddie window");
    const yours = within(screen.getByRole("region", { name: "Your orders today" }));
    expect(yours.getByText("1 × Hot Dog; for Ella Hilton: 1 × Hot Dog, 2 × Lemonade")).toBeInTheDocument();
    unmount();

    // Staff see which window each item goes to.
    const staffApp = openAppAs(staff, halfway);
    const toMake = within(screen.getByRole("region", { name: "Orders to make" }));
    expect(toMake.getByText("Member window:").parentElement).toHaveTextContent("Member window: 1 × Hot Dog");
    expect(toMake.getByText("Caddie window, for Ella Hilton:").parentElement).toHaveTextContent(
      "Caddie window, for Ella Hilton: 1 × Hot Dog, 2 × Lemonade",
    );
    staffApp.unmount();

    // The caddie hears the moment it's ready, and it stays on their bell until staff mark it picked up.
    const caddie = testAccount("caddie", {
      uid: "ella",
      name: "Ella Hilton",
      caddieNumber: "B-38",
    });
    const caddieApp = openAppAs(caddie, halfway);
    expect(screen.getByRole("button", { name: /^Notifications, / })).toHaveAccessibleName("Notifications, nothing new");
    const [order] = await todaysOrders(halfway);
    await act(() => halfway.setStatus(order, "ready"));
    expect(screen.getByRole("button", { name: /^Notifications, / })).toHaveAccessibleName("Notifications, 1 new");
    expect(
      screen.getByText(
        "Pat Golfer got you food at the halfway house. It's ready at the caddie window: 1 × Hot Dog, 2 × Lemonade.",
      ),
    ).toBeInTheDocument();
    caddieApp.unmount();

    // Another caddie hears nothing.
    const other = testAccount("caddie", {
      uid: "lp",
      name: "Leo Perez",
      caddieNumber: "B-60",
    });
    const otherApp = openAppAs(other, halfway);
    expect(screen.getByRole("button", { name: /^Notifications, / })).toHaveAccessibleName("Notifications, nothing new");
    otherApp.unmount();

    const staffAgain = openAppAs(staff, halfway);
    await userEvent.click(screen.getByRole("button", { name: "Picked up: Pat Golfer's order" }));
    staffAgain.unmount();
    openAppAs(caddie, halfway);
    expect(screen.getByRole("button", { name: /^Notifications, / })).toHaveAccessibleName("Notifications, nothing new");
  });

  it("lets staff put an item in a category, and change it", async () => {
    openAppAs(staff, createLocalHalfwayStore([], { menuSetUp: true }));
    await userEvent.click(screen.getByRole("button", { name: "Menu" }));
    await userEvent.type(screen.getByLabelText("New item"), "Gatorade");
    await userEvent.type(screen.getByLabelText("Price"), "3");
    await userEvent.selectOptions(screen.getByLabelText("Category"), "Non-alcoholic beverages");
    await userEvent.click(screen.getByRole("button", { name: "Add item" }));
    expect(within(screen.getByRole("region", { name: "Non-alcoholic beverages" })).getByText("Gatorade")).toBeVisible();

    await userEvent.click(screen.getByRole("button", { name: "Edit Gatorade" }));
    await userEvent.selectOptions(screen.getByLabelText("Category for Gatorade"), "Snacks");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(within(screen.getByRole("region", { name: "Snacks" })).getByText("Gatorade")).toBeVisible();
    expect(screen.queryByRole("region", { name: "Non-alcoholic beverages" })).toBeNull();
  });

  it("comes preloaded the first time staff open the app, with a picture for every item, and never reloads", async () => {
    const halfway = createLocalHalfwayStore();
    const first = openAppAs(staff, halfway);
    await userEvent.click(screen.getByRole("button", { name: "Menu" }));
    const food = within(await screen.findByRole("region", { name: "Food" }));
    expect(food.getByText("Burger")).toBeInTheDocument();
    expect(
      food.getByText(/Cheese: No Cheese, American, Cheddar, Swiss, Pepper Jack · Toppings: Bacon \(\+\$1\.50\)/),
    ).toBeInTheDocument();
    expect(screen.getAllByRole("listitem").filter((item) => item.querySelector(".menu-picture"))).toHaveLength(
      HALFWAY_STARTING_MENU.length,
    );
    // Staff take an item off; opening the app again doesn't bring the menu back.
    await userEvent.click(screen.getByRole("button", { name: "Remove Burger" }));
    first.unmount();
    openAppAs(staff, halfway);
    await userEvent.click(screen.getByRole("button", { name: "Menu" }));
    expect(screen.queryByRole("button", { name: "Edit Burger" })).toBeNull();
    expect(screen.getAllByRole("listitem").filter((item) => item.querySelector(".menu-picture"))).toHaveLength(
      HALFWAY_STARTING_MENU.length - 1,
    );
  });

  it("doesn't load the starting menu for members, who can't change the menu", async () => {
    openAppAs(member, createLocalHalfwayStore());
    await goToHalfwayHouse();
    expect(screen.getByText(/The menu isn't up yet/)).toBeInTheDocument();
  });

  it("lets a member build a burger with their cheese and toppings, priced with the extras", async () => {
    const halfway = createLocalHalfwayStore();
    await halfway.loadStartingMenuOnce(HALFWAY_STARTING_MENU);
    const { unmount } = openAppAs(member, halfway);
    await goToHalfwayHouse();
    await userEvent.click(screen.getByRole("button", { name: "Choose Burger" }));
    const choices = within(screen.getByRole("group", { name: "Choices for Burger" }));
    // Starts on "No Cheese"; pick cheddar, bacon (+$1.50), and lettuce.
    expect(choices.getByLabelText("No Cheese")).toBeChecked();
    await userEvent.click(choices.getByLabelText("Cheddar"));
    await userEvent.click(choices.getByLabelText("Bacon (+$1.50)"));
    await userEvent.click(choices.getByLabelText("Lettuce"));
    await userEvent.click(choices.getByRole("button", { name: "Add Burger · $12.50" }));
    expect(screen.getByText(/1 × Burger \(Cheddar, Bacon, Lettuce\) · \$12\.50/)).toBeInTheDocument();

    // A second, plain one for the caddie is its own line.
    await userEvent.click(screen.getByRole("button", { name: "Choose Burger" }));
    await userEvent.click(
      within(screen.getByRole("group", { name: "Choices for Burger" })).getByLabelText("For my caddie"),
    );
    await userEvent.click(screen.getByRole("button", { name: "Add Burger · $11.00" }));
    expect(screen.getByText(/1 × Burger \(No Cheese\) · \$11\.00 · for your caddie/)).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("Your caddie"), "B-38");
    expect(screen.getByText("$23.50")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Place order" }));
    const yours = within(screen.getByRole("region", { name: "Your orders today" }));
    expect(
      yours.getByText("1 × Burger (Cheddar, Bacon, Lettuce); for Ella Hilton: 1 × Burger (No Cheese)"),
    ).toBeInTheDocument();
    unmount();

    openAppAs(staff, halfway);
    expect(screen.getByText("Member window:").parentElement).toHaveTextContent("1 × Burger (Cheddar, Bacon, Lettuce)");
  });

  it("lets staff give a new item choices, and members pick from them (Leo: staff should be able to add/change them)", async () => {
    const halfway = createLocalHalfwayStore([], { menuSetUp: true });
    const staffApp = openAppAs(staff, halfway);
    await userEvent.click(screen.getByRole("button", { name: "Menu" }));
    await userEvent.type(screen.getByLabelText("New item"), "Nachos");
    await userEvent.type(screen.getByLabelText("Price"), "7");
    await userEvent.click(screen.getByRole("button", { name: "+ Add a set of choices" }));
    await userEvent.type(screen.getByLabelText("Name of this set"), "Toppings");
    await userEvent.click(screen.getByLabelText("Pick any"));
    await userEvent.type(screen.getByLabelText("Toppings choice 1"), "Jalapeños");
    await userEvent.type(screen.getByLabelText("Toppings choice 2"), "Guacamole");
    await userEvent.type(screen.getByLabelText("Toppings choice 2 extra charge"), "1.25");
    await userEvent.click(screen.getByRole("button", { name: "Add item" }));
    expect(screen.getByText("Toppings: Jalapeños, Guacamole (+$1.25)")).toBeInTheDocument();
    staffApp.unmount();

    openAppAs(member, halfway);
    await goToHalfwayHouse();
    await userEvent.click(screen.getByRole("button", { name: "Choose Nachos" }));
    await userEvent.click(screen.getByLabelText("Guacamole (+$1.25)"));
    expect(screen.getByRole("button", { name: "Add Nachos · $8.25" })).toBeInTheDocument();
  });

  it("lets staff change an item's choices, or take them all away", async () => {
    const halfway = createLocalHalfwayStore();
    await halfway.loadStartingMenuOnce(HALFWAY_STARTING_MENU.filter((item) => item.name === "Burger"));
    openAppAs(staff, halfway);
    await userEvent.click(screen.getByRole("button", { name: "Menu" }));
    await userEvent.click(screen.getByRole("button", { name: "Edit Burger" }));
    // Raise bacon to $2 and drop pickles.
    const bacon = screen.getByLabelText("Toppings choice 1 extra charge");
    await userEvent.clear(bacon);
    await userEvent.type(bacon, "2");
    await userEvent.click(screen.getByRole("button", { name: "Remove Pickles from Toppings" }));
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(screen.getByText(/Toppings: Bacon \(\+\$2\.00\), Lettuce, Tomato, Onion$/)).toBeInTheDocument();
    const [burger] = await new Promise<import("./halfway").MenuItem[]>((resolve) =>
      halfway.subscribeMenu(resolve, () => {}),
    );
    expect(burger.maxExtra).toBe(200);

    await userEvent.click(screen.getByRole("button", { name: "Edit Burger" }));
    await userEvent.click(screen.getByRole("button", { name: "Remove Cheese" }));
    await userEvent.click(screen.getByRole("button", { name: "Remove Toppings" }));
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(screen.queryByText(/Toppings:/)).toBeNull();
    const [plain] = await new Promise<import("./halfway").MenuItem[]>((resolve) =>
      halfway.subscribeMenu(resolve, () => {}),
    );
    expect(plain.options).toBeUndefined();
    expect(plain.maxExtra).toBeUndefined();
  });

  it("tells staff what's wrong with choices they typed", async () => {
    openAppAs(staff, createLocalHalfwayStore([], { menuSetUp: true }));
    await userEvent.click(screen.getByRole("button", { name: "Menu" }));
    await userEvent.type(screen.getByLabelText("New item"), "Soup");
    await userEvent.type(screen.getByLabelText("Price"), "5");
    await userEvent.click(screen.getByRole("button", { name: "+ Add a set of choices" }));
    await userEvent.type(screen.getByLabelText("set 1 choice 1"), "Cup");
    await userEvent.click(screen.getByRole("button", { name: "Add item" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Give each set of choices a name, like Cheese or Toppings.");
    await userEvent.type(screen.getByLabelText("Name of this set"), "Size");
    await userEvent.type(screen.getByLabelText("Size choice 2"), "Bowl");
    await userEvent.type(screen.getByLabelText("Size choice 2 extra charge"), "lots");
    await userEvent.click(screen.getByRole("button", { name: "Add item" }));
    expect(screen.getByRole("alert")).toHaveTextContent("The extra charge for Bowl should be a price like 1.50");
  });

  it("tells members when there's no menu yet", async () => {
    openAppAs(member, createLocalHalfwayStore());
    await goToHalfwayHouse();
    expect(screen.getByText(/The menu isn't up yet. You can still order at the window./)).toBeInTheDocument();
  });
});

describe("prices", () => {
  it.each([
    ["4.50", 450],
    ["$4.5", 450],
    ["4", 400],
    [" 12.05 ", 1205],
  ])("reads %j as %i cents", (typed, cents) => {
    expect(parsePrice(typed)).toBe(cents);
  });

  it.each(["", "free", "4.555", "-3"])("rejects %j", (typed) => {
    expect(parsePrice(typed)).toBeNull();
  });

  it("describes an order with the caddie's items named", () => {
    const lines = [
      { itemId: "a", name: "Hot Dog", price: 450, quantity: 1 },
      {
        itemId: "a",
        name: "Hot Dog",
        price: 450,
        quantity: 1,
        forCaddie: true,
      },
    ];
    expect(describeOrder({ lines, caddieName: "Ella Hilton" })).toBe("1 × Hot Dog; for Ella Hilton: 1 × Hot Dog");
    expect(describeOrder({ lines: lines.slice(1), caddieName: "Ella Hilton" })).toBe("for Ella Hilton: 1 × Hot Dog");
  });

  it("starts with a picture, a category, and sensible prices for every item, and the burger's most extra is bacon", () => {
    for (const item of HALFWAY_STARTING_MENU) {
      expect(MENU_PICTURES).toContain(item.picture);
      expect(item.price).toBeGreaterThan(0);
      expect(item.name.length).toBeLessThanOrEqual(60);
    }
    // Leo's list is all there, with plenty more (Leo: "add a lot more to the starting menu").
    const names = HALFWAY_STARTING_MENU.map((item) => item.name);
    for (const name of [
      "Hot Dog",
      "Burger",
      "Coors Light",
      "Vodka Lemonade",
      "Gatorade",
      "Twix",
      "Kit Kat",
      "Frozen Grapes",
      "Beef Stick",
      "Granola Bar",
      "Chicken Salad Sandwich",
      "Ham Sandwich",
      "Turkey Sandwich",
      "Bag of Chips",
      "Bag of Pretzels",
    ]) {
      expect(names).toContain(name);
    }
    expect(names.length).toBeGreaterThanOrEqual(60);
    expect(new Set(names).size).toBe(names.length);
    // Every category has something, and the beer and cigars are where "For my caddie" can't reach them.
    expect(new Set(HALFWAY_STARTING_MENU.map((item) => item.category)).size).toBe(8);
    expect(HALFWAY_STARTING_MENU.find((item) => item.name === "Coors Light")!.category).toBe("alcohol");
    expect(AGE_RESTRICTED).toContain(HALFWAY_STARTING_MENU.find((item) => item.name === "Cigar")!.category);
    // Every item's choices pass the same checks as choices staff type in, so staff can edit them without surprises.
    for (const item of HALFWAY_STARTING_MENU) {
      expect(optionsFromDraft(draftFrom(item.options))).toEqual({ options: item.options ?? [] });
    }
    const burger = HALFWAY_STARTING_MENU.find((item) => item.name === "Burger")!;
    expect(maxExtra(burger.options)).toBe(150);
  });

  it("adds up an order exactly", () => {
    expect(
      formatPrice(
        orderTotal([
          { itemId: "a", name: "A", price: 450, quantity: 2 },
          { itemId: "b", name: "B", price: 305, quantity: 3 },
        ]),
      ),
    ).toBe("$18.15");
  });
});

describe("notifications when one feature can't load (2026-11-30 review)", () => {
  it("still shows a member's caddie-request notifications if the halfway house fails to load", async () => {
    const broken: HalfwayStore = {
      ...createLocalHalfwayStore(),
      subscribeOrders: (_account, _today, _onChange, onError) => {
        onError("Couldn't load halfway house orders.");
        return () => {};
      },
    };
    const requests = createLocalRequestStore();
    await requests.add({
      memberUid: "pat",
      memberName: "Pat Golfer",
      caddieKey: "B-38",
      caddieName: "Ella Hilton",
      date: today,
      time: "09:00",
    });
    await requests.answer(await firstRequest(requests), {
      by: "caddie",
      accept: true,
    });
    await requests.answer(await firstRequest(requests), {
      by: "master",
      accept: true,
    });
    render(
      <App
        store={createBrowserRatingStore()}
        accounts={createLocalAccountService(member)}
        halfway={broken}
        requests={requests}
      />,
    );
    expect(screen.getByRole("button", { name: /^Notifications, / })).toHaveAccessibleName("Notifications, 1 new");
  });
});

function firstRequest(requests: ReturnType<typeof createLocalRequestStore>) {
  return new Promise<import("./requests").CaddieRequest>((resolve) =>
    requests.subscribe(
      testAccount("master"),
      (all) => resolve(all[0]),
      () => {},
    ),
  );
}

function todaysOrders(halfway: HalfwayStore) {
  return new Promise<import("./halfway").HalfwayOrder[]>((resolve) =>
    halfway.subscribeOrders(staff, today, resolve, () => {}),
  );
}
