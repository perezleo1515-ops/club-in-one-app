// The halfway house: members order food ahead from the course so it's ready at the turn, charged to their club
// account. Halfway house staff keep the menu up to date in the app and mark each order ready, then picked up. A member
// can order items for their caddie, which are handed out at the caddie window (Leo, 2026-12-05).

/** The menu's sections, in the order members see them. Staff put each item in one. */
export type MenuCategory = "breakfast" | "food" | "snacks" | "sweets" | "drinks" | "alcohol" | "cigars" | "essentials";

export const MENU_CATEGORIES: MenuCategory[] = [
  "breakfast",
  "food",
  "snacks",
  "sweets",
  "drinks",
  "alcohol",
  "cigars",
  "essentials",
];

export const CATEGORY_LABELS: Record<MenuCategory, string> = {
  breakfast: "Breakfast",
  food: "Food",
  snacks: "Snacks",
  sweets: "Sweets & ice cream",
  drinks: "Non-alcoholic beverages",
  alcohol: "Alcoholic beverages",
  cigars: "Cigars",
  essentials: "Golf essentials",
};

/** The drawn pictures staff can give an item (see MenuPicture.tsx). Club-neutral, so any club can use them. */
export const MENU_PICTURES = [
  "plate",
  "hotDog",
  "burger",
  "sandwich",
  "wrap",
  "pizza",
  "breakfastSandwich",
  "coffee",
  "chips",
  "pretzels",
  "beefStick",
  "granolaBar",
  "grapes",
  "banana",
  "apple",
  "nuts",
  "cookie",
  "candyBar",
  "iceCream",
  "sportsDrink",
  "water",
  "soda",
  "lemonade",
  "beer",
  "cocktail",
  "cigar",
  "golfBalls",
  "tees",
  "sunscreen",
  "glove",
] as const;
export type MenuPictureName = (typeof MENU_PICTURES)[number];

export const PICTURE_LABELS: Record<MenuPictureName, string> = {
  plate: "Plate",
  hotDog: "Hot dog",
  burger: "Burger",
  sandwich: "Sandwich",
  wrap: "Wrap",
  pizza: "Pizza",
  breakfastSandwich: "Breakfast sandwich",
  coffee: "Coffee",
  chips: "Chips",
  pretzels: "Pretzels",
  beefStick: "Beef stick",
  granolaBar: "Granola bar",
  grapes: "Grapes",
  banana: "Banana",
  apple: "Apple",
  nuts: "Nuts",
  cookie: "Cookie",
  candyBar: "Candy bar",
  iceCream: "Ice cream",
  sportsDrink: "Sports drink",
  water: "Water",
  soda: "Soda",
  lemonade: "Lemonade",
  beer: "Beer",
  cocktail: "Cocktail",
  cigar: "Cigar",
  golfBalls: "Golf balls",
  tees: "Tees",
  sunscreen: "Sunscreen",
  glove: "Glove",
};

export function pictureOf(item: Pick<MenuItem, "picture">): MenuPictureName {
  return item.picture && (MENU_PICTURES as readonly string[]).includes(item.picture) ? item.picture : "plate";
}

/** One choice for an item, like "Cheddar" or "Bacon", and what it adds to the price (in cents). */
export interface MenuChoice {
  name: string;
  extra: number;
}

/** A set of choices for an item: pick exactly one (like the cheese), or any number (like toppings). */
export interface MenuOptionGroup {
  name: string;
  pickOne: boolean;
  choices: MenuChoice[];
}

/** The most an item's choices can add, which the database rules use to check an order's price. */
export function maxExtra(options: MenuOptionGroup[] = []): number {
  return options.reduce(
    (sum, group) =>
      sum +
      (group.pickOne
        ? Math.max(0, ...group.choices.map((choice) => choice.extra))
        : group.choices.reduce((total, choice) => total + choice.extra, 0)),
    0,
  );
}

export const MAX_OPTION_GROUPS = 4; // the database rules allow up to this many
export const MAX_CHOICES_PER_GROUP = 10;
/** A line can carry up to 12 choices (the database rules' limit): one per pick-one group, any number from the rest. */
export const MAX_CHOICES_PER_LINE = 12;

/** Choices as staff type them: names and prices as text, checked and turned into MenuOptionGroups when saved. */
export interface OptionGroupDraft {
  name: string;
  pickOne: boolean;
  choices: { name: string; extra: string }[];
}

