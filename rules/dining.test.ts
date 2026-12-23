// Runs the real firestore.rules in the emulator: dinner reservations can't overbook a seating, and each booking or
// cancellation moves the seat count by exactly that party.
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import {
  collection,
  doc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Firestore,
} from "firebase/firestore";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";

let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-caddie-ratings-dining",
    firestore: { rules: readFileSync("firestore.rules", "utf8") },
  });
});

afterAll(() => env.cleanup());

const date = "2099-06-01";
const seating = `diningSeatings/${date}_1830`;

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, "users/pat"), { name: "Pat Golfer", email: "p@example.com", role: "member" });
    await setDoc(doc(db, "users/sam"), { name: "Sam Other", email: "s@example.com", role: "member" });
    await setDoc(doc(db, "users/chef"), { name: "Casey Clubhouse", email: "c@example.com", role: "dining" });
    await setDoc(doc(db, "users/ella"), {
      name: "Ella Hilton",
      email: "e@example.com",
      role: "caddie",
      caddieNumber: "B-38",
    });
    await setDoc(doc(db, "diningSettings/main"), {
      firstSeating: "17:00",
      lastSeating: "20:30",
      intervalMinutes: 30,
      maxGuestsPerSeating: 6,
      maxPartySize: 6,
      daysAhead: 30,
      closedDates: [],
    });
  });
});

const db = (uid: string) => env.authenticatedContext(uid).firestore();

/** A booking as the app makes it: the reservation and the seat count, together. */
function book(firestore: Firestore, id: string, partySize: number, guestsAfter: number, changes = {}) {
  const batch = writeBatch(firestore);
  batch.set(doc(firestore, "diningReservations", id), {
    memberUid: "pat",
    memberName: "Pat Golfer",
    date,
    time: "18:30",
    partySize,
    notes: "",
    status: "booked",
    memberUnseen: false,
    createdAt: serverTimestamp(),
    ...changes,
  });
  batch.set(doc(firestore, seating), { date, time: "18:30", guests: guestsAfter, lastReservationId: id });
  return batch.commit();
}

function cancel(firestore: Firestore, id: string, guestsAfter: number, by: "member" | "clubhouse") {
  const batch = writeBatch(firestore);
  batch.update(doc(firestore, "diningReservations", id), {
    status: "cancelled",
    cancelledBy: by,
    memberUnseen: by === "clubhouse",
  });
  batch.set(doc(firestore, seating), { date, time: "18:30", guests: guestsAfter, lastReservationId: id });
  return batch.commit();
}

describe("dinner reservations", () => {
  it("lets a member book, taking exactly their party's seats", async () => {
    await assertFails(book(db("pat"), "r1", 2, 1));
    await assertSucceeds(book(db("pat"), "r1", 2, 2));
  });

  it("won't let a booking go over the seating's capacity, or be made as someone else", async () => {
    await assertSucceeds(book(db("pat"), "r1", 4, 4));
    await assertFails(book(db("pat"), "r2", 4, 8));
    await assertFails(book(db("sam"), "r3", 2, 6));
    await assertFails(book(db("ella"), "r4", 2, 6, { memberUid: "ella", memberName: "Ella Hilton" }));
  });

  it("won't let anyone change the seat count on its own", async () => {
    await assertSucceeds(book(db("pat"), "r1", 2, 2));
    await assertFails(setDoc(doc(db("sam"), seating), { date, time: "18:30", guests: 0, lastReservationId: "nope" }));
  });

  it("gives the seats back when the member cancels, and lets the clubhouse cancel too", async () => {
    await assertSucceeds(book(db("pat"), "r1", 2, 2));
    await assertFails(cancel(db("sam"), "r1", 0, "member"));
    await assertFails(cancel(db("pat"), "r1", 2, "member"));
    await assertSucceeds(cancel(db("pat"), "r1", 0, "member"));
    await assertSucceeds(book(db("pat"), "r2", 3, 3));
    await assertSucceeds(cancel(db("chef"), "r2", 0, "clubhouse"));
  });

  it("lets only clubhouse staff change the settings", async () => {
    const settings = {
      firstSeating: "17:00",
      lastSeating: "21:00",
      intervalMinutes: 30,
      maxGuestsPerSeating: 30,
      maxPartySize: 8,
      daysAhead: 30,
      closedDates: [],
    };
    await assertSucceeds(setDoc(doc(db("chef"), "diningSettings/main"), settings));
    await assertFails(setDoc(doc(db("pat"), "diningSettings/main"), settings));
    await assertFails(setDoc(doc(db("chef"), "diningSettings/main"), { ...settings, intervalMinutes: 7 }));
    // A short dress code line is fine; a long one isn't (2026-12-06).
    await assertSucceeds(
      setDoc(doc(db("chef"), "diningSettings/main"), { ...settings, dressCode: "Jackets preferred" }),
    );
    await assertFails(setDoc(doc(db("chef"), "diningSettings/main"), { ...settings, dressCode: "x".repeat(61) }));
  });

  it("shows members only their own reservations, and clubhouse staff all of them", async () => {
    await assertSucceeds(book(db("pat"), "r1", 2, 2));
    const reservations = (uid: string) => collection(db(uid), "diningReservations");
    await assertSucceeds(getDocs(query(reservations("pat"), where("memberUid", "==", "pat"))));
    await assertFails(getDocs(query(reservations("sam"), where("memberUid", "==", "pat"))));
    await assertSucceeds(getDocs(query(reservations("chef"), where("date", ">=", date))));
    await assertFails(getDocs(reservations("ella")));
  });
});

describe("problems found in the 2026-11-30 review", () => {
  it("won't let anyone reset a seating's guest count without a booking or cancellation", async () => {
    await assertSucceeds(book(db("pat"), "r1", 4, 4));
    // Pointing at their own existing reservation, a member tries to empty the seating.
    await assertFails(setDoc(doc(db("pat"), seating), { date, time: "18:30", guests: 0, lastReservationId: "r1" }));
    // Or to fill it, blocking the night.
    await assertFails(setDoc(doc(db("pat"), seating), { date, time: "18:30", guests: 6, lastReservationId: "r1" }));
  });

  it("still lets a member cancel after staff lower the capacity below what's booked", async () => {
    await assertSucceeds(book(db("pat"), "r1", 2, 2));
    await env.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), seating), { date, time: "18:30", guests: 6, lastReservationId: "r1" });
      await setDoc(doc(context.firestore(), "diningSettings/main"), {
        firstSeating: "17:00",
        lastSeating: "20:30",
        intervalMinutes: 30,
        maxGuestsPerSeating: 3,
        maxPartySize: 3,
        daysAhead: 30,
        closedDates: [],
      });
    });
    await assertSucceeds(cancel(db("pat"), "r1", 4, "member"));
  });

  it("refuses a booking on a closed night, or larger than the largest party", async () => {
    await env.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "diningSettings/main"), {
        firstSeating: "17:00",
        lastSeating: "20:30",
        intervalMinutes: 30,
        maxGuestsPerSeating: 20,
        maxPartySize: 4,
        daysAhead: 30,
        closedDates: [date],
      });
    });
    await assertFails(book(db("pat"), "r1", 2, 2));
    await env.withSecurityRulesDisabled(async (context) => {
      await updateDoc(doc(context.firestore(), "diningSettings/main"), { closedDates: [] });
    });
    await assertFails(book(db("pat"), "r2", 5, 5));
    await assertSucceeds(book(db("pat"), "r3", 4, 4));
  });
});
