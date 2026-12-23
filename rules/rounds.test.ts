// Runs the real firestore.rules in the emulator: members save and read only their own scorecard rounds.
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import { collection, doc, getDocs, query, setDoc, where } from "firebase/firestore";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";

let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-caddie-ratings-rounds",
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
    await setDoc(doc(db, "users/ella"), {
      name: "Ella Hilton",
      email: "e@example.com",
      role: "caddie",
      caddieNumber: "B-38",
    });
  });
});

const db = (uid: string) => env.authenticatedContext(uid).firestore();
const round = (memberUid: string, changes: Record<string, unknown> = {}) => ({
  memberUid,
  date: "2099-06-01",
  nines: ["Blue", "White"],
  players: [
    { name: "Pat Golfer", scores: [4, 5, null] },
    { name: "Sam Friend", scores: [5, 5, 6] },
  ],
  startedAt: "2099-06-01T12:00:00.000Z",
  finishedAt: "2099-06-01T16:00:00.000Z",
  ...changes,
});

describe("rounds", () => {
  it("lets a member save their own round, and save it again after a dead zone", async () => {
    await assertSucceeds(setDoc(doc(db("pat"), "rounds/r1"), round("pat")));
    await assertSucceeds(setDoc(doc(db("pat"), "rounds/r1"), round("pat")));
  });

  it("refuses a round saved as someone else, over someone else's, or by a caddie", async () => {
    await assertFails(setDoc(doc(db("pat"), "rounds/r1"), round("sam")));
    await assertSucceeds(setDoc(doc(db("sam"), "rounds/r2"), round("sam")));
    await assertFails(setDoc(doc(db("pat"), "rounds/r2"), round("pat")));
    await assertFails(setDoc(doc(db("ella"), "rounds/r3"), round("ella")));
  });

  it("refuses a nine that doesn't exist, or more than four players", async () => {
    await assertFails(setDoc(doc(db("pat"), "rounds/r1"), round("pat", { nines: ["Green"] })));
    const five = Array.from({ length: 5 }, (_, i) => ({ name: `P${i}`, scores: [] }));
    await assertFails(setDoc(doc(db("pat"), "rounds/r1"), round("pat", { players: five })));
  });

  it("shows each member only their own rounds", async () => {
    await env.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "rounds/r1"), round("pat"));
    });
    await assertSucceeds(getDocs(query(collection(db("pat"), "rounds"), where("memberUid", "==", "pat"))));
    await assertFails(getDocs(query(collection(db("sam"), "rounds"), where("memberUid", "==", "pat"))));
    await assertFails(getDocs(collection(db("sam"), "rounds")));
  });

  it("saves a round with a match, and with each player's tees, but refuses a broken match (2026-11-30)", async () => {
    const save = (changes: Record<string, unknown>) => setDoc(doc(db("pat"), "rounds/r3"), round("pat", changes));
    const players = [
      { name: "Pat Golfer", scores: [4, 5, null], tee: "Blue", card: "men" },
      { name: "Sam Friend", scores: [5, 5, 6], tee: "Gold", card: "ladies" },
    ];
    await assertSucceeds(save({ players, match: { opponent: 1, handicaps: [8, 14] } }));
    await assertFails(save({ match: { opponent: 2, handicaps: [8, 14] } })); // only two players
    await assertFails(save({ match: { opponent: 0, handicaps: [8, 14] } })); // can't play yourself
    await assertFails(save({ match: { opponent: 1, handicaps: [8, 55] } }));
    await assertSucceeds(save({ match: { opponent: 1, handicaps: [-2, 10] } })); // a plus 2 against a 10
    await assertFails(save({ match: { opponent: 1, handicaps: [-11, 10] } }));
    await assertFails(save({ match: { opponent: 1, handicaps: [8] } }));
    await assertFails(save({ match: { opponent: 1, handicaps: [8, 14], stakes: 5 } }));
    // Best ball: a foursome, the member's partner, and four handicaps.
    const foursome = [...players, { name: "Lee Third", scores: [4, 4, 4] }, { name: "Kim Fourth", scores: [5, 5, 5] }];
    await assertSucceeds(save({ players: foursome, match: { partner: 2, handicaps: [8, 14, -2, 20] } }));
    await assertFails(save({ match: { partner: 1, handicaps: [8, 14] } })); // best ball needs four players
    await assertFails(save({ players: foursome, match: { partner: 2, handicaps: [8, 14, 20] } }));
    await assertFails(save({ players: foursome, match: { partner: 4, handicaps: [8, 14, 2, 20] } }));
    await assertFails(save({ players: foursome, match: { partner: 2, opponent: 1, handicaps: [8, 14, 2, 20] } }));
    // 5-point Scotch: a foursome, the member's partner, and per-hole closest and presses; never with a match.
    const scotch = { partner: 2, closest: [0, null, 1], presses: [false, true, false] };
    await assertSucceeds(save({ players: foursome, scotch }));
    await assertFails(save({ scotch })); // needs four players
    await assertFails(save({ players: foursome, scotch: { ...scotch, partner: 0 } }));
    await assertFails(save({ players: foursome, scotch: { partner: 2, closest: [] } }));
    await assertFails(save({ players: foursome, scotch, match: { partner: 2, handicaps: [8, 14, 2, 20] } }));
    // Skins: everyone plays, never with another game.
    await assertSucceeds(save({ skins: true }));
    await assertFails(save({ skins: "yes" }));
    await assertFails(save({ skins: true, match: { opponent: 1, handicaps: [8, 14] } }));
    await assertFails(save({ skins: true, players: [players[0]] }));
    // Nassau: a match played as front, back, and overall; needs 18 holes (two nines).
    await assertSucceeds(save({ match: { opponent: 1, handicaps: [8, 14], nassau: true } }));
    await assertFails(save({ nines: ["Blue"], match: { opponent: 1, handicaps: [8, 14], nassau: true } }));
    await assertFails(save({ match: { opponent: 1, handicaps: [8, 14], nassau: "yes" } }));
    // Stableford: one handicap per player; a round has one game at most.
    await assertSucceeds(save({ stableford: { handicaps: [8, -2] } }));
    await assertFails(save({ stableford: { handicaps: [8] } })); // two players, one handicap
    await assertFails(save({ stableford: { handicaps: [8, 60] } }));
    await assertFails(save({ stableford: { handicaps: [8, 14] }, skins: true }));
    // The pace tracker's hole times stay on the phone; a round carrying them is refused.
    await assertFails(save({ holeFinishedAt: ["2099-06-01T12:13:00.000Z"] }));
  });
});