export function draftFrom(options: MenuOptionGroup[] = []): OptionGroupDraft[] {
  return options.map((group) => ({
    name: group.name,
    pickOne: group.pickOne,
    choices: group.choices.map((choice) => ({
      name: choice.name,
      extra: choice.extra > 0 ? (choice.extra / 100).toFixed(2) : "",
    })),
  }));
}

/** The choices staff typed, or what's wrong with them in words for staff. Blank choice lines are skipped. */
export function optionsFromDraft(
  draft: OptionGroupDraft[],
): { options: MenuOptionGroup[]; problem?: undefined } | { problem: string } {
  const options: MenuOptionGroup[] = [];
  for (const group of draft) {
    const name = group.name.trim();
    const filled = group.choices.filter((choice) => choice.name.trim() || choice.extra.trim());
    if (!name && filled.length === 0) {
      continue;
    }
    if (!name) {
      return { problem: "Give each set of choices a name, like Cheese or Toppings." };
    }
    if (filled.length === 0) {
      return { problem: `Add at least one choice to ${name}.` };
    }
    if (filled.length > MAX_CHOICES_PER_GROUP) {
      return { problem: `${name} can have up to ${MAX_CHOICES_PER_GROUP} choices.` };
    }
    const choices: MenuChoice[] = [];
    for (const choice of filled) {
      const choiceName = choice.name.trim();
      if (!choiceName) {
        return { problem: `Give every choice in ${name} a name.` };
      }
      if (choiceName.length > 40) {
        return { problem: `"${choiceName}" is too long. Keep choices under 40 letters.` };
      }
      const extra = choice.extra.trim() ? parsePrice(choice.extra) : 0;
      if (extra === null || extra > 5000) {
        return { problem: `The extra charge for ${choiceName} should be a price like 1.50, or blank for none.` };
      }
      choices.push({ name: choiceName, extra });
    }
    options.push({ name, pickOne: group.pickOne, choices });
  }
  if (options.length > MAX_OPTION_GROUPS) {
    return { problem: `An item can have up to ${MAX_OPTION_GROUPS} sets of choices.` };
  }
  const names = options.flatMap((group) => group.choices.map((choice) => choice.name.toLowerCase()));
  if (new Set(names).size !== names.length) {
    return { problem: 'Each choice needs its own name, even across sets (like two "Bacon" choices).' };
  }
  const mostPicked = options.reduce((sum, group) => sum + (group.pickOne ? 1 : group.choices.length), 0);
  if (mostPicked > MAX_CHOICES_PER_LINE) {
    return {
      problem: `That's too many choices to pick at once. Keep it to ${MAX_CHOICES_PER_LINE}, counting one per "pick one" set.`,
    };
  }
  return { options };
}

/** What the choices picked add to the price. */
export function extraFor(options: MenuOptionGroup[] = [], picked: string[]): number {
  return options
    .flatMap((group) => group.choices)
    .filter((choice) => picked.includes(choice.name))
    .reduce((sum, choice) => sum + choice.extra, 0);
}

/** Most caddies are in high school, so these can't be ordered for a caddie (the database rules check this too). */
export const AGE_RESTRICTED: MenuCategory[] = ["alcohol", "cigars"];

export interface MenuItem {
  id: string;
  name: string;
  price: number; // in cents, so prices add up exactly
  available: boolean; // staff hide an item that's run out, without deleting it
  category?: MenuCategory; // items added before categories have none, and show under Food
  picture?: MenuPictureName; // items without one show a plate
  options?: MenuOptionGroup[]; // like the burger's cheese and toppings
  maxExtra?: number; // the most the options can add, in cents, kept with the item for the database rules
}

/** What staff give a new item; the app works out maxExtra from the options. */
export type NewMenuItem = Pick<MenuItem, "name" | "price" | "picture" | "options"> & { category: MenuCategory };

/** An item as it's saved: only the fields it has (the database refuses empty ones), with maxExtra worked out. */
export function menuRecord(item: NewMenuItem): Omit<MenuItem, "id" | "available"> {
  return {
    name: item.name,
    price: item.price,
    category: item.category,
    ...(item.picture && { picture: item.picture }),
    ...(item.options?.length && { options: item.options, maxExtra: maxExtra(item.options) }),
  };
}

export function categoryOf(item: Pick<MenuItem, "category">): MenuCategory {
  return item.category && MENU_CATEGORIES.includes(item.category) ? item.category : "food";
}

