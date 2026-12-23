// The club's storefronts: places with sections of items, run by staff. The pro shop sells merchandise; the clubhouse
// shows its dinner menu; the pool house's members order ahead from its menu (Leo, 2026-12-06: the pool house is "a
// separate restaurant" whose section should "look similar to the clubhouse"). They share one set of screens, each
// set up its own way here.
import type { Duty } from "./accounts";
import { dollars, pickAny, pickOne, type MenuOptionGroup } from "./halfway";
import type { NewShopCategory, StartingItem } from "./proShop";
import { RESTAURANT_PICTURES, SHOP_PICTURES, type PictureName } from "./pictures";

export type StorefrontId = "proshop" | "clubhouse" | "poolhouse";

export interface Storefront {
  id: StorefrontId;
  name: string; // "Pro Shop", on headings and tabs
  place: string; // "the pro shop", in sentences
  duty: Duty; // the staff duty that runs it
  ordering: boolean; // false: members read it, but don't order from it
  lockerDelivery: boolean; // members can have orders delivered to their locker
  isMenu: boolean; // a restaurant: its items are a menu, in sections
  pictures: readonly PictureName[];
  startingCategories: NewShopCategory[];
  startingItems: StartingItem[]; // loaded with the starting categories the first time; staff change them from there
  itemExample: string; // a placeholder for a new item's name
  priceExample: string;
  choicesHint: string; // how staff add choices, with an example that fits
}

function categories(entries: [string, PictureName][]): NewShopCategory[] {
  return entries.map(([name, picture], position) => ({ name, picture, position }));
}

/** A starting menu item: its section, name, price in dollars, picture, and any choices. */
function dish(
  section: string,
  name: string,
  price: number,
  picture: PictureName,
  ...options: MenuOptionGroup[]
): StartingItem {
  return { section, name, price: dollars(price), picture, ...(options.length > 0 && { options }) };
}

const TEMPERATURE = pickOne("Temperature", ["Rare", "Medium Rare", "Medium", "Medium Well", "Well Done"]);
const DRESSING = pickOne("Dressing", ["Ranch", "Balsamic", "Blue Cheese", "Caesar", "Italian"]);
const KIDS_SIDE = pickOne("Side", ["Fries", "Fruit", "Chips"]);
// What a clubhouse burger or sandwich comes with: a side, with the better ones costing a little more.
const SANDWICH_SIDE: MenuOptionGroup = {
  ...pickAny("Side", ["Fries", ["Truffle Fries", 3], ["Sweet Potato Fries", 2], "Side Salad", "Fruit"]),
  pickOne: true, // one side, though some cost extra
};
const BURGER_CHEESE = pickOne("Cheese", ["No Cheese", "American", "Cheddar", "Swiss", "Gruyère", "Blue Cheese"]);
const BURGER_TOPPINGS = pickAny("Toppings", [
  ["Bacon", 3],
  ["Avocado", 2],
  ["Fried Egg", 2],
  "Caramelized Onions",
  "Lettuce",
  "Tomato",
]);

export const PRO_SHOP: Storefront = {
  id: "proshop",
  name: "Pro Shop",
  place: "the pro shop",
  duty: "proshop",
  ordering: true,
  lockerDelivery: true,
  isMenu: false,
  pictures: SHOP_PICTURES,
  // Claude's suggested categories (Leo agreed, 2026-12-06), which staff can rename, reorder, add to, or remove.
  startingCategories: categories([
    ["Men's Apparel", "shirt"],
    ["Women's Apparel", "shirt"],
    ["Juniors", "shirt"],
    ["Headwear", "hat"],
    ["Shoes", "shoe"],
    ["Golf Balls", "golfBalls"],
    ["Gloves", "glove"],
    ["Bags & Headcovers", "golfBag"],
    ["Accessories", "umbrella"],
    ["Clubs & Fittings", "golfClub"],
    ["Gifts & Drinkware", "mug"],
    ["Gift Cards", "giftCard"],
  ]),
  startingItems: [], // the pro shop's merchandise comes from the club (Leo will send it)
  itemExample: "Logo polo",
  priceExample: "85.00",
  choicesHint: "Sizes and colors are choices: add a set named Size, set to Pick one.",
};

