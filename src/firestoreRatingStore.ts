import type { FirebaseApp } from "firebase/app";
import {
  collection,
  doc,
  getFirestore,
  onSnapshot,
  query,
  serverTimestamp,
  Timestamp,
  where,
  writeBatch,
} from "firebase/firestore";
import { contentsOf, type ImprovementArea, type RatingChange, type RatingContents, type RatingLevel } from "./ratings";
import { PAPER_CARD_REASON, type Editor, type RatingStore } from "./ratingStore";

// A golfer on the course may have weak signal. If the database hasn't confirmed a save by then, say so.
const SAVE_TIMEOUT_MS = 15_000;

interface StoredRating {
  caddieNumber: string;
  rating: RatingLevel;
  improvements: ImprovementArea[];
  golferName: string;
  golferUid?: string; // missing on ratings from before sign-in existed
  submittedAt: Timestamp | null;
  edited?: boolean;
  deleted?: boolean; // deleted by the caddie master: kept for the record, but no longer counted
  lastEditId?: string; // the change history entry for the latest change (the rules require it)
}

interface StoredChange {
  ratingId: string;
  kind: RatingChange["kind"];
  at: Timestamp | null;
  byUid: string;
  byName: string;
  reason: string;
  before: RatingContents | null;
  after: RatingContents | null;
}

/** Only this season's ratings are needed, plus a week of slack in case "last week" started in December. */
function startOfLoadWindow(now: Date): Date {
  return new Date(now.getFullYear(), 0, 1 - 7);
}

function withTimeout<T>(promise: Promise<T>, milliseconds: number, message: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(message)), milliseconds);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error instanceof Error ? error : new Error(String(error)));
      },
    );
  });
}

/** Keeps ratings in the shared Firestore database, so every phone and the caddie shack screen see the same ones. */
export function createFirestoreRatingStore(app: FirebaseApp): RatingStore {
  const db = getFirestore(app);
  const ratings = collection(db, "ratings");
  const ratingEdits = collection(db, "ratingEdits");

  /** A change history entry, written in the same step as the change itself. */
  function changeEntry(
    ratingId: string,
    kind: RatingChange["kind"],
    editor: Editor,
    reason: string,
    before: RatingContents | null,
    after: RatingContents | null,
  ) {
    return { ratingId, kind, at: serverTimestamp(), byUid: editor.uid, byName: editor.name, reason, before, after };
  }

  async function commitChange(batch: ReturnType<typeof writeBatch>) {
    try {
      await withTimeout(batch.commit(), SAVE_TIMEOUT_MS, "timeout");
    } catch {
      throw new Error("Couldn't save the change. Check your internet connection and try again.");
    }
  }

  return {
    kind: "shared",
    subscribe(onChange, onError) {
      const thisSeason = query(ratings, where("submittedAt", ">=", Timestamp.fromDate(startOfLoadWindow(new Date()))));
      return onSnapshot(
        thisSeason,
        (snapshot) => {
          onChange(
            snapshot.docs.flatMap((ratingDoc) => {
              // A rating just sent from this phone has no server time yet, so use Firestore's estimate.
              const data = ratingDoc.data({ serverTimestamps: "estimate" }) as StoredRating;
              if (data.deleted) {
                return [];
              }
              return {
                id: ratingDoc.id,
                caddieNumber: data.caddieNumber,
                rating: data.rating,
                improvements: data.improvements,
                golferName: data.golferName,
                golferUid: data.golferUid,
                submittedAt: (data.submittedAt ?? Timestamp.now()).toDate().toISOString(),
                edited: data.edited,
              };
            }),
          );
        },
        () => onError("Couldn't load ratings. Check your internet connection, then reload the page."),
      );
    },
    async add(card, enteredBy) {
      // A paper card entered by the caddie master is recorded in the change history in the same step.
      const batch = writeBatch(db);
      const ratingRef = doc(ratings);
      if (enteredBy) {
        const changeRef = doc(ratingEdits);
        batch.set(changeRef, changeEntry(ratingRef.id, "added", enteredBy, PAPER_CARD_REASON, null, contentsOf(card)));
        batch.set(ratingRef, { ...card, submittedAt: serverTimestamp(), lastEditId: changeRef.id });
      } else {
        batch.set(ratingRef, { ...card, submittedAt: serverTimestamp() });
      }
      try {
        await withTimeout(batch.commit(), SAVE_TIMEOUT_MS, "timeout");
      } catch (error) {
        throw new Error(
          error instanceof Error && error.message === "timeout"
            ? "Couldn't confirm your rating was saved. Check your signal, and look for it on the leaderboard before submitting again."
            : "Your rating couldn't be saved. Check your internet connection and try again.",
        );
      }
    },
    async edit(card, after, reason, editor) {
      const batch = writeBatch(db);
      const changeRef = doc(ratingEdits);
      batch.set(changeRef, changeEntry(card.id, "edited", editor, reason, contentsOf(card), after));
      batch.update(doc(ratings, card.id), { ...after, edited: true, lastEditId: changeRef.id });
      await commitChange(batch);
    },
    async remove(card, reason, editor) {
      const batch = writeBatch(db);
      const changeRef = doc(ratingEdits);
      batch.set(changeRef, changeEntry(card.id, "deleted", editor, reason, contentsOf(card), null));
      batch.update(doc(ratings, card.id), { deleted: true, lastEditId: changeRef.id });
      await commitChange(batch);
    },
    subscribeToChanges(onChange, onError) {
      return onSnapshot(
        ratingEdits,
        (snapshot) =>
          onChange(
            snapshot.docs.map((changeDoc) => {
              const data = changeDoc.data({ serverTimestamps: "estimate" }) as StoredChange;
              return {
                id: changeDoc.id,
                ratingId: data.ratingId,
                kind: data.kind,
                at: (data.at ?? Timestamp.now()).toDate().toISOString(),
                byName: data.byName,
                reason: data.reason,
                before: data.before,
                after: data.after,
              };
            }),
          ),
        () => onError("Couldn't load the change history. Check your internet connection, then reload the page."),
      );
    },
  };
}