export function canOrderForCaddie(item: Pick<MenuItem, "category">): boolean {
  return !AGE_RESTRICTED.includes(categoryOf(item));
}

export interface OrderLine {
  itemId: string;
  name: string; // as it was on the menu when ordered
  price: number; // in cents, as it was when ordered
  quantity: number;
  forCaddie?: boolean; // handed out at the caddie window; orders from before this have none
  choices?: string[]; // what the member picked, like ["Cheddar", "Bacon"]; the price includes what they add
}

export type OrderStatus = "placed" | "ready" | "pickedUp" | "cancelled";

export interface HalfwayOrder {
  id: string;
  memberUid: string;
  memberName: string;
  date: string; // "YYYY-MM-DD"
  lines: OrderLine[];
  turnAfter: string; // the nine the member is finishing ("Red", "White", "Blue"), or "" if not given
  note: string; // like "no onions"; may be empty
  caddieKey?: string; // who gets the caddie window's items: a number, or "rat:" and the Rat's id; "" or none if nobody
  caddieName?: string;
  status: OrderStatus;
  readySeen: boolean; // false once it's ready, until the member has seen that
  createdAt: string; // ISO time
}

export type NewHalfwayOrder = Pick<HalfwayOrder, "memberUid" | "memberName" | "date" | "lines" | "turnAfter" | "note"> &
  Required<Pick<HalfwayOrder, "caddieKey" | "caddieName">>;

export const MAX_NOTE_LENGTH = 100;
export const MAX_ITEM_NAME_LENGTH = 60;
export const MAX_QUANTITY = 10;
/**
 * Lines in one order, counting an item for the caddie as its own line (the database checks each against the menu, and
 * more go over Firestore's limit on how much one check may evaluate).
 */
export const MAX_ORDER_ITEMS = 6;

/** "$1.50" as cents, for the starting menu. */
export const dollars = (amount: number) => Math.round(amount * 100);

/** A set of choices where members pick exactly one, none of which cost extra. */
export const pickOne = (name: string, choices: string[]): MenuOptionGroup => ({
  name,
  pickOne: true,
  choices: choices.map((choice) => ({ name: choice, extra: 0 })),
});

/** A set of choices where members pick any; give [name, dollars] for a choice that costs extra. */
export const pickAny = (name: string, choices: (string | [string, number])[]): MenuOptionGroup => ({
  name,
  pickOne: false,
  choices: choices.map((choice) =>
    typeof choice === "string" ? { name: choice, extra: 0 } : { name: choice[0], extra: dollars(choice[1]) },
  ),
});

const BREAD_CHOICES = pickOne("Bread", ["White", "Wheat", "Rye", "Croissant"]);
const SANDWICH_EXTRAS = pickAny("Add", ["Lettuce", "Tomato", "Mayo", "Mustard", ["Cheese", 0.5], ["Bacon", 1.5]]);
const DOG_TOPPINGS = pickAny("Toppings", [
  "Mustard",
  "Ketchup",
  "Relish",
  "Onions",
  "Sport Peppers",
  "Pickle Spear",
  "Tomato",
  "Celery Salt",
]);

/**
 * The starting menu, which staff load once from the Menu tab and then change in the app. Leo listed the items he
 * expects at a halfway house and asked for many more (2026-12-05); Claude filled in the rest. Prices are Claude's
 * guesses at typical halfway house prices, for staff to correct.
 */
