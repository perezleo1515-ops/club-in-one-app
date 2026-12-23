import { hasDuty, type Account, type Duty } from "./accounts";
import {
  shopItemRecord,
  startingItemRecords,
  type NewShopCategory,
  type NewShopItem,
  type NewShopOrder,
  type ShopCategory,
  type ShopItem,
  type ShopOrder,
  type ShopOrderStatus,
  type StartingItem,
} from "./proShop";

/** Changes staff make to an item. An empty `options` list removes its choices. */
export type ShopItemChanges = Partial<
  Pick<ShopItem, "name" | "price" | "categoryId" | "picture" | "options" | "soldOut" | "available">
>;

/**
 * Where the pro shop's categories, items, and orders are kept. The real app uses the shared Firestore database (see
 * firestoreStorefrontStore.ts); tests keep them in memory.
 */
export interface StorefrontStore {
  subscribeCategories(onChange: (categories: ShopCategory[]) => void, onError: (message: string) => void): () => void;
  subscribeItems(onChange: (items: ShopItem[]) => void, onError: (message: string) => void): () => void;
  /**
   * Staff only: sets up the starting categories (and any starting items in them) the first time the storefront is ever
   * opened, and records that it did, in one save, so it never happens twice. Resolves to whether this call did.
   */
  setUpOnce(categories: NewShopCategory[], items: StartingItem[]): Promise<boolean>;
  /** Staff only. */
  addCategory(category: NewShopCategory): Promise<void>;
  /** Staff only: rename, or change the picture. */
  updateCategory(id: string, changes: Partial<Pick<ShopCategory, "name" | "picture">>): Promise<void>;
  /** Staff only: swaps two categories' places in the list. */
  swapCategories(first: ShopCategory, second: ShopCategory): Promise<void>;
  /** Staff only (the app only offers it for a category with no items). */
  removeCategory(id: string): Promise<void>;
  /** Staff only. */
  addItem(item: NewShopItem): Promise<void>;
  /** Staff only. */
  updateItem(id: string, changes: ShopItemChanges): Promise<void>;
  /** Staff only. */
  removeItem(id: string): Promise<void>;
  /** A member's own orders, or the last week's orders for pro shop staff, kept up to date. */
  subscribeOrders(
    account: Account,
    since: string,
    onChange: (orders: ShopOrder[]) => void,
    onError: (message: string) => void,
  ): () => void;
  /** A member orders. Throws an Error with a message they can read if it can't be sent. */
  placeOrder(order: NewShopOrder): Promise<void>;
  /** Staff move an order along; a member cancels their own before it's ready. */
  setStatus(order: ShopOrder, status: ShopOrderStatus): Promise<void>;
  /** The member has seen that their order is ready or delivered. */
  markSeen(order: ShopOrder): Promise<void>;
}

/** An item after staff changes: an empty options list removes the choices and what they add. */
export function withChanges(item: ShopItem, { options, ...changes }: ShopItemChanges): ShopItem {
  const updated: ShopItem = { ...item, ...changes };
  if (options) {
    delete updated.options;
    delete updated.maxExtra;
    if (options.length === 0) {
      delete updated.soldOut;
    }
    Object.assign(updated, shopItemRecord({ ...updated, options }));
  }
  return updated;
}

/**
 * Keeps one storefront in memory, shared by every screen in this tab. Categories given here count as already set up;
 * pass `setUp` to say whether an empty one was set up already, and `duty` for the staff who run it.
 */
export function createLocalStorefrontStore(
  initialCategories: ShopCategory[] = [],
  initialItems: ShopItem[] = [],
  { setUp = initialCategories.length > 0, duty = "proshop" }: { setUp?: boolean; duty?: Duty } = {},
): StorefrontStore {
  let categories = [...initialCategories];
  let items = [...initialItems];
  let orders: ShopOrder[] = [];
  let categoriesSetUp = setUp;
  const listeners = new Set<() => void>();
  const notify = () => listeners.forEach((listener) => listener());
  const listen = (send: () => void) => {
    listeners.add(send);
    send();
    return () => {
      listeners.delete(send);
    };
  };
  const changeOrder = (id: string, changes: Partial<ShopOrder>) => {
    orders = orders.map((order) => (order.id === id ? { ...order, ...changes } : order));
    notify();
  };
  return {
    subscribeCategories: (onChange) => listen(() => onChange(categories)),
    subscribeItems: (onChange) => listen(() => onChange(items)),
    async setUpOnce(startingCategories, startingItems) {
      if (categoriesSetUp) {
        return false;
      }
      categoriesSetUp = true;
      const made = startingCategories.map((category) => ({ ...category, id: crypto.randomUUID() }));
      const ids = new Map(made.map((category) => [category.name, category.id]));
      categories = [...categories, ...made];
      items = [
        ...items,
        ...startingItemRecords(startingItems, ids).map((item) => ({ ...item, id: crypto.randomUUID() })),
      ];
      notify();
      return true;
    },
    async addCategory(category) {
      categories = [...categories, { ...category, id: crypto.randomUUID() }];
      notify();
    },
    async updateCategory(id, changes) {
      categories = categories.map((category) => (category.id === id ? { ...category, ...changes } : category));
      notify();
    },
    async swapCategories(first, second) {
      categories = categories.map((category) =>
        category.id === first.id
          ? { ...category, position: second.position }
          : category.id === second.id
            ? { ...category, position: first.position }
            : category,
      );
      notify();
    },
    async removeCategory(id) {
      categories = categories.filter((category) => category.id !== id);
      notify();
    },
    async addItem(item) {
      items = [...items, { ...shopItemRecord(item), id: crypto.randomUUID(), available: true }];
      notify();
    },
    async updateItem(id, changes) {
      items = items.map((item) => (item.id === id ? withChanges(item, changes) : item));
      notify();
    },
    async removeItem(id) {
      items = items.filter((item) => item.id !== id);
      notify();
    },
    subscribeOrders: (account, since, onChange) =>
      listen(() =>
        onChange(
          orders.filter((order) => (hasDuty(account, duty) ? order.date >= since : order.memberUid === account.uid)),
        ),
      ),
    async placeOrder(order) {
      orders = [
        ...orders,
        { ...order, id: crypto.randomUUID(), status: "placed", readySeen: false, createdAt: new Date().toISOString() },
      ];
      notify();
    },
    async setStatus(order, status) {
      changeOrder(order.id, { status, ...((status === "ready" || status === "delivered") && { readySeen: false }) });
    },
    async markSeen(order) {
      changeOrder(order.id, { readySeen: true });
    },
  };
}
