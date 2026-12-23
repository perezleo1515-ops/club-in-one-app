import type { FirebaseApp } from "firebase/app";
import { doc, getFirestore, onSnapshot, serverTimestamp, setDoc, Timestamp } from "firebase/firestore";
import type { Official, OfficialStore } from "./officials";

type StoredOfficial = Omit<Official, "setAt"> & { setByUid: string; setAt: Timestamp | null };

/** Keeps each day's official in the shared Firestore database, so the pro's choice reaches every open app. */
export function createFirestoreOfficialStore(app: FirebaseApp): OfficialStore {
  const db = getFirestore(app);
  return {
    subscribe(date, onChange, onError) {
      return onSnapshot(
        doc(db, "officials", date),
        (snapshot) => {
          const data = snapshot.data({ serverTimestamps: "estimate" }) as StoredOfficial | undefined;
          onChange(
            data
              ? {
                  first: data.first,
                  second: data.second,
                  setByName: data.setByName,
                  setAt: (data.setAt ?? Timestamp.now()).toDate().toISOString(),
                }
              : null,
          );
        },
        () => onError("Couldn't load today's official. Check your internet connection, then reload the page."),
      );
    },
    async set(date, { first, second }, by) {
      try {
        await setDoc(doc(db, "officials", date), {
          first,
          second,
          setByUid: by.uid,
          setByName: by.name,
          setAt: serverTimestamp(),
        });
      } catch {
        throw new Error("Couldn't save the official. Check your internet connection and try again.");
      }
    },
  };
}