export const HALFWAY_STARTING_MENU: NewMenuItem[] = [
  // Breakfast
  {
    name: "Breakfast Sandwich",
    price: dollars(7),
    category: "breakfast",
    picture: "breakfastSandwich",
    options: [
      pickOne("Meat", ["Bacon", "Sausage", "Ham", "No Meat"]),
      pickOne("Bread", ["English Muffin", "Bagel", "Croissant"]),
    ],
  },
  {
    name: "Breakfast Burrito",
    price: dollars(8),
    category: "breakfast",
    picture: "wrap",
    options: [pickOne("Meat", ["Bacon", "Sausage", "Chorizo", "No Meat"]), pickAny("Add", ["Salsa", "Hot Sauce"])],
  },
  {
    name: "Bagel",
    price: dollars(3.5),
    category: "breakfast",
    picture: "breakfastSandwich",
    options: [pickOne("Spread", ["Cream Cheese", "Butter", "Plain"])],
  },
  { name: "Muffin", price: dollars(3), category: "breakfast", picture: "cookie" },
  { name: "Banana", price: dollars(1.5), category: "breakfast", picture: "banana" },
  {
    name: "Coffee",
    price: dollars(2.5),
    category: "breakfast",
    picture: "coffee",
    options: [pickOne("Size", ["Small", "Large"]), pickAny("Add", ["Cream", "Sugar"])],
  },
  { name: "Orange Juice", price: dollars(3), category: "breakfast", picture: "lemonade" },

  // Food
  { name: "Hot Dog", price: dollars(5), category: "food", picture: "hotDog", options: [DOG_TOPPINGS] },
  { name: "Brat", price: dollars(6.5), category: "food", picture: "hotDog", options: [DOG_TOPPINGS] },
  { name: "Polish Sausage", price: dollars(6.5), category: "food", picture: "hotDog", options: [DOG_TOPPINGS] },
  {
    name: "Burger",
    price: dollars(11),
    category: "food",
    picture: "burger",
    options: [
      pickOne("Cheese", ["No Cheese", "American", "Cheddar", "Swiss", "Pepper Jack"]),
      pickAny("Toppings", [["Bacon", 1.5], "Lettuce", "Tomato", "Onion", "Pickles"]),
    ],
  },
  {
    name: "Grilled Chicken Sandwich",
    price: dollars(11),
    category: "food",
    picture: "burger",
    options: [pickAny("Toppings", [["Bacon", 1.5], ["Cheese", 0.5], "Lettuce", "Tomato", "Mayo"])],
  },
  {
    name: "Italian Beef",
    price: dollars(11),
    category: "food",
    picture: "sandwich",
    options: [
      pickOne("Peppers", ["Sweet", "Hot", "Both", "No Peppers"]),
      pickAny("Make It", ["Dipped", ["Cheese", 1]]),
    ],
  },
  {
    name: "Chicken Salad Sandwich",
    price: dollars(9),
    category: "food",
    picture: "sandwich",
    options: [BREAD_CHOICES, pickAny("Add", ["Lettuce", "Tomato"])],
  },
  {
    name: "Ham Sandwich",
    price: dollars(8.5),
    category: "food",
    picture: "sandwich",
    options: [BREAD_CHOICES, SANDWICH_EXTRAS],
  },
  {
    name: "Turkey Sandwich",
    price: dollars(8.5),
    category: "food",
    picture: "sandwich",
    options: [BREAD_CHOICES, SANDWICH_EXTRAS],
  },
  { name: "BLT", price: dollars(9), category: "food", picture: "sandwich", options: [BREAD_CHOICES] },
  {
    name: "Grilled Cheese",
    price: dollars(6),
    category: "food",
    picture: "sandwich",
    options: [
      pickOne("Cheese", ["American", "Cheddar", "Swiss"]),
      pickAny("Add", [
        ["Tomato", 0.5],
        ["Bacon", 1.5],
      ]),
    ],
  },
  {
    name: "Chicken Caesar Wrap",
    price: dollars(10),
    category: "food",
    picture: "wrap",
    options: [
      pickAny("Add", [
        ["Bacon", 1.5],
        ["Avocado", 1.5],
      ]),
    ],
  },
  {
    name: "Pizza Slice",
    price: dollars(5),
    category: "food",
    picture: "pizza",
    options: [
      pickAny("Toppings", [
        ["Pepperoni", 0.75],
        ["Sausage", 0.75],
        ["Mushrooms", 0.5],
      ]),
    ],
  },
  {
    name: "Chicken Tenders",
    price: dollars(9),
    category: "food",
    picture: "plate",
    options: [pickOne("Sauce", ["Ranch", "BBQ", "Honey Mustard", "Buffalo"])],
  },

  // Snacks
  {
    name: "Bag of Chips",
    price: dollars(2),
    category: "snacks",
    picture: "chips",
    options: [pickOne("Kind", ["Plain", "BBQ", "Sour Cream & Onion", "Salt & Vinegar"])],
  },
  { name: "Bag of Pretzels", price: dollars(2), category: "snacks", picture: "pretzels" },
  { name: "Beef Stick", price: dollars(3), category: "snacks", picture: "beefStick" },
  { name: "Beef Jerky", price: dollars(5), category: "snacks", picture: "beefStick" },
  { name: "Granola Bar", price: dollars(2), category: "snacks", picture: "granolaBar" },
  { name: "Protein Bar", price: dollars(3.5), category: "snacks", picture: "granolaBar" },
  { name: "Frozen Grapes", price: dollars(3.5), category: "snacks", picture: "grapes" },
  { name: "Apple", price: dollars(1.5), category: "snacks", picture: "apple" },
  { name: "Trail Mix", price: dollars(3), category: "snacks", picture: "nuts" },
  { name: "Peanuts", price: dollars(2), category: "snacks", picture: "nuts" },
  { name: "Sunflower Seeds", price: dollars(2), category: "snacks", picture: "nuts" },
  { name: "Cheese and Crackers", price: dollars(3.5), category: "snacks", picture: "plate" },
  { name: "Pickle", price: dollars(1.5), category: "snacks", picture: "plate" },

  // Sweets & ice cream
  { name: "Twix", price: dollars(2), category: "sweets", picture: "candyBar" },
  { name: "Kit Kat", price: dollars(2), category: "sweets", picture: "candyBar" },
  { name: "Snickers", price: dollars(2), category: "sweets", picture: "candyBar" },
  { name: "Reese's Cups", price: dollars(2), category: "sweets", picture: "candyBar" },
  { name: "M&M's", price: dollars(2), category: "sweets", picture: "candyBar" },
  { name: "Chocolate Chip Cookie", price: dollars(2.5), category: "sweets", picture: "cookie" },
  { name: "Ice Cream Sandwich", price: dollars(3), category: "sweets", picture: "iceCream" },
  { name: "Ice Cream Bar", price: dollars(3), category: "sweets", picture: "iceCream" },

  // Non-alcoholic beverages
  {
    name: "Gatorade",
    price: dollars(3.5),
    category: "drinks",
    picture: "sportsDrink",
    options: [pickOne("Flavor", ["Lemon-Lime", "Fruit Punch", "Orange", "Cool Blue", "Glacier Freeze"])],
  },
  { name: "BodyArmor", price: dollars(3.5), category: "drinks", picture: "sportsDrink" },
  { name: "Bottled Water", price: dollars(2), category: "drinks", picture: "water" },
  { name: "Sparkling Water", price: dollars(2.5), category: "drinks", picture: "water" },
  {
    name: "Soda",
    price: dollars(2.5),
    category: "drinks",
    picture: "soda",
    options: [pickOne("Kind", ["Coke", "Diet Coke", "Sprite", "Ginger Ale", "Root Beer"])],
  },
  { name: "Arnold Palmer", price: dollars(3), category: "drinks", picture: "lemonade" },
  { name: "Lemonade", price: dollars(3), category: "drinks", picture: "lemonade" },
  { name: "Iced Tea", price: dollars(3), category: "drinks", picture: "lemonade" },
  { name: "Energy Drink", price: dollars(4), category: "drinks", picture: "soda" },

  // Alcoholic beverages
  { name: "Coors Light", price: dollars(6), category: "alcohol", picture: "beer" },
  { name: "Miller Lite", price: dollars(6), category: "alcohol", picture: "beer" },
  { name: "Bud Light", price: dollars(6), category: "alcohol", picture: "beer" },
  { name: "Michelob Ultra", price: dollars(6), category: "alcohol", picture: "beer" },
  { name: "Modelo", price: dollars(7), category: "alcohol", picture: "beer" },
  { name: "Stella Artois", price: dollars(7), category: "alcohol", picture: "beer" },
  { name: "Local IPA", price: dollars(8), category: "alcohol", picture: "beer" },
  {
    name: "Hard Seltzer",
    price: dollars(7),
    category: "alcohol",
    picture: "beer",
    options: [pickOne("Flavor", ["Black Cherry", "Mango", "Lime", "Grapefruit"])],
  },
  { name: "Vodka Lemonade", price: dollars(9), category: "alcohol", picture: "cocktail" },
  { name: "Vodka Soda", price: dollars(9), category: "alcohol", picture: "cocktail" },
  { name: "Transfusion", price: dollars(10), category: "alcohol", picture: "cocktail" },
  { name: "Southside", price: dollars(11), category: "alcohol", picture: "cocktail" },
  { name: "John Daly", price: dollars(9), category: "alcohol", picture: "cocktail" },
  { name: "Bloody Mary", price: dollars(10), category: "alcohol", picture: "cocktail" },

  // Cigars
  {
    name: "Cigar",
    price: dollars(12),
    category: "cigars",
    picture: "cigar",
    options: [pickOne("Strength", ["Mild", "Medium", "Full"])],
  },
  { name: "Cigarillo", price: dollars(5), category: "cigars", picture: "cigar" },

  // Golf essentials
  { name: "Sleeve of Golf Balls", price: dollars(15), category: "essentials", picture: "golfBalls" },
  { name: "Tees", price: dollars(3), category: "essentials", picture: "tees" },
  { name: "Ball Marker", price: dollars(5), category: "essentials", picture: "golfBalls" },
  { name: "Divot Tool", price: dollars(8), category: "essentials", picture: "tees" },
  {
    name: "Golf Glove",
    price: dollars(22),
    category: "essentials",
    picture: "glove",
    options: [
      pickOne("Size", ["Small", "Medium", "Medium-Large", "Large", "X-Large"]),
      pickOne("Hand", ["Left", "Right"]),
    ],
  },
  { name: "Sunscreen", price: dollars(8), category: "essentials", picture: "sunscreen" },
  { name: "Bug Spray", price: dollars(8), category: "essentials", picture: "sunscreen" },
  { name: "Lip Balm", price: dollars(4), category: "essentials", picture: "sunscreen" },
  { name: "Pain Reliever", price: dollars(3), category: "essentials", picture: "plate" },
  { name: "Rain Poncho", price: dollars(5), category: "essentials", picture: "plate" },
];