export const CLUBHOUSE_MENU: Storefront = {
  id: "clubhouse",
  name: "Clubhouse",
  place: "the clubhouse",
  duty: "dining",
  ordering: false,
  lockerDelivery: false,
  isMenu: true,
  pictures: RESTAURANT_PICTURES,
  // Claude's sections for a dinner menu, which clubhouse staff can rename, reorder, add to, or remove.
  startingCategories: categories([
    ["Starters", "plate"],
    ["Soups & Salads", "salad"],
    ["Entrées", "steak"],
    ["Pasta", "plate"],
    ["Burgers & Sandwiches", "burger"],
    ["Sides", "fries"],
    ["Kids", "burger"],
    ["Desserts", "dessert"],
    ["Drinks", "wine"],
  ]),
  // A sample dinner menu (Leo, 2026-12-06: "yes that sounds good"), Claude's choice of dishes and prices for staff to
  // change, kept different from the pool house's: a sit-down dinner, not a poolside grill.
  startingItems: [
    dish("Starters", "Jumbo Shrimp Cocktail", 19, "fish"),
    dish("Starters", "Crab Cakes", 18, "plate"),
    dish("Starters", "Burrata", 16, "salad"),
    dish("Starters", "Fried Calamari", 15, "plate"),
    dish("Starters", "Charcuterie Board", 22, "plate"),
    dish("Starters", "Chicken Wings", 16, "plate", pickOne("Sauce", ["Buffalo", "BBQ", "Garlic Parmesan", "Dry Rub"])),
    dish("Starters", "Margherita Flatbread", 15, "pizza"),
    dish("Starters", "Spinach Artichoke Dip", 14, "plate"),
    dish("Starters", "Oysters on the Half Shell", 24, "fish", pickOne("Count", ["Half Dozen", "Dozen"])),
    dish("Starters", "Ahi Tuna Tartare", 19, "fish"),
    dish("Starters", "Deviled Eggs", 10, "plate"),
    dish("Starters", "Beef Sliders", 15, "burger"),
    dish("Soups & Salads", "French Onion Soup", 11, "soup"),
    dish("Soups & Salads", "Soup of the Day", 9, "soup"),
    dish("Soups & Salads", "Wedge Salad", 14, "salad"),
    dish("Soups & Salads", "Lobster Bisque", 14, "soup"),
    dish("Soups & Salads", "Chicken Noodle Soup", 9, "soup"),
    dish("Soups & Salads", "Chopped Salad", 15, "salad", DRESSING),
    dish("Soups & Salads", "Beet & Goat Cheese Salad", 14, "salad"),
    dish("Soups & Salads", "Spinach & Strawberry Salad", 13, "salad"),
    dish("Soups & Salads", "House Salad", 11, "salad", DRESSING),
    dish(
      "Soups & Salads",
      "Caesar Salad",
      13,
      "salad",
      pickAny("Add", [
        ["Chicken", 7],
        ["Shrimp", 10],
        ["Salmon", 12],
      ]),
    ),
    dish("Entrées", "Filet Mignon", 52, "steak", TEMPERATURE),
    dish("Entrées", "New York Strip", 48, "steak", TEMPERATURE),
    dish("Entrées", "Pan-Seared Salmon", 36, "fish"),
    dish("Entrées", "Chilean Sea Bass", 44, "fish"),
    dish("Entrées", "Roasted Half Chicken", 32, "plate"),
    dish("Entrées", "Bone-In Ribeye", 58, "steak", TEMPERATURE),
    dish("Entrées", "Rack of Lamb", 46, "steak", TEMPERATURE),
    dish("Entrées", "Braised Short Rib", 40, "steak"),
    dish("Entrées", "Seared Scallops", 42, "fish"),
    dish("Entrées", "Shrimp & Grits", 32, "fish"),
    dish("Entrées", "Halibut", 44, "fish"),
    dish("Entrées", "Chicken Parmesan", 30, "plate"),
    dish("Entrées", "Pork Chop", 38, "steak", TEMPERATURE),
    dish("Pasta", "Lobster Ravioli", 34, "plate"),
    dish("Pasta", "Rigatoni Bolognese", 26, "plate"),
    dish("Pasta", "Linguine with Clams", 30, "fish"),
    dish("Pasta", "Penne alla Vodka", 24, "plate"),
    dish(
      "Pasta",
      "Fettuccine Alfredo",
      22,
      "plate",
      pickAny("Add", [
        ["Grilled Chicken", 7],
        ["Shrimp", 10],
      ]),
    ),
    dish("Pasta", "Wild Mushroom Risotto", 27, "plate"),
    dish(
      "Burgers & Sandwiches",
      "Club Burger",
      22,
      "burger",
      TEMPERATURE,
      BURGER_CHEESE,
      BURGER_TOPPINGS,
      SANDWICH_SIDE,
    ),
    dish("Burgers & Sandwiches", "Double Smash Burger", 19, "burger", BURGER_CHEESE, BURGER_TOPPINGS, SANDWICH_SIDE),
    dish(
      "Burgers & Sandwiches",
      "Wagyu Burger",
      28,
      "burger",
      TEMPERATURE,
      BURGER_CHEESE,
      BURGER_TOPPINGS,
      SANDWICH_SIDE,
    ),
    dish("Burgers & Sandwiches", "Turkey Burger", 18, "burger", BURGER_CHEESE, BURGER_TOPPINGS, SANDWICH_SIDE),
    dish("Burgers & Sandwiches", "Veggie Burger", 17, "burger", BURGER_CHEESE, BURGER_TOPPINGS, SANDWICH_SIDE),
    dish("Burgers & Sandwiches", "Classic Club Sandwich", 17, "sandwich", SANDWICH_SIDE),
    dish("Burgers & Sandwiches", "French Dip", 21, "sandwich", SANDWICH_SIDE),
    dish("Burgers & Sandwiches", "Reuben", 18, "sandwich", SANDWICH_SIDE),
    dish("Burgers & Sandwiches", "Crispy Chicken Sandwich", 17, "burger", SANDWICH_SIDE),
    dish("Burgers & Sandwiches", "Maine Lobster Roll", 32, "sandwich", SANDWICH_SIDE),
    dish("Burgers & Sandwiches", "Blackened Grouper Sandwich", 24, "fish", SANDWICH_SIDE),
    dish("Burgers & Sandwiches", "Patty Melt", 18, "sandwich", SANDWICH_SIDE),
    dish("Burgers & Sandwiches", "Prime Rib Sandwich", 24, "sandwich", SANDWICH_SIDE),
    dish("Burgers & Sandwiches", "Chicken Salad Croissant", 16, "sandwich", SANDWICH_SIDE),
    dish("Burgers & Sandwiches", "Cuban", 17, "sandwich", SANDWICH_SIDE),
    dish("Sides", "Truffle Fries", 10, "fries"),
    dish("Sides", "Creamed Spinach", 10, "plate"),
    dish("Sides", "Garlic Mashed Potatoes", 9, "plate"),
    dish("Sides", "Grilled Asparagus", 11, "plate"),
    dish("Sides", "Lobster Mac & Cheese", 16, "plate"),
    dish("Sides", "Roasted Brussels Sprouts", 10, "salad"),
    dish(
      "Sides",
      "Loaded Baked Potato",
      9,
      "plate",
      pickAny("Toppings", ["Butter", "Sour Cream", "Cheddar", "Bacon", "Chives"]),
    ),
    dish("Sides", "Sautéed Mushrooms", 9, "plate"),
    dish("Sides", "Beer-Battered Onion Rings", 9, "fries"),
    dish("Sides", "Creamed Corn", 8, "plate"),
    dish("Kids", "Kids' Burger", 12, "burger", KIDS_SIDE),
    dish("Kids", "Kids' Chicken Fingers", 11, "plate", KIDS_SIDE),
    dish("Kids", "Kids' Buttered Noodles", 9, "plate"),
    dish("Kids", "Kids' Mac & Cheese", 9, "plate"),
    dish("Kids", "Kids' Grilled Salmon", 14, "fish", KIDS_SIDE),
    dish("Desserts", "Crème Brûlée", 12, "dessert"),
    dish("Desserts", "Chocolate Lava Cake", 13, "dessert"),
    dish("Desserts", "Key Lime Pie", 11, "dessert"),
    dish("Desserts", "Seasonal Sorbet", 9, "iceCream"),
    dish("Desserts", "New York Cheesecake", 12, "dessert"),
    dish("Desserts", "Warm Apple Crisp", 11, "dessert"),
    dish("Desserts", "Bread Pudding", 11, "dessert"),
    dish("Desserts", "Hot Fudge Sundae", 10, "iceCream"),
    dish("Desserts", "Chocolate Chip Cookie Skillet", 12, "cookie"),
    dish("Drinks", "Glass of Cabernet", 16, "wine"),
    dish("Drinks", "Glass of Chardonnay", 15, "wine"),
    dish("Drinks", "Old Fashioned", 16, "cocktail"),
    dish("Drinks", "Martini", 16, "cocktail", pickOne("Spirit", ["Vodka", "Gin"])),
    dish("Drinks", "Craft Beer", 9, "beer"),
    dish("Drinks", "Iced Tea", 4, "lemonade"),
    dish("Drinks", "Coffee", 4, "coffee"),
    dish("Drinks", "Glass of Pinot Noir", 15, "wine"),
    dish("Drinks", "Glass of Sauvignon Blanc", 14, "wine"),
    dish("Drinks", "Glass of Prosecco", 13, "wine"),
    dish("Drinks", "Manhattan", 16, "cocktail"),
    dish("Drinks", "Southside", 15, "cocktail"),
    dish("Drinks", "Classic Margarita", 14, "cocktail"),
    dish("Drinks", "Espresso", 4, "coffee"),
    dish("Drinks", "Cappuccino", 5, "coffee"),
    dish("Drinks", "Soft Drink", 4, "soda", pickOne("Kind", ["Coke", "Diet Coke", "Sprite", "Ginger Ale"])),
  ],
  itemExample: "Filet mignon",
  priceExample: "42.00",
  choicesHint: "Choices show members what they can pick, like a set named Temperature: Rare, Medium, Well done.",
};

