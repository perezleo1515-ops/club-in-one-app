// Runs the real firestore.rules in the emulator: the clubhouse's dinner menu (members read it, clubhouse staff keep it)
// and the pool house (members order ahead, picked up there; pool house staff run it) (Leo, 2026-12-06).
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import { collection, doc, getDocs, query, serverTimestamp, setDoc, updateDoc, where } from "firebase/firestore";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";

let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-caddie-ratings-restaurants",
    firestore: { rules: readFileSync("firestore.rules", "utf8") },
  });
});

afterAll(() => env.cleanup());

const tenders = { name: "Chicken Tenders", price: 1200, categoryId: "grill", available: true };
const section = { name: "Grill", position: 0, picture: "burger" };

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, "users/pat"), { name: "Pat Golfer", email: "p@example.com", role: "member" });
    await setDoc(doc(db, "users/pia"), { name: "Pia Pool", email: "pia@example.com", role: "staff", duties: ["pool"] });
    await setDoc(doc(db, "users/casey"), {
      name: "Casey Clubhouse",
      email: "c@example.com",
      role: "staff",
      duties: ["dining"],
    });
    await setDoc(doc(db, "users/sam"), { name: "Sam Shop", email: "s@example.com", role: "proshop" });
    await setDoc(doc(db, "poolItems/tenders"), tenders);
  });
});

const db = (uid: string) => env.authenticatedContext(uid).firestore();
const order = (changes: Record<string, unknown> = {}) => ({
  memberUid: "pat",
  memberName: "Pat Golfer",
  date: "2099-06-01",
  lines: [{ itemId: "tenders", name: "Chicken Tenders", price: 1200, quantity: 2, choices: [] }],
  delivery: "pickup",
  locker: "",
  note: "",
  status: "placed",
  readySeen: false,
  createdAt: serverTimestamp(),
  ...changes,
});

describe("the clubhouse menu", () => {
  it("lets clubhouse staff keep it, members read it, and nobody order from it", async () => {
    await assertSucceeds(setDoc(doc(db("casey"), "clubMenuCategories/entrees"), section));
    await assertSucceeds(setDoc(doc(db("casey"), "clubMenuItems/filet"), { ...tenders, name: "Filet" }));
    await assertFails(setDoc(doc(db("pia"), "clubMenuItems/x"), tenders));
    await assertFails(setDoc(doc(db("pat"), "clubMenuItems/x"), tenders));
    await assertSucceeds(getDocs(collection(db("pat"), "clubMenuItems")));
    await assertFails(setDoc(doc(db("pat"), "clubMenuOrders/x"), order()));
  });
});

describe("the pool house", () => {
  it("lets only pool house staff keep the menu", async () => {
    await assertSucceeds(setDoc(doc(db("pia"), "poolCategories/grill"), section));
    await assertSucceeds(setDoc(doc(db("pia"), "poolItems/fries"), { ...tenders, name: "Fries" }));
    await assertFails(setDoc(doc(db("casey"), "poolItems/x"), tenders));
    await assertFails(setDoc(doc(db("sam"), "poolItems/x"), tenders));
  });

  it("lets a member order ahead for pickup, but not to a locker, and at the menu's price", async () => {
    await assertSucceeds(setDoc(doc(db("pat"), "poolOrders/a"), order()));
    await assertFails(setDoc(doc(db("pat"), "poolOrders/b"), order({ delivery: "locker", locker: "112" })));
    await assertFails(
      setDoc(
        doc(db("pat"), "poolOrders/c"),
        order({ lines: [{ itemId: "tenders", name: "Chicken Tenders", price: 1, quantity: 2, choices: [] }] }),
      ),
    );
    // A pro shop item can't be ordered from the pool house.
    await assertFails(
      setDoc(
        doc(db("pat"), "poolOrders/d"),
        order({ lines: [{ itemId: "polo", name: "Polo", price: 8500, quantity: 1, choices: [] }] }),
      ),
    );
  });

  it("lets pool house staff mark orders ready, then picked up, and see everyone's", async () => {
    await env.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "poolOrders/o1"), { ...order(), createdAt: new Date() });
    });
    await assertFails(updateDoc(doc(db("sam"), "poolOrders/o1"), { status: "ready", readySeen: false }));
    await assertSucceeds(updateDoc(doc(db("pia"), "poolOrders/o1"), { status: "ready", readySeen: false }));
    await assertSucceeds(updateDoc(doc(db("pia"), "poolOrders/o1"), { status: "pickedUp" }));
    await assertSucceeds(getDocs(query(collection(db("pia"), "poolOrders"), where("date", ">=", "2099-05-25"))));
    await assertSucceeds(getDocs(query(collection(db("pat"), "poolOrders"), where("memberUid", "==", "pat"))));
    await assertFails(getDocs(collection(db("casey"), "poolOrders")));
  });
});
