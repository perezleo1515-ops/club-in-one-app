// Every drawn picture an item can show (see MenuPicture.tsx): the halfway house's food and drinks, the pro shop's
// merchandise, and a few more dishes for the clubhouse and pool house menus. Each is a plain drawing, never a brand.
import { MENU_PICTURES, PICTURE_LABELS, type MenuPictureName } from "./halfway";

/** The drawn pictures pro shop items can use (see MenuPicture.tsx), each a plain object, never a brand. */
export const SHOP_PICTURES = [
  "shirt",
  "pants",
  "hat",
  "shoe",
  "golfBalls",
  "glove",
  "golfBag",
  "headcover",
  "umbrella",
  "towel",
  "tees",
  "golfClub",
  "mug",
  "giftCard",
  "sunscreen",
] as const;
export type ShopPictureName = (typeof SHOP_PICTURES)[number];

export const SHOP_PICTURE_LABELS: Record<ShopPictureName, string> = {
  shirt: "Shirt",
  pants: "Pants",
  hat: "Hat",
  shoe: "Shoe",
  golfBalls: "Golf balls",
  glove: "Glove",
  golfBag: "Golf bag",
  headcover: "Headcover",
  umbrella: "Umbrella",
  towel: "Towel",
  tees: "Tees",
  golfClub: "Golf club",
  mug: "Mug",
  giftCard: "Gift card",
  sunscreen: "Sunscreen",
};

/** Dishes for the clubhouse and pool house menus, beyond the halfway house's food (Leo, 2026-12-06). */
export const DISH_PICTURES = ["salad", "soup", "steak", "fish", "fries", "wine", "dessert"] as const;
export type DishPictureName = (typeof DISH_PICTURES)[number];

export const DISH_PICTURE_LABELS: Record<DishPictureName, string> = {
  salad: "Salad",
  soup: "Soup",
  steak: "Steak",
  fish: "Fish",
  fries: "Fries",
  wine: "Wine",
  dessert: "Dessert",
};

export type PictureName = MenuPictureName | ShopPictureName | DishPictureName;

/** Every picture's name in words, for the lists staff pick from. */
export const ALL_PICTURE_LABELS: Record<PictureName, string> = {
  ...PICTURE_LABELS,
  ...SHOP_PICTURE_LABELS,
  ...DISH_PICTURE_LABELS,
};

/** The pictures a restaurant's menu offers: food and drinks, and the dishes. */
export const RESTAURANT_PICTURES: readonly PictureName[] = [
  ...MENU_PICTURES.filter((name) => !["golfBalls", "tees", "sunscreen", "glove", "cigar"].includes(name)),
  ...DISH_PICTURES,
];

export function isPictureName(name: string | undefined): name is PictureName {
  return name !== undefined && name in ALL_PICTURE_LABELS;
}
