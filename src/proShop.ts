// A storefront's sections, items, and orders (see storefronts.ts): the pro shop, where members buy the club's
// merchandise, picked up or delivered to their locker; and the clubhouse and pool house menus. Staff keep the
// sections and items up to date and mark each order ready or delivered (Leo, 2026-12-06). Sections belong to each
// club, so staff can rename, reorder, add, and remove them.
import { formatPrice, maxExtra, type MenuOptionGroup, type OrderLine } from "./halfway";
import { isPictureName, type PictureName } from "./pictures";
import type { Storefront } from "./storefronts";

export interface ShopCategory {
  id: string;
  name: string;
  position: number; // categories show in this order, lowest first
  picture: PictureName; // what its items show until staff pick their own
}

export type NewShopCategory = Omit<ShopCategory, "id">;

export const MAX_CATEGORY_NAME_LENGTH = 40;
export const MAX_SHOP_ITEM_NAME_LENGTH = 60;
/** Lines in one order (the database checks each against the shop's items). */
export const MAX_SHOP_ORDER_LINES = 6;
export const MAX_SHOP_QUANTITY = 10;

export interface ShopItem {
  id: string;
  name: string;
  price: number; // in cents
  categoryId: string;
  picture?: PictureName; // none: the category's picture
  options?: MenuOptionGroup[]; // like Size and Color
  maxExtra?: number; // the most the options add, in cents, kept for the database rules
  soldOut?: string[]; // choices out of stock right now, like ["XL"]
  available: boolean; // false hides the whole item from members
}

export type NewShopItem = Pick<ShopItem, "name" | "price" | "categoryId" | "picture" | "options">;

/** An item on a storefront's starting menu, which names its section (the section's id isn't known until it's made). */
export type StartingItem = Omit<NewShopItem, "categoryId"> & { section: string };

/** The starting items as they're saved, each under the id its section got. */
export function startingItemRecords(items: StartingItem[], sectionIds: Map<string, string>) {
  return items.map(({ section, ...item }) => ({
    ...shopItemRecord({ ...item, categoryId: sectionIds.get(section) ?? "" }),
    available: true,
  }));
}

/** An item as it's saved: only the fields it has (the database refuses empty ones), with maxExtra worked out. */
export function shopItemRecord(item: NewShopItem): Omit<ShopItem, "id" | "available"> {
  return {
    name: item.name,
    price: item.price,
    categoryId: item.categoryId,
    ...(item.picture && { picture: item.picture }),
    ...(item.options?.length && { options: item.options, maxExtra: maxExtra(item.options) }),
  };
}

/** The item's own picture, or its category's, or a plate. */
export function shopPictureOf(item: Pick<ShopItem, "picture">, category?: Pick<ShopCategory, "picture">): PictureName {
  return isPictureName(item.picture) ? item.picture : isPictureName(category?.picture) ? category.picture : "plate";
}

export type Delivery = "pickup" | "locker";

/** "Pick up at the pool house", or "Deliver to my locker". */
export function deliveryLabel(storefront: Pick<Storefront, "place">, delivery: Delivery): string {
  return delivery === "locker" ? "Deliver to my locker" : `Pick up at ${storefront.place}`;
}

export function isValidLocker(locker: string): boolean {
  return /^[A-Za-z0-9-]{1,10}$/.test(locker);
}

// Picked up at the shop: placed, then ready, then picked up. Delivered: placed, then delivered.
export type ShopOrderStatus = "placed" | "ready" | "pickedUp" | "delivered" | "cancelled";

export interface ShopOrder {
  id: string;
  memberUid: string;
  memberName: string;
  date: string; // "YYYY-MM-DD"
  lines: OrderLine[];
  delivery: Delivery;
  locker: string; // "" when picked up
  note: string;
  status: ShopOrderStatus;
  readySeen: boolean; // false once it's ready or delivered, until the member has seen that
  createdAt: string; // ISO time
}

export type NewShopOrder = Pick<
  ShopOrder,
  "memberUid" | "memberName" | "date" | "lines" | "delivery" | "locker" | "note"
>;

/** What the member sees for each step, which depends on how they get it. */
export function shopStatusLabel(
  order: Pick<ShopOrder, "status" | "delivery" | "locker">,
  storefront: Pick<Storefront, "place">,
): string {
  switch (order.status) {
    case "placed":
      return "Order placed";
    case "ready":
      return `Ready at ${storefront.place}`;
    case "pickedUp":
      return "Picked up";
    case "delivered":
      return `Delivered to locker ${order.locker}`;
    case "cancelled":
      return "Cancelled";
  }
}

/** A member hears when their order is ready to pick up, or in their locker, until they've seen it. */
export function isShopOrderNews(order: ShopOrder): boolean {
  return (order.status === "ready" || order.status === "delivered") && !order.readySeen;
}

/** "Your pro shop order is ready at the pro shop: 1 × Polo (M)." or "...is in locker 112: ..." */
export function describeShopNews(order: ShopOrder, lines: string, storefront: Pick<Storefront, "place">): string {
  const whose = storefront.place.replace(/^the /, "");
  return order.status === "delivered"
    ? `Your ${whose} order is in locker ${order.locker}: ${lines}.`
    : `Your ${whose} order is ready at ${storefront.place}: ${lines}.`;
}

/** "$45.00", or "from $45.00" when choices can add to it. */
export function shopPriceLabel(item: Pick<ShopItem, "price" | "options">): string {
  return maxExtra(item.options) > 0 ? `from ${formatPrice(item.price)}` : formatPrice(item.price);
}
