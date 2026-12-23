import type { FirebaseApp } from "firebase/app";
import {
  addDoc,
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getFirestore,
  onSnapshot,
  query,
  serverTimestamp,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from "firebase/firestore";
import { hasDuty } from "./accounts";
import { maxExtra } from "./halfway";
import { shopItemRecord, startingItemRecords, type ShopCategory, type ShopItem, type ShopOrder } from "./proShop";
import type { Storefront, StorefrontId } from "./storefronts";
import type { StorefrontStore } from "./storefrontStore";

type StoredOrder = Omit<ShopOrder, "id" | "createdAt"> & { createdAt: Timestamp | null };

/**
 * Where each storefront keeps its records. The pro shop's came first, so its names have no storefront in them; the
 * rules (firestore.rules) name the same collections.
 */
const COLLECTIONS: Record<StorefrontId, { categories: string; items: string; orders: string; settings: string }> = {
  proshop: { categories: "shopCategories", items: "shopItems", orders: "shopOrders", settings: "shopSettings" },
  clubhouse: {
    categories: "clubMenuCategories",
    items: "clubMenuItems",
    orders: "clubMenuOrders", // never used: members only read the clubhouse menu
    settings: "clubMenuSettings",
  },
  poolhouse: { categories: "poolCategories", items: "poolItems", orders: "poolOrders", settings: "poolSettings" },
};

/** Keeps one storefront in the shared Firestore database. firestore.rules checks who may do what. */
export function createFirestoreStorefrontStore(app: FirebaseApp, storefront: Storefront): StorefrontStore {
  const db = getFirestore(app);
  const names = COLLECTIONS[storefront.id];
  const categories = collection(db, names.categories);
  const items = collection(db, names.items);
  const orders = collection(db, names.orders);

  async function saving(action: () => Promise<unknown>) {
    try {
      await action();
    } catch {
      throw new Error("Couldn't save. Check your internet connection and try again.");
    }
  }

  return {
    subscribeCategories(onChange, onError) {
      return onSnapshot(
        categories,
        (snapshot) =>
          onChange(snapshot.docs.map((entry) => ({ ...(entry.data() as Omit<ShopCategory, "id">), id: entry.id }))),
        () => onError("Couldn't load this page. Check your internet connection, then reload the page."),
      );
    },
    subscribeItems(onChange, onError) {
      return onSnapshot(
        items,
        (snapshot) =>
          onChange(snapshot.docs.map((entry) => ({ ...(entry.data() as Omit<ShopItem, "id">), id: entry.id }))),
        () => onError("Couldn't load this page. Check your internet connection, then reload the page."),
      );
    },
    async setUpOnce(startingCategories, startingItems) {
      const record = doc(db, names.settings, "setup");
      try {
        if ((await getDoc(record)).exists()) {
          return false;
        }
        const batch = writeBatch(db);
        // The rules let this record be created only once, so a second staff phone's save is refused whole.
        batch.set(record, { categoriesSetUp: true, setUpAt: serverTimestamp() });
        const ids = new Map<string, string>();
        startingCategories.forEach((category) => {
          const made = doc(categories);
          ids.set(category.name, made.id);
          batch.set(made, category);
        });
        startingItemRecords(startingItems, ids).forEach((item) => batch.set(doc(items), item));
        await batch.commit();
        return true;
      } catch {
        return false;
      }
    },
    addCategory: (category) => saving(() => addDoc(categories, category)),
    updateCategory: (id, changes) => saving(() => updateDoc(doc(categories, id), changes)),
    swapCategories: (first, second) =>
      saving(() => {
        const batch = writeBatch(db);
        batch.update(doc(categories, first.id), { position: second.position });
        batch.update(doc(categories, second.id), { position: first.position });
        return batch.commit();
      }),
    removeCategory: (id) => saving(() => deleteDoc(doc(categories, id))),
    addItem: (item) => saving(() => addDoc(items, { ...shopItemRecord(item), available: true })),
    updateItem: (id, { options, ...changes }) =>
      saving(() =>
        updateDoc(doc(items, id), {
          ...changes,
          // The most the choices can add is kept with them, for the database rules; no choices removes both.
          ...(options &&
            (options.length > 0
              ? { options, maxExtra: maxExtra(options) }
              : { options: deleteField(), maxExtra: deleteField(), soldOut: deleteField() })),
        }),
      ),
    removeItem: (id) => saving(() => deleteDoc(doc(items, id))),
    subscribeOrders(account, since, onChange, onError) {
      // Each query asks only for what the rules let this account read.
      const visible = hasDuty(account, storefront.duty)
        ? query(orders, where("date", ">=", since))
        : query(orders, where("memberUid", "==", account.uid));
      return onSnapshot(
        visible,
        (snapshot) =>
          onChange(
            snapshot.docs.map((entry) => {
              const data = entry.data({ serverTimestamps: "estimate" }) as StoredOrder;
              return { ...data, id: entry.id, createdAt: (data.createdAt ?? Timestamp.now()).toDate().toISOString() };
            }),
          ),
        () => onError("Couldn't load your orders. Check your internet connection, then reload the page."),
      );
    },
    async placeOrder(order) {
      try {
        await addDoc(orders, { ...order, status: "placed", readySeen: false, createdAt: serverTimestamp() });
      } catch {
        throw new Error("Your order couldn't be sent. Check your signal and try again, or order in person.");
      }
    },
    setStatus: (order, status) =>
      saving(() =>
        updateDoc(doc(orders, order.id), {
          status,
          ...((status === "ready" || status === "delivered") && { readySeen: false }),
        }),
      ),
    markSeen: (order) => saving(() => updateDoc(doc(orders, order.id), { readySeen: true })),
  };
}
