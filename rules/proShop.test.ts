// Runs the real firestore.rules in the emulator: the pro shop's categories, items, orders, and members' lockers.
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from "firebase/firestore";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";

let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-caddie-ratings-proshop",
    firestore: { rules: readFileSync("firestore.rules", "utf8") },
  });
});

afterAll(() => env.cleanup());

const polo = {
  name: "Logo Polo",
  price: 8500,
  categoryId: "mens",
  available: true,
  options: [
    {
      name: "Size",
      pickOne: true,
      choices: [
        { name: "M", extra: 0 },
        { name: "XL", extra: 500 },
      ],
    },
  ],
  maxExtra: 500,
  soldOut: ["XL"],
};

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, "users/pat"), { name: "Pat Golfer", email: "p@example.com", role: "member" });
    await setDoc(doc(db, "users/kim"), { name: "Kim Other", email: "k@example.com", role: "member" });
    await setDoc(doc(db, "users/sam"), { name: "Sam Shopkeeper", email: "s@example.com", role: "proshop" });
    await setDoc(doc(db, "users/hal"), { name: "Hal Staff", email: "h@example.com", role: "halfway" });
    await setDoc(doc(db, "users/ella"), { name: "Ella Hilton", email: "e@example.com", role: "caddie" });
    await setDoc(doc(db, "shopItems/polo"), polo);
  });
});

const db = (uid: string) => env.authenticatedContext(uid).firestore();
const category = { name: "Men's Apparel", position: 0, picture: "shirt" };
const poloLine = (choices: string[], price = 8500) => ({
  itemId: "polo",
  name: "Logo Polo",
  price,
  quantity: 1,
  choices,
});
const order = (changes: Record<string, unknown> = {}) => ({
  memberUid: "pat",
  memberName: "Pat Golfer",
  date: "2099-06-01",
  lines: [poloLine(["M"])],
  delivery: "pickup",
  locker: "",
  note: "",
  status: "placed",
  readySeen: false,
  createdAt: serverTimestamp(),
  ...changes,
});

async function seedOrder(changes: Record<string, unknown> = {}) {
  await env.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "shopOrders/o1"), { ...order(changes), createdAt: new Date() });
  });
}

describe("pro shop categories and items", () => {
  it("lets only pro shop staff change them, and members read them", async () => {
    await assertSucceeds(setDoc(doc(db("sam"), "shopCategories/mens"), category));
    await assertFails(setDoc(doc(db("pat"), "shopCategories/x"), category));
    await assertFails(setDoc(doc(db("hal"), "shopCategories/x"), category));
    await assertFails(setDoc(doc(db("sam"), "shopCategories/bad"), { ...category, name: "" }));
    await assertSucceeds(setDoc(doc(db("sam"), "shopItems/cap"), { ...polo, name: "Cap" }));
    await assertFails(setDoc(doc(db("pat"), "shopItems/cap"), { ...polo, name: "Cap" }));
    await assertSucceeds(updateDoc(doc(db("sam"), "shopItems/polo"), { soldOut: [] }));
    await assertSucceeds(getDocs(collection(db("pat"), "shopItems")));
    await assertFails(getDocs(collection(db("ella"), "shopItems")));
  });

  it("sets up the starting categories once, and refuses a second setup", async () => {
    const sam = db("sam");
    const record = () => ({ categoriesSetUp: true, setUpAt: serverTimestamp() });
    const first = writeBatch(sam);
    first.set(doc(sam, "shopSettings/setup"), record());
    first.set(doc(sam, "shopCategories/a"), category);
    await assertSucceeds(first.commit());
    const second = writeBatch(sam);
    second.set(doc(sam, "shopSettings/setup"), record());
    second.set(doc(sam, "shopCategories/b"), category);
    await assertFails(second.commit());
    await assertSucceeds(getDoc(doc(sam, "shopSettings/setup")));
    await assertFails(setDoc(doc(db("pat"), "shopSettings/setup"), record()));
  });
});

