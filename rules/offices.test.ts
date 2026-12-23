// Runs the real firestore.rules in the emulator: who approves whom (Leo, 2026-12-06: the caddie master takes care of
// the caddies, the membership office approves members, and the Club manager runs the rest of the club's staff), and
// what Club staff can do with their duties.
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import { collection, doc, getDocs, setDoc, updateDoc } from "firebase/firestore";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";

let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-caddie-ratings-offices",
    firestore: { rules: readFileSync("firestore.rules", "utf8") },
  });
});

afterAll(() => env.cleanup());

const person = (name: string, role: string, extra: Record<string, unknown> = {}) => ({
  name,
  email: `${name.split(" ")[0].toLowerCase()}@example.com`,
  role,
  ...extra,
});

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, "users/cm"), person("Morgan Master", "master"));
    await setDoc(doc(db, "users/gm"), person("Gina Manager", "manager"));
    await setDoc(doc(db, "users/office"), person("Mo Office", "staff", { duties: ["membership"] }));
    await setDoc(doc(db, "users/jo"), person("Jo Staff", "staff", { duties: ["halfway"] }));
    await setDoc(doc(db, "users/old"), person("Hal Old", "halfway"));
    await setDoc(doc(db, "users/newCaddie"), person("Ella Hilton", "pending", { signedUpAs: "caddie" }));
    await setDoc(doc(db, "users/newMember"), person("Gail Golfer", "pending", { signedUpAs: "member" }));
    await setDoc(doc(db, "users/newStaff"), person("Sam Staff", "pending", { signedUpAs: "staff" }));
    await setDoc(doc(db, "halfwayMenu/dog"), { name: "Hot Dog", price: 450, available: true });
  });
});

const db = (uid: string) => env.authenticatedContext(uid).firestore();
const user = (as: string, uid: string) => doc(db(as), `users/${uid}`);

describe("who approves whom", () => {
  it("lets the caddie master approve caddies, and nobody else", async () => {
    await assertSucceeds(updateDoc(user("cm", "newCaddie"), { role: "rat" }));
    await assertFails(updateDoc(user("cm", "newMember"), { role: "member" }));
    await assertFails(updateDoc(user("cm", "newStaff"), { role: "staff", duties: ["halfway"] }));
    await assertFails(updateDoc(user("cm", "jo"), { role: "declined" }));
  });

  it("lets the membership office approve members, and nobody else", async () => {
    await assertSucceeds(updateDoc(user("office", "newMember"), { role: "member" }));
    await assertFails(updateDoc(user("office", "newCaddie"), { role: "caddie", caddieNumber: "B-38" }));
    await assertFails(updateDoc(user("office", "newStaff"), { role: "staff" }));
    // A member can't be made anything but a member.
    await assertFails(updateDoc(user("office", "newMember"), { role: "master" }));
    // Staff without the membership duty can't.
    await assertFails(updateDoc(user("jo", "newMember"), { role: "member" }));
  });

  it("lets the Club manager approve staff with duties, and make pros and caddie masters", async () => {
    await assertSucceeds(updateDoc(user("gm", "newStaff"), { role: "staff", duties: ["halfway", "proshop"] }));
    await assertSucceeds(updateDoc(user("gm", "jo"), { role: "pro" }));
    await assertSucceeds(updateDoc(user("gm", "old"), { role: "master" }));
    await assertFails(updateDoc(user("gm", "newMember"), { role: "member" }));
    await assertFails(updateDoc(user("gm", "newCaddie"), { role: "caddie", caddieNumber: "B-38" }));
    await assertFails(updateDoc(user("gm", "newStaff"), { role: "staff", duties: ["everything"] }));
    // Never their own account, so the club keeps its manager.
    await assertFails(updateDoc(user("gm", "gm"), { role: "staff" }));
  });

  it("lets only the offices read the list of accounts", async () => {
    await assertSucceeds(getDocs(collection(db("gm"), "users")));
    await assertSucceeds(getDocs(collection(db("office"), "users")));
    await assertSucceeds(getDocs(collection(db("cm"), "users")));
    await assertFails(getDocs(collection(db("jo"), "users")));
  });

  it("lets someone sign up as club staff", async () => {
    await env.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "users/fresh"), person("Fresh Face", "pending"));
    });
    await assertSucceeds(updateDoc(user("fresh", "fresh"), { signedUpAs: "staff" }));
  });
});

describe("club staff duties", () => {
  const item = { name: "Pretzel", price: 300, available: true };

  it("lets staff do their duties, and only theirs; older one-job roles keep working", async () => {
    await assertSucceeds(setDoc(doc(db("jo"), "halfwayMenu/pretzel"), item));
    await assertSucceeds(setDoc(doc(db("old"), "halfwayMenu/chips"), item));
    await assertFails(setDoc(doc(db("office"), "halfwayMenu/x"), item));
    await assertFails(setDoc(doc(db("jo"), "shopCategories/x"), { name: "Hats", position: 0, picture: "hat" }));
  });

  it("lets every kind of staff read the roster, like everyone else", async () => {
    await assertSucceeds(getDocs(collection(db("jo"), "caddies")));
    await assertSucceeds(getDocs(collection(db("gm"), "caddies")));
  });
});
