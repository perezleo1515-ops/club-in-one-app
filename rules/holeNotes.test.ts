// Runs the real firestore.rules in the emulator: only the golf pro writes hole descriptions; everyone reads them.
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import { deleteDoc, doc, getDoc, serverTimestamp, setDoc } from "firebase/firestore";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";

let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-caddie-ratings-hole-notes",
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
    await setDoc(doc(db, "users/new"), { name: "New Person", email: "n@example.com", role: "pending" });
  });
});

const note = (uid: string, name: string, changes: Record<string, unknown> = {}) => ({
  description: "Aim left of the bunker; the green slopes back to front.",
  updatedByUid: uid,
  updatedByName: name,
  updatedAt: serverTimestamp(),
  ...changes,
});
const noteDoc = (uid: string, holeId = "Red-4") =>
  doc(env.authenticatedContext(uid).firestore(), `holeNotes/${holeId}`);

describe("hole descriptions", () => {
  it("lets the pro write and clear a hole's description, under their own name", async () => {
    await assertSucceeds(setDoc(noteDoc("pro"), note("pro", "Pat Pro")));
    await assertSucceeds(setDoc(noteDoc("pro"), note("pro", "Pat Pro", { description: "" })));
    await assertFails(setDoc(noteDoc("pro"), note("pro", "Someone Else")));
    await assertFails(setDoc(noteDoc("pro"), note("leo", "Pat Pro")));
  });

  it("refuses everyone else, the caddie master included", async () => {
    await assertFails(setDoc(noteDoc("leo"), note("leo", "Leo Perez")));
    await assertFails(setDoc(noteDoc("mia"), note("mia", "Mia Member")));
  });

  it("refuses holes that don't exist, overlong descriptions, extra fields, and deleting", async () => {
    await assertFails(setDoc(noteDoc("pro", "Green-1"), note("pro", "Pat Pro")));
    await assertFails(setDoc(noteDoc("pro", "Red-10"), note("pro", "Pat Pro")));
    await assertSucceeds(setDoc(noteDoc("pro"), note("pro", "Pat Pro", { description: "x".repeat(1000) })));
    await assertFails(setDoc(noteDoc("pro"), note("pro", "Pat Pro", { description: "x".repeat(1001) })));
    await assertFails(setDoc(noteDoc("pro"), note("pro", "Pat Pro", { description: 42 })));
    await assertFails(setDoc(noteDoc("pro"), note("pro", "Pat Pro", { par: 4 })));
    await assertFails(deleteDoc(noteDoc("pro")));
  });

  it("lets everyone with an account read them, but not someone still waiting for approval", async () => {
    await env.withSecurityRulesDisabled((context) =>
      setDoc(doc(context.firestore(), "holeNotes/Red-4"), note("pro", "Pat Pro")),
    );
    await assertSucceeds(getDoc(noteDoc("mia")));
    await assertSucceeds(getDoc(noteDoc("leo")));
    await assertFails(getDoc(noteDoc("new")));
  });
});
