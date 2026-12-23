// Runs the real firestore.rules in the emulator: only the caddie master runs roll call and the day's groups; caddies,
// Rats, and the shack screen can watch.
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import { collection, doc, getDocs, query, serverTimestamp, setDoc, where } from "firebase/firestore";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";

let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-caddie-ratings-loops",
    firestore: { rules: readFileSync("firestore.rules", "utf8") },
  });
});

afterAll(() => env.cleanup());

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, "users/leo"), { name: "Leo Perez", email: "l@example.com", role: "master" });
    await setDoc(doc(db, "users/ella"), {
      name: "Ella Hilton",
      email: "e@example.com",
      role: "caddie",
      caddieNumber: "B-38",
    });
    await setDoc(doc(db, "users/shack"), { name: "Shack", email: "s@example.com", role: "shack" });
    await setDoc(doc(db, "users/pat"), { name: "Pat Golfer", email: "p@example.com", role: "member" });
  });
});

const db = (uid: string) => env.authenticatedContext(uid).firestore();
const date = "2099-06-01";
const entry = {
  caddieKey: "B-38",
  caddieName: "Ella Hilton",
  date,
  checkedInAt: serverTimestamp(),
  status: "available",
  loops: 0,
  returnedAt: null,
};
const group = {
  date,
  time: "10:30",
  memberName: "Pat Golfer",
  caddiesNeeded: 2,
  assignments: [],
  createdAt: serverTimestamp(),
};

describe("loop assignment", () => {
  it("lets only the caddie master check caddies in and add groups", async () => {
    await assertSucceeds(setDoc(doc(db("leo"), `rollCall/${date}_B-38`), entry));
    await assertFails(setDoc(doc(db("ella"), `rollCall/${date}_B-12`), { ...entry, caddieKey: "B-12" }));
    await assertSucceeds(setDoc(doc(db("leo"), "loopGroups/g1"), group));
    await assertFails(setDoc(doc(db("ella"), "loopGroups/g2"), group));
    await assertFails(setDoc(doc(db("leo"), "loopGroups/g3"), { ...group, caddiesNeeded: 9 }));
  });

  it("lets caddies and the shack screen watch the board, but not members", async () => {
    await assertSucceeds(setDoc(doc(db("leo"), "loopGroups/g1"), group));
    const groups = (uid: string) => query(collection(db(uid), "loopGroups"), where("date", "==", date));
    await assertSucceeds(getDocs(groups("ella")));
    await assertSucceeds(getDocs(groups("shack")));
    await assertFails(getDocs(groups("pat")));
  });
});