export const STATUS_LABELS: Record<OrderStatus, string> = {
  placed: "Order placed",
  ready: "Ready to pick up",
  pickedUp: "Picked up",
  cancelled: "Cancelled",
};

/** "$4.50" */
export function formatPrice(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

/** Reads a typed price like "4.50", "$4.5", or "4" as cents, or null if it isn't a price. */
export function parsePrice(typed: string): number | null {
  const match = /^\$?\s*(\d{1,4})(?:\.(\d{1,2}))?$/.exec(typed.trim());
  if (!match) {
    return null;
  }
  return Number(match[1]) * 100 + Number((match[2] ?? "0").padEnd(2, "0"));
}

export function orderTotal(lines: OrderLine[]): number {
  return lines.reduce((sum, line) => sum + line.price * line.quantity, 0);
}

/** "2 × Hot dog, 1 × Lemonade" */
export function describeLines(lines: OrderLine[]): string {
  return lines
    .map((line) => `${line.quantity} × ${line.name}${line.choices?.length ? ` (${line.choices.join(", ")})` : ""}`)
    .join(", ");
}

/** The lines handed out at the member window, and at the caddie window. */
export function linesByWindow(lines: OrderLine[]): {
  member: OrderLine[];
  caddie: OrderLine[];
} {
  return {
    member: lines.filter((line) => !line.forCaddie),
    caddie: lines.filter((line) => line.forCaddie),
  };
}

/** "1 × Hot dog; for Ella Hilton: 1 × Hot dog, 1 × Gatorade" */
export function describeOrder(order: Pick<HalfwayOrder, "lines" | "caddieName">): string {
  const { member, caddie } = linesByWindow(order.lines);
  return [
    ...(member.length > 0 ? [describeLines(member)] : []),
    ...(caddie.length > 0 ? [`for ${order.caddieName || "your caddie"}: ${describeLines(caddie)}`] : []),
  ].join("; ");
}

/** An order the member hasn't seen is ready. Counts on their bell. */
export function isReadyAndUnseen(order: HalfwayOrder): boolean {
  return order.status === "ready" && !order.readySeen;
}

/** A caddie hears while an order with something for them is ready, until staff mark it picked up. */
export function isReadyForCaddie(order: HalfwayOrder, caddieKey: string): boolean {
  return order.status === "ready" && order.caddieKey === caddieKey && order.lines.some((line) => line.forCaddie);
}

/** "Cheese: No cheese, American · Toppings: Bacon (+$1.50), Lettuce" */
export function describeOptions(item: { options?: MenuOptionGroup[] }): string {
  return (item.options ?? [])
    .map(
      (group) =>
        `${group.name}: ${group.choices
          .map((choice) => (choice.extra > 0 ? `${choice.name} (+${formatPrice(choice.extra)})` : choice.name))
          .join(", ")}`,
    )
    .join(" · ");
}

/** "6 items", or "2 in your order" once something from the section is in the order. */
export function sectionSummary(itemCount: number, inOrder: number): string {
  return inOrder > 0 ? `${inOrder} in your order` : itemCount === 1 ? "1 item" : `${itemCount} items`;
}