export const POOL_HOUSE: Storefront = {
  id: "poolhouse",
  name: "Pool House",
  place: "the pool house",
  duty: "pool",
  ordering: true,
  lockerDelivery: false,
  isMenu: true,
  pictures: RESTAURANT_PICTURES,
  // Claude's sections for a poolside grill, which pool house staff can rename, reorder, add to, or remove.
  startingCategories: categories([
    ["Grill", "burger"],
    ["Sandwiches & Wraps", "wrap"],
    ["Salads", "salad"],
    ["Snacks", "chips"],
    ["Kids", "hotDog"],
    ["Frozen Treats", "iceCream"],
    ["Drinks", "lemonade"],
    ["Beer & Cocktails", "cocktail"],
  ]),
  // A sample poolside menu (Leo, 2026-12-06), Claude's choice of food and prices for staff to change: casual, quick,
  // and family-friendly, unlike the clubhouse's dinner menu.
  startingItems: [
    dish(
      "Grill",
      "Cheeseburger",
      15,
      "burger",
      pickOne("Cheese", ["American", "Cheddar", "Swiss", "Pepper Jack"]),
      pickAny("Toppings", [["Bacon", 2], "Lettuce", "Tomato", "Onion", "Pickles"]),
    ),
    dish("Grill", "Hot Dog", 7, "hotDog", pickAny("Toppings", ["Mustard", "Ketchup", "Relish", "Onions"])),
    dish("Grill", "Grilled Chicken Sandwich", 14, "burger"),
    dish("Grill", "Chicken Tenders", 13, "plate", pickOne("Sauce", ["Ranch", "BBQ", "Honey Mustard", "Buffalo"])),
    dish("Grill", "Fish Tacos", 15, "fish"),
    dish("Sandwiches & Wraps", "Turkey Club", 14, "sandwich"),
    dish("Sandwiches & Wraps", "Chicken Caesar Wrap", 13, "wrap"),
    dish("Sandwiches & Wraps", "Buffalo Chicken Wrap", 13, "wrap"),
    dish("Sandwiches & Wraps", "Grilled Cheese", 9, "sandwich"),
    dish("Salads", "Cobb Salad", 15, "salad"),
    dish(
      "Salads",
      "Caesar Salad",
      12,
      "salad",
      pickAny("Add", [
        ["Chicken", 6],
        ["Shrimp", 8],
      ]),
    ),
    dish("Salads", "Fruit Cup", 6, "grapes"),
    dish("Snacks", "Basket of Fries", 7, "fries"),
    dish("Snacks", "Onion Rings", 8, "fries"),
    dish("Snacks", "Chips & Salsa", 7, "chips"),
    dish("Snacks", "Pretzel Bites", 8, "pretzels"),
    dish("Snacks", "Nachos", 11, "chips"),
    dish("Kids", "Kids' Chicken Tenders", 9, "plate", KIDS_SIDE),
    dish("Kids", "Kids' Hot Dog", 7, "hotDog", KIDS_SIDE),
    dish("Kids", "Kids' Grilled Cheese", 7, "sandwich", KIDS_SIDE),
    dish("Kids", "Kids' Cheese Pizza", 8, "pizza", KIDS_SIDE),
    dish("Frozen Treats", "Ice Cream Sandwich", 4, "iceCream"),
    dish("Frozen Treats", "Popsicle", 3, "iceCream"),
    dish("Frozen Treats", "Ice Cream Cup", 5, "iceCream", pickOne("Flavor", ["Vanilla", "Chocolate", "Strawberry"])),
    dish("Frozen Treats", "Milkshake", 8, "iceCream", pickOne("Flavor", ["Vanilla", "Chocolate", "Strawberry"])),
    dish("Drinks", "Lemonade", 4, "lemonade"),
    dish("Drinks", "Arnold Palmer", 4, "lemonade"),
    dish("Drinks", "Fruit Smoothie", 8, "lemonade", pickOne("Flavor", ["Strawberry Banana", "Mango", "Berry"])),
    dish("Drinks", "Gatorade", 4, "sportsDrink"),
    dish("Drinks", "Soda", 3, "soda", pickOne("Kind", ["Coke", "Diet Coke", "Sprite", "Root Beer"])),
    dish("Drinks", "Bottled Water", 3, "water"),
    dish("Beer & Cocktails", "Domestic Beer", 6, "beer", pickOne("Kind", ["Coors Light", "Miller Lite", "Bud Light"])),
    dish("Beer & Cocktails", "Hard Seltzer", 7, "beer"),
    dish("Beer & Cocktails", "Frozen Margarita", 12, "cocktail"),
    dish("Beer & Cocktails", "Frozen Piña Colada", 12, "cocktail"),
    dish("Beer & Cocktails", "Rosé", 12, "wine"),
  ],
  itemExample: "Chicken tenders",
  priceExample: "12.00",
  choicesHint: "Add choices like a set named Side: Fries, Fruit, Chips.",
};

/** What staff and members call things: a shop's items and categories, or a restaurant's menu and sections. */
export function wordsFor(storefront: Pick<Storefront, "isMenu">) {
  return storefront.isMenu
    ? {
        items: "Menu",
        category: "Section",
        categories: "Sections",
        categoryExample: "Like: Specials",
        empty: "The menu isn't up yet.",
      }
    : {
        items: "Items",
        category: "Category",
        categories: "Categories",
        categoryExample: "Like: Outerwear",
        empty: "Nothing for sale yet.",
      };
}
