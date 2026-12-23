// Runs the real firestore.rules in the emulator: a tee time can only be taken once, members see their own groups but
// nobody else's names, and only the golf pro blocks times or changes the tee sheet.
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
  where,
  writeBatch,
  type Firestore,
} from "firebase/firestore";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";

let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-caddie-ratings-tee-times",
    firestore: { rules: readFileSync("firestore.rules", "utf8") },
  });
});

afterAll(() => env.cleanup());

const date = "2099-06-01";
const slot = `teeSlots/${date}_0910`;

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, "users/pat"), { name: "Pat Golfer", email: "p@example.com", role: "member" });
    await setDoc(doc(db, "users/lee"), { name: "Lee Smith", email: "l@example.com", role: "member" });
    await setDoc(doc(db, "users/kim"), { name: "Kim Park", email: "k@example.com", role: "member" });
    await setDoc(doc(db, "users/pete"), { name: "Pro Pete", email: "pro@example.com", role: "pro" });
    await setDoc(doc(db, "users/ella"), { name: "Ella Hilton", email: "e@example.com", role: "caddie" });
    await setDoc(doc(db, "users/office"), {
      name: "Morgan Office",
      email: "o@example.com",
      role: "staff",
      duties: ["membership"],
    });
  });
});

const db = (uid: string) => env.authenticatedContext(uid).firestore();

/** A booking as the app makes it: the group and its time on the sheet, together. */
function book(firestore: Firestore, id: string, as = { uid: "pat", name: "Pat Golfer" }, changes = {}) {
  const batch = writeBatch(firestore);
  batch.set(doc(firestore, "teeTimes", id), {
    date,
    time: "09:10",
    bookedByUid: as.uid,
    bookedByName: as.name,
    players: [
      { name: as.name, uid: as.uid },
      { name: "Lee Smith", uid: "lee" },
      { name: "Sam Guest", uid: null },
    ],
    playerUids: [as.uid, "lee"],
    createdAt: serverTimestamp(),
    ...changes,
  });
  batch.set(doc(firestore, slot), { date, time: "09:10", teeTimeId: id });
  return batch.commit();
}

function cancel(firestore: Firestore, id: string) {
  const batch = writeBatch(firestore);
  batch.delete(doc(firestore, "teeTimes", id));
  batch.delete(doc(firestore, slot));
  return batch.commit();
}

