// Runs the real firestore.rules in the emulator: only the caddie master ends a season, the season moves on by exactly
// one, the roster can only be rewritten in that same step, and a full-size roster fits in it.
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import { doc, serverTimestamp, setDoc, updateDoc, writeBatch, type Firestore } from "firebase/firestore";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import { SAMPLE_ROSTER } from "../src/roster";
import { planEndOfSeason, type EndOfSeasonPlan } from "../src/season";

let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-caddie-ratings-season",
    firestore: { rules: readFileSync("firestore.rules", "utf8") },
  });
});

afterAll(() => env.cleanup());

const caddieAccounts = SAMPLE_ROSTER.slice(0, 60).map((caddie, index) => ({
  uid: `caddie${index}`,
  name: caddie.name,
  email: `c${index}@example.com`,
  role: "caddie" as const,
  caddieNumber: caddie.number,
}));

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, "users/leo"), { name: "Leo Perez", email: "l@example.com", role: "master" });
    await setDoc(doc(db, "users/pat"), { name: "Pat Golfer", email: "p@example.com", role: "member", favorites: [] });
    for (const account of caddieAccounts) {
      const { uid, ...data } = account;
      await setDoc(doc(db, "users", uid), data);
    }
    for (const caddie of SAMPLE_ROSTER) {
      await setDoc(doc(db, "caddies", caddie.number), { name: caddie.name });
    }
  });
});

const db = (uid: string) => env.authenticatedContext(uid).firestore();

/** Ending the season the way the app does it: everything in one step. */
function endSeason(firestore: Firestore, plan: EndOfSeasonPlan, number: number) {
  const batch = writeBatch(firestore);
  batch.set(doc(firestore, "seasonInfo/current"), { number, startedAt: serverTimestamp() });
  batch.set(doc(firestore, "seasons", String(number)), {
    startedAt: serverTimestamp(),
    endedByUid: "leo",
    renumbering: plan.renumbering,
    previousRoster: SAMPLE_ROSTER.map((caddie) => ({ number: caddie.number, name: caddie.name })),
  });
  for (const caddie of plan.caddies) {
    batch.set(doc(firestore, "caddies", caddie.number), {
      name: caddie.name,
      addedAt: serverTimestamp(),
      season: number,
      ...(caddie.secondYearB && { secondYearB: true }),
    });
  }
  for (const retired of plan.retiredNumbers) {
    batch.set(doc(firestore, "caddies", retired), {
      name: "Retired",
      removed: true,
      addedAt: serverTimestamp(),
      season: number,
    });
  }
  for (const change of plan.accountChanges) {
    batch.update(doc(firestore, "users", change.uid), {
      role: change.role,
      ...(change.caddieNumber && { caddieNumber: change.caddieNumber }),
    });
  }
  return batch.commit();
}

const plan = planEndOfSeason(SAMPLE_ROSTER, [], caddieAccounts, new Date(2026, 10, 30));

describe("ending the season", () => {
  it("lets the caddie master end it in one step, with the full sample roster and 60 caddie accounts", async () => {
    await assertSucceeds(endSeason(db("leo"), plan, 1));
  });

  it("refuses anyone but the caddie master, and skipping a season number", async () => {
    await assertFails(endSeason(db("pat"), plan, 1));
    await assertFails(endSeason(db("leo"), plan, 2));
  });

  it("won't let the roster be rewritten except while ending a season", async () => {
    await assertFails(
      setDoc(doc(db("leo"), "caddies/B-1"), { name: "Someone New", addedAt: serverTimestamp(), season: 1 }),
    );
  });

  it("lets a member save favorites with the season they belong to", async () => {
    await assertSucceeds(updateDoc(doc(db("pat"), "users/pat"), { favorites: ["A-1"], favoritesSeason: 1 }));
  });
});
