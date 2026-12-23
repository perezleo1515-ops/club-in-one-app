// Runs the real firestore.rules in the emulator: a caddie request goes to the caddie first, then the caddie master,
// each step tells exactly the right people, and a confirmed caddie is booked for that day.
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
    projectId: "demo-caddie-ratings",
    firestore: { rules: readFileSync("firestore.rules", "utf8") },
  });
});

afterAll(() => env.cleanup());

const day = "2099-06-01";
const waiting = {
  memberUid: "pat",
  memberName: "Pat Golfer",
  caddieKey: "B-38",
  caddieName: "Ella Hilton",
  date: day,
  time: "09:00",
  status: "waitingForCaddie",
  unseenBy: [],
};
const newRequest = (changes: Record<string, unknown> = {}) => ({
  ...waiting,
  createdAt: serverTimestamp(),
  ...changes,
});

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, "users/pat"), { name: "Pat Golfer", email: "pat@example.com", role: "member" });
    await setDoc(doc(db, "users/sam"), { name: "Sam Other", email: "sam@example.com", role: "member" });
    await setDoc(doc(db, "users/ella"), {
      name: "Ella Hilton",
      email: "e@example.com",
      role: "caddie",
      caddieNumber: "B-38",
    });
    await setDoc(doc(db, "users/joe"), {
      name: "Joe Caddie",
      email: "j@example.com",
      role: "caddie",
      caddieNumber: "B-12",
    });
    await setDoc(doc(db, "users/will"), { name: "Will Galloway", email: "w@example.com", role: "rat" });
    await setDoc(doc(db, "users/leo"), { name: "Leo Perez", email: "l@example.com", role: "master" });
    await setDoc(doc(db, "caddies/B-38"), { name: "Ella Hilton", hasAccount: true });
    await setDoc(doc(db, "caddies/B-12"), { name: "Joe Caddie" }); // no account flag yet
    await setDoc(doc(db, "caddies/B-40"), { name: "Gone Caddie", removed: true });
    await setDoc(doc(db, "rats/will"), { name: "Will Galloway", hasAccount: true });
    await setDoc(doc(db, "rats/named1"), { name: "Sargon Abbott" });
  });
});

const as = (uid: string) => env.authenticatedContext(uid).firestore();

/** Puts requests in the database as if they had already reached a status. */
async function seed(requests: Record<string, Record<string, unknown>>, booking?: string) {
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    for (const [id, changes] of Object.entries(requests)) {
      await setDoc(doc(db, "requests", id), { ...waiting, createdAt: new Date(), ...changes });
    }
    if (booking) {
      await setDoc(doc(db, "bookings", `B-38_${day}`), { requestId: booking });
    }
  });
}

/** The caddie master's confirmation: the request and the booking, together. */
function confirm(db: Firestore, requestId: string, withBooking = true) {
  const batch = writeBatch(db);
  batch.update(doc(db, "requests", requestId), { status: "confirmed", unseenBy: ["member", "caddie"] });
  if (withBooking) {
    batch.set(doc(db, "bookings", `B-38_${day}`), { requestId });
  }
  return batch.commit();
}

