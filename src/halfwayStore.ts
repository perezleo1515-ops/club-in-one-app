import { hasDuty, type Account } from "./accounts";
import {
  maxExtra,
  menuRecord,
  type HalfwayOrder,
  type MenuCategory,
  type MenuItem,
  type MenuOptionGroup,
  type MenuPictureName,
  type NewHalfwayOrder,
  type NewMenuItem,
  type OrderStatus,
} from "./halfway";
import { ratKey } from "./roster";

/**
 * Where the halfway house menu and orders are kept. The real app uses the shared Firestore database (see
 * firestoreHalfwayStore.ts); tests and copies of the app with no database keep them in memory.
 */
export interface HalfwayStore {
  subscribeMenu(onChange: (items: MenuItem[]) => void, onError: (message: string) => void): () => void;
  /** Staff only. */
  addMenuItem(item: NewMenuItem): Promise<void>;
  /** Staff only: rename, reprice, recategorize, change the picture or choices, or hide/show an item. */
  updateMenuItem(
    id: string,
    changes: Partial<{
      name: string;
      price: number;
      available: boolean;
      category: MenuCategory;
      picture: MenuPictureName;
      options: MenuOptionGroup[]; // an empty list removes the item's choices
    }>,
  ): Promise<void>;
  /** Staff only. */
  removeMenuItem(id: string): Promise<void>;
  /**
   * Staff only: loads the starting menu the first time the menu is ever set up, and records that it did, in one save,
   * so it never loads again (even after staff remove every item, or when two staff phones try at once). Resolves to
   * whether this call loaded it.
   */
  loadStartingMenuOnce(items: NewMenuItem[]): Promise<boolean>;
  /**
   * A member's own orders, today's orders for halfway house staff, or today's orders with something for a caddie or
   * Rat, kept up to date.
   */
  subscribeOrders(
    account: Account,
    today: string,
    onChange: (orders: HalfwayOrder[]) => void,
    onError: (message: string) => void,
  ): () => void;
  /** A member orders. Throws an Error with a message they can read if it can't be sent. */
  placeOrder(order: NewHalfwayOrder): Promise<void>;
  /** Staff mark an order ready or picked up; a member cancels their own order before it's ready. */
  setStatus(order: HalfwayOrder, status: OrderStatus): Promise<void>;
  /** The member has seen that their order is ready. */
  markReadySeen(order: HalfwayOrder): Promise<void>;
}

/**
 * Keeps the menu and orders in memory, shared by every screen in this tab. A menu given here counts as already set up,
 * so the starting menu won't load into it; pass `menuSetUp` to say whether an empty one was set up already.
 */
export function createLocalHalfwayStore(
  initialMenu: MenuItem[] = [],
  { menuSetUp = initialMenu.length > 0 }: { menuSetUp?: boolean } = {},
): HalfwayStore {
  let menu = [...initialMenu];
  let startingMenuLoaded = menuSetUp;
  let orders: HalfwayOrder[] = [];
  const menuListeners = new Set<(items: MenuItem[]) => void>();
  const orderListeners = new Set<() => void>();
  const notify = () => {
    menuListeners.forEach((listener) => listener(menu));
    orderListeners.forEach((listener) => listener());
  };
  const changeOrder = (id: string, changes: Partial<HalfwayOrder>) => {
    orders = orders.map((order) => (order.id === id ? { ...order, ...changes } : order));
    notify();
  };
  return {
    subscribeMenu(onChange) {
      menuListeners.add(onChange);
      onChange(menu);
      return () => menuListeners.delete(onChange);
    },
    async addMenuItem(item) {
      menu = [...menu, { ...menuRecord(item), id: crypto.randomUUID(), available: true }];
      notify();
    },
    async updateMenuItem(id, { options, ...changes }) {
      menu = menu.map((item) => {
        if (item.id !== id) {
          return item;
        }
        const updated: MenuItem = { ...item, ...changes };
        if (options) {
          delete updated.options;
          delete updated.maxExtra;
          if (options.length > 0) {
            Object.assign(updated, { options, maxExtra: maxExtra(options) });
          }
        }
        return updated;
      });
      notify();
    },
    async removeMenuItem(id) {
      menu = menu.filter((item) => item.id !== id);
      notify();
    },
    async loadStartingMenuOnce(items) {
      if (startingMenuLoaded) {
        return false;
      }
      startingMenuLoaded = true;
      menu = [...menu, ...items.map((item) => ({ ...menuRecord(item), id: crypto.randomUUID(), available: true }))];
      notify();
      return true;
    },
    subscribeOrders(account, today, onChange) {
      const send = () =>
        onChange(
          orders.filter((order) => {
            const caddieKey = ownCaddieKey(account);
            return hasDuty(account, "halfway")
              ? order.date === today
              : caddieKey
                ? order.date === today && order.caddieKey === caddieKey
                : order.memberUid === account.uid;
          }),
        );
      orderListeners.add(send);
      send();
      return () => orderListeners.delete(send);
    },
    async placeOrder(order) {
      orders = [
        ...orders,
        {
          ...order,
          id: crypto.randomUUID(),
          status: "placed",
          readySeen: false,
          createdAt: new Date().toISOString(),
        },
      ];
      notify();
    },
    async setStatus(order, status) {
      changeOrder(order.id, {
        status,
        ...(status === "ready" && { readySeen: false }),
      });
    },
    async markReadySeen(order) {
      changeOrder(order.id, { readySeen: true });
    },
  };
}

/** The key a caddie's or Rat's account is ordered for under, or undefined for anyone else. */
export function ownCaddieKey(account: Pick<Account, "role" | "uid" | "caddieNumber">): string | undefined {
  return account.role === "caddie" ? account.caddieNumber : account.role === "rat" ? ratKey(account.uid) : undefined;
}
