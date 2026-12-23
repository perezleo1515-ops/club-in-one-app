// Runs the real firestore.rules in the emulator: what a waiting account may say about itself at sign-up.
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import { doc, setDoc, updateDoc } from "firebase/firestore";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";

let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-caddie-ratings-signup",
    firestore: { rules: readFileSync("firestore.rules", "utf8") },
  });
});

afterAll(() => env.cleanup());

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "users/ella"), {
      name: "Ella Hilton",
      email: "e@example.com",
      role: "pending",
    });
  });
});

const me = () => doc(env.authenticatedContext("ella").firestore(), "users/ella");
const caddieAnswer = { signedUpAs: "caddie", graduationYear: 2028, returningCaddie: true };

describe("returning caddie's number at sign-up", () => {
  it("saves a number in standard form", async () => {
    await assertSucceeds(updateDoc(me(), { ...caddieAnswer, previousNumber: "A-60" }));
  });

  it("refuses anything that isn't a caddie number", async () => {
    await assertFails(updateDoc(me(), { ...caddieAnswer, previousNumber: "a60" }));
    await assertFails(updateDoc(me(), { ...caddieAnswer, previousNumber: "Ella's number" }));
  });

  it("can't be used to give yourself a caddie number directly", async () => {
    await assertFails(updateDoc(me(), { ...caddieAnswer, caddieNumber: "A-60" }));
  });
});