describe("creating a request", () => {
  it("lets a member ask under their own name", async () => {
    await assertSucceeds(setDoc(doc(as("pat"), "requests/new"), newRequest()));
  });

  it("refuses a request under someone else's name, for a removed caddie, or from a caddie", async () => {
    await assertFails(setDoc(doc(as("sam"), "requests/a"), newRequest()));
    await assertFails(
      setDoc(doc(as("pat"), "requests/b"), newRequest({ caddieKey: "B-40", caddieName: "Gone Caddie" })),
    );
    await assertFails(
      setDoc(doc(as("ella"), "requests/c"), newRequest({ memberUid: "ella", memberName: "Ella Hilton" })),
    );
    await assertFails(setDoc(doc(as("pat"), "requests/d"), newRequest({ status: "confirmed" })));
    await assertFails(setDoc(doc(as("pat"), "requests/e"), newRequest({ caddieName: "Someone Else" })));
  });

  it("lets a member request a caddie or Rat with an account, but not one who hasn't signed up", async () => {
    await assertFails(
      setDoc(doc(as("pat"), "requests/a"), newRequest({ caddieKey: "B-12", caddieName: "Joe Caddie" })),
    );
    await assertFails(
      setDoc(
        doc(as("pat"), "requests/b"),
        newRequest({ caddieKey: "B-12", caddieName: "Joe Caddie", status: "waitingForMaster" }),
      ),
    );
    const will = { caddieKey: "rat:will", ratId: "will", caddieName: "Will Galloway" };
    await assertSucceeds(setDoc(doc(as("pat"), "requests/c"), newRequest(will)));
    const sargon = { caddieKey: "rat:named1", ratId: "named1", caddieName: "Sargon Abbott" };
    await assertFails(setDoc(doc(as("pat"), "requests/d"), newRequest(sargon)));
    await assertFails(setDoc(doc(as("pat"), "requests/e"), newRequest({ ...will, caddieKey: "B-38" })));
  });

  it("refuses a request for a caddie who's already booked that day", async () => {
    await seed({ r1: { memberUid: "sam", memberName: "Sam Other", status: "confirmed" } }, "r1");
    await assertFails(setDoc(doc(as("pat"), "requests/new"), newRequest()));
    await assertSucceeds(setDoc(doc(as("pat"), "requests/other-day"), newRequest({ date: "2099-06-02" })));
  });
});

describe("answering in order", () => {
  it("won't let the caddie master approve before the caddie accepts", async () => {
    await seed({ r1: {} });
    await assertFails(confirm(as("leo"), "r1"));
  });

  it("lets only the requested caddie accept, without telling anyone yet", async () => {
    await seed({ r1: {} });
    await assertFails(updateDoc(doc(as("joe"), "requests/r1"), { status: "waitingForMaster" }));
    await assertFails(updateDoc(doc(as("ella"), "requests/r1"), { status: "waitingForMaster", unseenBy: ["member"] }));
    await assertSucceeds(updateDoc(doc(as("ella"), "requests/r1"), { status: "waitingForMaster" }));
  });

  it("lets a Rat with an account answer their own requests", async () => {
    await seed({ r1: { caddieKey: "rat:will", ratId: "will", caddieName: "Will Galloway" } });
    await assertFails(updateDoc(doc(as("ella"), "requests/r1"), { status: "waitingForMaster" }));
    await assertSucceeds(updateDoc(doc(as("will"), "requests/r1"), { status: "waitingForMaster" }));
  });

  it("tells the member when the caddie declines", async () => {
    await seed({ r1: {} });
    await assertFails(updateDoc(doc(as("ella"), "requests/r1"), { status: "declined", declinedBy: "caddie" }));
    await assertSucceeds(
      updateDoc(doc(as("ella"), "requests/r1"), { status: "declined", declinedBy: "caddie", unseenBy: ["member"] }),
    );
  });

  it("confirms only together with a booking, telling the member and caddie", async () => {
    await seed({ r1: { status: "waitingForMaster" } });
    await assertFails(confirm(as("leo"), "r1", false));
    await assertFails(updateDoc(doc(as("leo"), "requests/r1"), { status: "confirmed" }));
    await assertSucceeds(confirm(as("leo"), "r1"));
  });

  it("makes a member's cancellation tell the caddie and caddie master once the caddie accepted", async () => {
    await seed({ r1: { status: "waitingForMaster" } });
    await assertFails(updateDoc(doc(as("pat"), "requests/r1"), { status: "cancelled" }));
    await assertFails(
      updateDoc(doc(as("sam"), "requests/r1"), { status: "cancelled", unseenBy: ["caddie", "master"] }),
    );
    await assertSucceeds(
      updateDoc(doc(as("pat"), "requests/r1"), { status: "cancelled", unseenBy: ["caddie", "master"] }),
    );
  });

  it("lets a member cancel quietly before the caddie answers", async () => {
    await seed({ r1: {} });
    await assertSucceeds(updateDoc(doc(as("pat"), "requests/r1"), { status: "cancelled" }));
  });
});

