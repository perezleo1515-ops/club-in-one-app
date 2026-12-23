// Runs the real firestore.rules in the emulator: members send their own pay cards, and only the caddie master can
// change one afterward.
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import { readFileSync } from "node:fs";
import { SUGGESTED_RATES } from "../src/payCards";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";

let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-caddie-ratings-paycards",
    firestore: { rules: readFileSync("firestore.rules", "utf8") },
  });
});

afterAll(() => env.cleanup());

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, "users/pat"), { name: "Pat Golfer", email: "p@example.com", role: "member" });
    await setDoc(doc(db, "users/sam"), { name: "Sam Other", email: "s@example.com", role: "member" });
    await setDoc(doc(db, "users/leo"), { name: "Leo Perez", email: "l@example.com", role: "master" });
    // The caddie being paid is on the roster.
    await setDoc(doc(db, "caddies/B-38"), { name: "Ella Hilton" });
    await setDoc(doc(db, "users/ella"), {
      name: "Ella Hilton",
      email: "e@example.com",
      role: "caddie",
      caddieNumber: "B-38",
    });
  });
});

const db = (uid: string) => env.authenticatedContext(uid).firestore();
const card = (changes: Record<string, unknown> = {}) => ({
  memberUid: "pat",
  memberName: "Pat Golfer",
  caddieKey: "B-38",
  caddieName: "Ella Hilton",
  date: "2099-06-01",
  holes: 18,
  kind: "carry",
  total: 4000,
  createdAt: serverTimestamp(),
  ...changes,
});

async function seedCard() {
  await env.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "payCards/c1"), { ...card(), createdAt: new Date() });
  });
}

describe("pay cards", () => {
  it("lets a member send a pay card under their own name", async () => {
    await assertSucceeds(setDoc(doc(db("pat"), "payCards/a"), card()));
    await assertFails(setDoc(doc(db("sam"), "payCards/b"), card()));
    await assertFails(setDoc(doc(db("pat"), "payCards/c"), card({ total: 0 })));
    await assertFails(setDoc(doc(db("ella"), "payCards/d"), card({ memberUid: "ella", memberName: "Ella Hilton" })));
  });

  it("lets only the caddie master change a sent card, under their own name, and nobody delete one", async () => {
    await seedCard();
    await assertFails(updateDoc(doc(db("pat"), "payCards/c1"), { total: 5000 }));
    await assertFails(updateDoc(doc(db("leo"), "payCards/c1"), { total: 5000, editedByName: "Someone Else" }));
    await assertFails(updateDoc(doc(db("leo"), "payCards/c1"), { caddieKey: "A-6", editedByName: "Leo Perez" }));
    await assertSucceeds(updateDoc(doc(db("leo"), "payCards/c1"), { total: 5000, editedByName: "Leo Perez" }));
    await assertFails(deleteDoc(doc(db("leo"), "payCards/c1")));
  });

  it("shows members only their own cards, and the caddie master all of them", async () => {
    await seedCard();
    await assertSucceeds(getDocs(query(collection(db("pat"), "payCards"), where("memberUid", "==", "pat"))));
    await assertFails(getDocs(query(collection(db("sam"), "payCards"), where("memberUid", "==", "pat"))));
    await assertSucceeds(getDocs(collection(db("leo"), "payCards")));
    await assertFails(getDocs(collection(db("ella"), "payCards")));
  });
});

describe("problems found in the 2026-11-30 review", () => {
  it("refuses a pay card for a caddie who isn't on the roster", async () => {
    await env.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "caddies/B-38"), { name: "Ella Hilton" });
    });
    await assertSucceeds(setDoc(doc(db("pat"), "payCards/ok"), card()));
    await assertFails(setDoc(doc(db("pat"), "payCards/ghost"), card({ caddieKey: "B-99", caddieName: "Nobody" })));
  });
});

describe("suggested rates (2026-11-30)", () => {
  const ratesDoc = (uid: string) => doc(db(uid), "payCardSettings/rates");
  const settings = (uid: string, name: string, changes: Record<string, unknown> = {}) => ({
    rates: JSON.parse(JSON.stringify(SUGGESTED_RATES)),
    updatedByUid: uid,
    updatedByName: name,
    updatedAt: serverTimestamp(),
    ...changes,
  });
  const withBox = (box: Record<string, unknown>) => {
    const rates = JSON.parse(JSON.stringify(SUGGESTED_RATES));
    rates.carry.A["18"] = box;
    return rates;
  };

  it("lets the caddie master save the whole table under their name, and members read it", async () => {
    await assertSucceeds(setDoc(ratesDoc("leo"), settings("leo", "Leo Perez")));
    await assertSucceeds(getDoc(ratesDoc("pat")));
    await assertFails(setDoc(ratesDoc("leo"), settings("leo", "Someone Else")));
  });

  it("refuses members, caddies, and tables missing a part", async () => {
    await assertFails(setDoc(ratesDoc("pat"), settings("pat", "Pat Golfer")));
    await assertFails(getDoc(ratesDoc("ella")));
    const save = (rates: unknown) => setDoc(ratesDoc("leo"), settings("leo", "Leo Perez", { rates }));
    // The amounts in each box are checked by the app (see payCards.test.tsx); the rule checks the table's layout.
    await assertFails(save(withBox("80")));
    const missingRow = JSON.parse(JSON.stringify(SUGGESTED_RATES));
    delete missingRow.forecaddie.Rat;
    await assertFails(save(missingRow));
    await assertFails(deleteDoc(ratesDoc("leo")));
  });
});
