import type { FirebaseApp } from "firebase/app";
import { collection, doc, getFirestore, onSnapshot, query, setDoc, where } from "firebase/firestore";
import type { RoundStore } from "./roundStore";
import type { Round } from "./scorecard";

// With no signal, the database never confirms a save, so stop waiting after this long; the round stays on the phone
// and is sent again later.
const SAVE_TIMEOUT_MS = 15_000;

/** Keeps finished rounds in the shared Firestore database, on each member's account. */
export function createFirestoreRoundStore(app: FirebaseApp): RoundStore {
  const db = getFirestore(app);
  const rounds = collection(db, "rounds");
  return {
    subscribe(memberUid, onChange, onError) {
      return onSnapshot(
        query(rounds, where("memberUid", "==", memberUid)),
        (snapshot) => onChange(snapshot.docs.map((roundDoc) => ({ ...(roundDoc.data() as Round), id: roundDoc.id }))),
        () => onError("Couldn't load your past rounds. Check your internet connection, then reload the page."),
      );
    },
    async save(round) {
      const { id, ...stored } = round;
      // Saving the same round again (after a dead zone) just writes the same record, so it's never doubled.
      const saving = setDoc(doc(rounds, id), stored);
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error("No signal")), SAVE_TIMEOUT_MS);
        saving.then(
          () => {
            clearTimeout(timer);
            resolve();
          },
          (error: unknown) => {
            clearTimeout(timer);
            reject(error instanceof Error ? error : new Error(String(error)));
          },
        );
      });
    },
  };
}
