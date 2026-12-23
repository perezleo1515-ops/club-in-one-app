// Runs the real firestore.rules in the emulator: only the golf pro sets each day's official; everyone reads it.
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import { doc, getDoc, serverTimestamp, setDoc } from "firebase/firestore";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";

let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-caddie-ratings-officials",
    firestore: { rules: readFileSync("firestore.rules", "utf8") },
  });
});

afterAll(() => env.cleanup());

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, "users/pro"), { name: "Pat Pro", email: "p@example.com", role: "pro" });
    await setDoc(doc(db, "users/leo"), { name: "Leo Perez", email: "l@example.com", role: "master" });
    await setDoc(doc(db, "users/mia"), { name: "Mia Member", email: "m@example.com", role: "member" });
    await setDoc(doc(db, "users/ella"), {
      name: "Ella Hilton",
      email: "e@example.com",
      role: "caddie",
      caddieNumber: "B-38",
    });
    await setDoc(doc(db, "users/new"), { name: "New Person", email: "n@example.com", role: "pending" });
  });
});

const official = (uid: string, name: string, changes: Record<string, unknown> = {}) => ({
  first: "Blue",
  second: "White",
  setByUid: uid,
  setByName: name,
  setAt: serverTimestamp(),
  ...changes,
});
const officialDoc = (uid: string) => doc(env.authenticatedContext(uid).firestore(), "officials/2099-06-01");

describe("officials", () => {
  it("lets the pro set a day's official, under their own name", async () => {
    await assertSucceeds(setDoc(officialDoc("pro"), official("pro", "Pat Pro")));
    await assertFails(setDoc(officialDoc("pro"), official("pro", "Someone Else")));
  });

  it("refuses everyone else, the caddie master included", async () => {
    await assertFails(setDoc(officialDoc("leo"), official("leo", "Leo Perez")));
    await assertFails(setDoc(officialDoc("mia"), official("mia", "Mia Member")));
    await assertFails(setDoc(officialDoc("ella"), official("ella", "Ella Hilton")));
  });

  it("refuses a nine that doesn't exist, or the same nine twice", async () => {
    await assertFails(setDoc(officialDoc("pro"), official("pro", "Pat Pro", { first: "Green" })));
    await assertFails(setDoc(officialDoc("pro"), official("pro", "Pat Pro", { second: "Blue" })));
  });

  it("lets every approved account read it, but not someone waiting for approval", async () => {
    await env.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "officials/2099-06-01"), { first: "Blue", second: "White" });
    });
    await assertSucceeds(getDoc(officialDoc("mia")));
    await assertSucceeds(getDoc(officialDoc("ella")));
    await assertFails(getDoc(officialDoc("new")));
  });
});
