import type { FirebaseApp } from "firebase/app";
import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  Timestamp,
  where,
  type DocumentSnapshot,
  type Query,
  type QueryDocumentSnapshot,
} from "firebase/firestore";
import {
  addDays,
  applyAnswer,
  bookedMessage,
  bookingId,
  dateKey,
  declinedAsBooked,
  startRequest,
  type CaddieRequest,
} from "./requests";
import { ALREADY_ANSWERED, type RequestStore } from "./requestStore";

type StoredRequest = Omit<CaddieRequest, "id" | "createdAt"> & { createdAt: Timestamp | null };

// The caddie master's list keeps two weeks of history, so a recent decision can still be looked up.
const DAYS_OF_HISTORY = 14;

/** Keeps caddie requests in the shared Firestore database. firestore.rules checks every step of a request. */
export function createFirestoreRequestStore(app: FirebaseApp): RequestStore {
  const db = getFirestore(app);
  const requests = collection(db, "requests");
  const bookingRef = (request: Pick<CaddieRequest, "caddieKey" | "date">) => doc(db, "bookings", bookingId(request));
  const fromSnapshot = (requestDoc: QueryDocumentSnapshot | DocumentSnapshot): CaddieRequest => {
    const data = requestDoc.data({ serverTimestamps: "estimate" }) as StoredRequest;
    return {
      ...data,
      id: requestDoc.id,
      unseenBy: data.unseenBy ?? [],
      createdAt: (data.createdAt ?? Timestamp.now()).toDate().toISOString(),
    };
  };

  return {
    subscribe(account, onChange, onError) {
      // Each query asks only for what the rules let this account read.
      let visible: Query;
      if (account.role === "master") {
        visible = query(requests, where("date", ">=", dateKey(addDays(new Date(), -DAYS_OF_HISTORY))));
      } else if (account.role === "caddie" && account.caddieNumber) {
        visible = query(requests, where("caddieKey", "==", account.caddieNumber));
      } else if (account.role === "rat") {
        visible = query(requests, where("ratId", "==", account.uid));
      } else if (account.role === "member") {
        visible = query(requests, where("memberUid", "==", account.uid));
      } else {
        onChange([]);
        return () => {};
      }
      return onSnapshot(
        visible,
        (snapshot) => onChange(snapshot.docs.map(fromSnapshot)),
        () => onError("Couldn't load caddie requests. Check your internet connection, then reload the page."),
      );
    },
    async add(request) {
      let booked = false;
      try {
        booked = (await getDoc(bookingRef(request))).exists();
        if (!booked) {
          await addDoc(requests, { ...startRequest(request), createdAt: serverTimestamp() });
        }
      } catch {
        throw new Error("Your request couldn't be sent. Check your internet connection and try again.");
      }
      if (booked) {
        throw new Error(bookedMessage(request.caddieName));
      }
    },
    async answer(request, answer) {
      const requestRef = doc(requests, request.id);
      const confirming = answer.by === "master" && answer.accept;
      // A confirmation also declines the caddie's other waiting requests that day. Queries can't run inside a
      // transaction, so find them first; each is read again inside it.
      let others: string[] = [];
      let problem: string | null = null;
      try {
        if (confirming) {
          const sameDay = await getDocs(
            query(requests, where("caddieKey", "==", request.caddieKey), where("date", "==", request.date)),
          );
          others = sameDay.docs.map((otherDoc) => otherDoc.id).filter((id) => id !== request.id);
        }
        // Read and write together, so an answer never lands on a request someone else just changed.
        await runTransaction(db, async (transaction) => {
          problem = null;
          const snapshot = await transaction.get(requestRef);
          const booking = await transaction.get(bookingRef(request));
          const otherSnapshots = await Promise.all(others.map((id) => transaction.get(doc(requests, id))));
          const saved = snapshot.exists() ? fromSnapshot(snapshot) : null;
          const updated = saved && applyAnswer(saved, answer);
          if (!saved || !updated) {
            problem = ALREADY_ANSWERED;
            return;
          }
          if ("accept" in answer && answer.accept && booking.exists()) {
            problem = bookedMessage(saved.caddieName);
            return;
          }
          transaction.update(requestRef, {
            status: updated.status,
            unseenBy: updated.unseenBy,
            ...(updated.declinedBy && { declinedBy: updated.declinedBy }),
          });
          if (updated.status === "confirmed") {
            transaction.set(bookingRef(updated), { requestId: updated.id });
            const sameDay = otherSnapshots.filter((other) => other.exists()).map(fromSnapshot);
            for (const declined of declinedAsBooked(updated, sameDay)) {
              transaction.update(doc(requests, declined.id), {
                status: declined.status,
                declinedBy: declined.declinedBy,
                unseenBy: declined.unseenBy,
              });
            }
          }
          // A cancelled confirmation frees the caddie for that day.
          if (updated.status === "cancelled" && saved.status === "confirmed") {
            transaction.delete(bookingRef(updated));
          }
        });
      } catch {
        throw new Error("Your answer couldn't be saved. Check your internet connection and try again.");
      }
      if (problem) {
        throw new Error(problem);
      }
    },
    async markSeen(request, party) {
      await runTransaction(db, async (transaction) => {
        const requestRef = doc(requests, request.id);
        const snapshot = await transaction.get(requestRef);
        const unseenBy = ((snapshot.data() as StoredRequest | undefined)?.unseenBy ?? []).filter(
          (other) => other !== party,
        );
        transaction.update(requestRef, { unseenBy });
      });
    },
  };
}