describe("tee time rules", () => {
  it("lets a member book an open time under their own name", async () => {
    await assertSucceeds(book(db("pat"), "t1"));
  });

  it("refuses a time someone already has, or one the pro blocked", async () => {
    await book(db("pat"), "t1");
    await assertFails(book(db("kim"), "t2", { uid: "kim", name: "Kim Park" }));
    await assertFails(setDoc(doc(db("kim"), slot), { date, time: "09:10", teeTimeId: "t2" }));
    await assertSucceeds(setDoc(doc(db("pete"), `teeSlots/${date}_0800`), { date, time: "08:00", blocked: "Event" }));
    const kim = db("kim");
    const batch = writeBatch(kim);
    batch.set(doc(kim, "teeTimes", "t3"), {
      date,
      time: "08:00",
      bookedByUid: "kim",
      bookedByName: "Kim Park",
      players: [{ name: "Kim Park", uid: "kim" }],
      playerUids: ["kim"],
      createdAt: serverTimestamp(),
    });
    batch.set(doc(kim, `teeSlots/${date}_0800`), {
      date,
      time: "08:00",
      teeTimeId: "t3",
    });
    await assertFails(batch.commit());
  });

  it("refuses a booking in someone else's name, a group over four, or a group without its time", async () => {
    await assertFails(book(db("kim"), "t1"));
    const five = [1, 2, 3, 4].map((n) => ({ name: `Guest ${n}`, uid: null }));
    await assertFails(book(db("pat"), "t1", undefined, { players: [{ name: "Pat Golfer", uid: "pat" }, ...five] }));
    await assertFails(
      setDoc(doc(db("pat"), "teeTimes/t1"), {
        date,
        time: "09:10",
        bookedByUid: "pat",
        bookedByName: "Pat Golfer",
        players: [{ name: "Pat Golfer", uid: "pat" }],
        playerUids: ["pat"],
        createdAt: serverTimestamp(),
      }),
    );
    await assertFails(book(db("ella"), "t1", { uid: "ella", name: "Ella Hilton" }));
  });

  it("shows a group to its players and the pro, and the sheet to members without names", async () => {
    await book(db("pat"), "t1");
    await assertSucceeds(getDoc(doc(db("pat"), "teeTimes/t1")));
    await assertSucceeds(
      getDocs(query(collection(db("lee"), "teeTimes"), where("playerUids", "array-contains", "lee"))),
    );
    await assertSucceeds(getDocs(query(collection(db("pete"), "teeTimes"), where("date", "==", date))));
    await assertFails(getDoc(doc(db("kim"), "teeTimes/t1")));
    await assertFails(getDocs(query(collection(db("kim"), "teeTimes"), where("date", "==", date))));
    await assertSucceeds(getDocs(query(collection(db("kim"), "teeSlots"), where("date", "==", date))));
    await assertFails(getDocs(query(collection(db("ella"), "teeSlots"), where("date", "==", date))));
  });

  it("lets the member who booked, or the pro, cancel, opening the time; not a partner", async () => {
    await book(db("pat"), "t1");
    await assertFails(cancel(db("lee"), "t1"));
    await assertFails(deleteDoc(doc(db("pat"), slot)));
    await assertSucceeds(cancel(db("pat"), "t1"));
    await book(db("pat"), "t2");
    await assertSucceeds(cancel(db("pete"), "t2"));
    await assertSucceeds(book(db("kim"), "t3", { uid: "kim", name: "Kim Park" }));
  });

  it("lets only the pro block times, unblock them, and change the tee sheet's settings", async () => {
    const block = { date, time: "08:00", blocked: "Member-guest" };
    await assertFails(setDoc(doc(db("pat"), `teeSlots/${date}_0800`), block));
    await assertSucceeds(setDoc(doc(db("pete"), `teeSlots/${date}_0800`), block));
    await assertFails(deleteDoc(doc(db("pat"), `teeSlots/${date}_0800`)));
    await assertSucceeds(deleteDoc(doc(db("pete"), `teeSlots/${date}_0800`)));
    const settings = { firstTime: "06:30", lastTime: "16:00", intervalMinutes: 8, daysAhead: 7 };
    await assertFails(setDoc(doc(db("pat"), "teeSheetSettings/main"), settings));
    await assertSucceeds(setDoc(doc(db("pete"), "teeSheetSettings/main"), settings));
    await assertFails(setDoc(doc(db("pete"), "teeSheetSettings/main"), { ...settings, intervalMinutes: 3 }));
  });

  it("lets each member list only themselves for partners, and the membership office take a member off", async () => {
    await assertSucceeds(setDoc(doc(db("pat"), "memberDirectory/pat"), { name: "Pat Golfer" }));
    await assertFails(setDoc(doc(db("pat"), "memberDirectory/kim"), { name: "Kim Park" }));
    await assertFails(setDoc(doc(db("pat"), "memberDirectory/pat"), { name: "Someone Else" }));
    await assertFails(setDoc(doc(db("ella"), "memberDirectory/ella"), { name: "Ella Hilton" }));
    await assertSucceeds(getDocs(collection(db("kim"), "memberDirectory")));
    await assertFails(getDocs(collection(db("ella"), "memberDirectory")));
    await assertFails(deleteDoc(doc(db("kim"), "memberDirectory/pat")));
    await assertSucceeds(deleteDoc(doc(db("office"), "memberDirectory/pat")));
  });
});