describe("pro shop orders", () => {
  it("lets a member order under their own name, for pickup or to a locker", async () => {
    await assertSucceeds(setDoc(doc(db("pat"), "shopOrders/a"), order()));
    await assertSucceeds(setDoc(doc(db("pat"), "shopOrders/b"), order({ delivery: "locker", locker: "112" })));
    await assertFails(setDoc(doc(db("kim"), "shopOrders/c"), order()));
    await assertFails(setDoc(doc(db("pat"), "shopOrders/d"), order({ delivery: "locker", locker: "" })));
    await assertFails(setDoc(doc(db("pat"), "shopOrders/e"), order({ delivery: "locker", locker: "<script>" })));
    await assertFails(setDoc(doc(db("pat"), "shopOrders/f"), order({ delivery: "pickup", locker: "112" })));
    await assertFails(
      setDoc(doc(db("sam"), "shopOrders/g"), order({ memberUid: "sam", memberName: "Sam Shopkeeper" })),
    );
  });

  it("refuses a sold-out size, or a price that doesn't match the shop", async () => {
    await assertFails(setDoc(doc(db("pat"), "shopOrders/a"), order({ lines: [poloLine(["XL"], 9000)] })));
    await assertFails(setDoc(doc(db("pat"), "shopOrders/b"), order({ lines: [poloLine(["M"], 100)] })));
    await assertFails(setDoc(doc(db("pat"), "shopOrders/c"), order({ lines: [poloLine(["M"], 99999)] })));
    await env.withSecurityRulesDisabled(async (context) => {
      await updateDoc(doc(context.firestore(), "shopItems/polo"), { soldOut: [] });
    });
    await assertSucceeds(setDoc(doc(db("pat"), "shopOrders/d"), order({ lines: [poloLine(["XL"], 9000)] })));
  });

  it("moves a pickup order to ready then picked up, and a locker order to delivered, only by staff", async () => {
    await seedOrder();
    await assertFails(updateDoc(doc(db("sam"), "shopOrders/o1"), { status: "delivered", readySeen: false }));
    await assertFails(updateDoc(doc(db("pat"), "shopOrders/o1"), { status: "ready", readySeen: false }));
    await assertSucceeds(updateDoc(doc(db("sam"), "shopOrders/o1"), { status: "ready", readySeen: false }));
    await assertSucceeds(updateDoc(doc(db("sam"), "shopOrders/o1"), { status: "pickedUp" }));
    await seedOrder({ delivery: "locker", locker: "112" });
    await assertFails(updateDoc(doc(db("sam"), "shopOrders/o1"), { status: "ready", readySeen: false }));
    await assertSucceeds(updateDoc(doc(db("sam"), "shopOrders/o1"), { status: "delivered", readySeen: false }));
    await assertSucceeds(updateDoc(doc(db("pat"), "shopOrders/o1"), { readySeen: true }));
  });

  it("lets the member cancel only before staff act on it", async () => {
    await seedOrder();
    await assertFails(updateDoc(doc(db("kim"), "shopOrders/o1"), { status: "cancelled" }));
    await assertSucceeds(updateDoc(doc(db("pat"), "shopOrders/o1"), { status: "cancelled" }));
    await seedOrder({ status: "ready" });
    await assertFails(updateDoc(doc(db("pat"), "shopOrders/o1"), { status: "cancelled" }));
  });

  it("shows members only their own orders, and staff everyone's", async () => {
    await seedOrder();
    await assertSucceeds(getDocs(query(collection(db("pat"), "shopOrders"), where("memberUid", "==", "pat"))));
    await assertFails(getDocs(query(collection(db("kim"), "shopOrders"), where("memberUid", "==", "pat"))));
    await assertSucceeds(getDocs(query(collection(db("sam"), "shopOrders"), where("date", ">=", "2099-05-25"))));
    await assertFails(getDocs(collection(db("hal"), "shopOrders")));
  });

  it("accepts the largest order, 6 lines with choices, within Firestore's limits per check", async () => {
    const ids = ["i1", "i2", "i3", "i4", "i5", "i6"];
    await env.withSecurityRulesDisabled(async (context) => {
      for (const id of ids) {
        await setDoc(doc(context.firestore(), `shopItems/${id}`), { ...polo, name: id });
      }
    });
    const lines = ids.map((id) => ({ itemId: id, name: id, price: 8500, quantity: 1, choices: ["M"] }));
    await assertSucceeds(setDoc(doc(db("pat"), "shopOrders/big"), order({ lines })));
    await assertFails(setDoc(doc(db("pat"), "shopOrders/tooBig"), order({ lines: [...lines, lines[0]] })));
  });
});

describe("lockers", () => {
  it("lets a member save their own locker number, and nothing else that way", async () => {
    await assertSucceeds(updateDoc(doc(db("pat"), "users/pat"), { lockerNumber: "112" }));
    await assertFails(updateDoc(doc(db("pat"), "users/pat"), { lockerNumber: "no way!" }));
    await assertFails(updateDoc(doc(db("pat"), "users/pat"), { lockerNumber: "113", role: "master" }));
    await assertFails(updateDoc(doc(db("kim"), "users/pat"), { lockerNumber: "113" }));
  });
});
