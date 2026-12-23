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
import { maxExtra, menuRecord, type HalfwayOrder, type MenuItem } from "./halfway";
import { ownCaddieKey, type HalfwayStore } from "./halfwayStore";

type StoredOrder = Omit<HalfwayOrder, "id" | "createdAt"> & {
  createdAt: Timestamp | null;
};

/** Keeps the halfway house menu and orders in the shared Firestore database. firestore.rules checks who may do what. */
export function createFirestoreHalfwayStore(app: FirebaseApp): HalfwayStore {
  const db = getFirestore(app);
  const menu = collection(db, "halfwayMenu");
  const orders = collection(db, "halfwayOrders");

  async function saving(action: () => Promise<unknown>) {
    try {
      await action();
    } catch {
      throw new Error("Couldn't save. Check your internet connection and try again.");
    }
  }

  return {
    subscribeMenu(onChange, onError) {
      return onSnapshot(
        menu,
        (snapshot) =>
          onChange(
            snapshot.docs.map((itemDoc) => ({
              ...(itemDoc.data() as Omit<MenuItem, "id">),
              id: itemDoc.id,
            })),
          ),
        () => onError("Couldn't load the menu. Check your internet connection, then reload the page."),
      );
    },
    addMenuItem: (item) => saving(() => addDoc(menu, { ...menuRecord(item), available: true })),
    updateMenuItem: (id, { options, ...changes }) =>
      saving(() =>
        updateDoc(doc(menu, id), {
          ...changes,
          // The most the choices can add is kept with them, for the database rules; no choices removes both.
          ...(options &&
            (options.length > 0
              ? { options, maxExtra: maxExtra(options) }
              : { options: deleteField(), maxExtra: deleteField() })),
        }),
      ),
    removeMenuItem: (id) => saving(() => deleteDoc(doc(menu, id))),
    async loadStartingMenuOnce(items) {
      const record = doc(db, "halfwaySettings", "menu");
      try {
        if ((await getDoc(record)).exists()) {
          return false;
        }
        const batch = writeBatch(db);
        // The rules let this record be created only once, so if another staff phone got there first, the whole save
        // is refused and nothing is loaded twice.
        batch.set(record, { startingMenuLoaded: true, loadedAt: serverTimestamp() });
        items.forEach((item) => batch.set(doc(menu), { ...menuRecord(item), available: true }));
        await batch.commit();
        return true;
      } catch {
        return false;
      }
    },
    subscribeOrders(account, today, onChange, onError) {
      // Each query asks only for what the rules let this account read.
      const caddieKey = ownCaddieKey(account);
      const visible = hasDuty(account, "halfway")
        ? query(orders, where("date", "==", today))
        : caddieKey
          ? query(orders, where("caddieKey", "==", caddieKey), where("date", "==", today))
          : query(orders, where("memberUid", "==", account.uid));
      return onSnapshot(
        visible,
        (snapshot) =>
          onChange(
            snapshot.docs.map((orderDoc) => {
              const data = orderDoc.data({
                serverTimestamps: "estimate",
              }) as StoredOrder;
              return {
                ...data,
                id: orderDoc.id,
                createdAt: (data.createdAt ?? Timestamp.now()).toDate().toISOString(),
              };
            }),
          ),
        () => onError("Couldn't load halfway house orders. Check your internet connection, then reload the page."),
      );
    },
    async placeOrder(order) {
      try {
        await addDoc(orders, {
          ...order,
          status: "placed",
          readySeen: false,
          createdAt: serverTimestamp(),
        });
      } catch {
        throw new Error("Your order couldn't be sent. Check your signal and try again, or order at the window.");
      }
    },
    setStatus: (order, status) =>
      saving(() =>
        updateDoc(doc(orders, order.id), {
          status,
          ...(status === "ready" && { readySeen: false }),
        }),
      ),
    markReadySeen: (order) => saving(() => updateDoc(doc(orders, order.id), { readySeen: true })),
  };
}
