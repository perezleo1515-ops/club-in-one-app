import type { FirebaseApp } from "firebase/app";
import { collection, doc, getFirestore, onSnapshot, serverTimestamp, setDoc, Timestamp } from "firebase/firestore";
import type { HoleNote, HoleNoteStore } from "./holeNotes";
import { holeNoteId } from "./holeNotes";

/** Keeps hole descriptions in the shared Firestore database, so the pro's changes reach every open app. */
export function createFirestoreHoleNoteStore(app: FirebaseApp): HoleNoteStore {
  const db = getFirestore(app);
  const holeNotes = collection(db, "holeNotes");
  return {
    subscribe(onChange, onError) {
      return onSnapshot(
        holeNotes,
        (snapshot) => {
          const notes = new Map<string, HoleNote>();
          snapshot.docs.forEach((noteDoc) => {
            const data = noteDoc.data({ serverTimestamps: "estimate" });
            notes.set(noteDoc.id, {
              description: String(data.description ?? ""),
              updatedByName: String(data.updatedByName ?? ""),
              updatedAt: (data.updatedAt instanceof Timestamp ? data.updatedAt : Timestamp.now())
                .toDate()
                .toISOString(),
            });
          });
          onChange(notes);
        },
        () => onError("Couldn't load the hole descriptions. Check your internet connection, then reload the page."),
      );
    },
    async save(nineName, holeNumber, description, by) {
      try {
        await setDoc(doc(holeNotes, holeNoteId(nineName, holeNumber)), {
          description: description.trim(),
          updatedByUid: by.uid,
          updatedByName: by.name,
          updatedAt: serverTimestamp(),
        });
      } catch {
        throw new Error("Couldn't save the description. Check your internet connection and try again.");
      }
    },
  };
}