describe("bookings", () => {
  it("lets the caddie master decline the caddie's other requests that day once booked, and only then", async () => {
    await seed({
      r1: { status: "waitingForMaster" },
      r2: { memberUid: "sam", memberName: "Sam Other" },
    });
    const declineR2 = { status: "declined", declinedBy: "booked", unseenBy: ["member"] };
    await assertFails(updateDoc(doc(as("leo"), "requests/r2"), declineR2));
    const db = as("leo");
    const batch = writeBatch(db);
    batch.update(doc(db, "requests/r1"), { status: "confirmed", unseenBy: ["member", "caddie"] });
    batch.set(doc(db, `bookings/B-38_${day}`), { requestId: "r1" });
    batch.update(doc(db, "requests/r2"), declineR2);
    await assertSucceeds(batch.commit());
  });

  it("won't let a booked caddie accept another request that day", async () => {
    await seed({ r1: { status: "confirmed", memberUid: "sam", memberName: "Sam Other" }, r2: {} }, "r1");
    await assertFails(updateDoc(doc(as("ella"), "requests/r2"), { status: "waitingForMaster" }));
  });

  it("frees the caddie when the member cancels a confirmed request, and only that member can", async () => {
    await seed({ r1: { status: "confirmed" } }, "r1");
    const cancel = (db: Firestore, withBooking = true) => {
      const batch = writeBatch(db);
      batch.update(doc(db, "requests/r1"), { status: "cancelled", unseenBy: ["caddie", "master"] });
      if (withBooking) {
        batch.delete(doc(db, `bookings/B-38_${day}`));
      }
      return batch.commit();
    };
    await assertFails(cancel(as("pat"), false));
    await assertFails(cancel(as("sam")));
    await assertSucceeds(cancel(as("pat")));
  });
});

describe("notifications and reading", () => {
  it("lets each side clear only their own notification", async () => {
    await seed({ r1: { status: "confirmed", unseenBy: ["member", "caddie"] } });
    await assertFails(updateDoc(doc(as("pat"), "requests/r1"), { unseenBy: [] }));
    await assertSucceeds(updateDoc(doc(as("pat"), "requests/r1"), { unseenBy: ["caddie"] }));
    await assertSucceeds(updateDoc(doc(as("ella"), "requests/r1"), { unseenBy: [] }));
  });

  it("allows the app's queries, and nobody reads other people's requests", async () => {
    await seed({ r1: {} });
    const requests = (uid: string) => collection(as(uid), "requests");
    await assertSucceeds(getDocs(query(requests("ella"), where("caddieKey", "==", "B-38"))));
    await assertSucceeds(getDocs(query(requests("will"), where("ratId", "==", "will"))));
    await assertSucceeds(getDocs(query(requests("pat"), where("memberUid", "==", "pat"))));
    await assertSucceeds(getDocs(query(requests("leo"), where("date", ">=", "2026-01-01"))));
    await assertFails(getDocs(requests("joe")));
    await assertFails(getDocs(query(requests("joe"), where("caddieKey", "==", "B-38"))));
    await assertFails(getDocs(query(requests("sam"), where("memberUid", "==", "pat"))));
  });

  it("lets the caddie master set 'has an account' flags, and members read Rats", async () => {
    await assertSucceeds(updateDoc(doc(as("leo"), "caddies/B-12"), { hasAccount: true }));
    await assertSucceeds(updateDoc(doc(as("leo"), "rats/named1"), { hasAccount: false }));
    await assertFails(updateDoc(doc(as("ella"), "caddies/B-38"), { hasAccount: false }));
    await assertSucceeds(getDocs(collection(as("pat"), "rats")));
  });
});

describe("problems found in the 2026-11-30 review", () => {
  it("won't let a caddie answer a request made before the season they got their number in", async () => {
    await seed({ r1: { createdAt: new Date("2026-06-01T12:00:00Z") } });
    await env.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "seasonInfo/current"), {
        number: 1,
        startedAt: new Date("2026-11-30T12:00:00Z"),
      });
    });
    // Ella has B-38 this season; the request was made for last season's B-38.
    await assertFails(updateDoc(doc(as("ella"), "requests/r1"), { status: "waitingForMaster" }));
  });
});
