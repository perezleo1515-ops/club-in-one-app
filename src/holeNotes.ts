// Hole descriptions the club writes itself: how to play each hole, typed by the golf pro on the Course tab, so the
// club can keep them up to date without changing the app's code (Leo, 2026-11-23: Butterfield runs the app without
// him). Everyone with an account reads them; only the pro changes them, like the official.
import type { Nine } from "./course";

/** Long enough for a good paragraph about a hole, short enough to read on a phone between shots. */
export const MAX_HOLE_DESCRIPTION = 1000;

export interface HoleNote {
  description: string;
  updatedByName: string;
  updatedAt: string; // ISO time
}

/** "Red-4": the nine's name and the hole's number. */
export function holeNoteId(nineName: string, holeNumber: number): string {
  return `${nineName}-${holeNumber}`;
}

/** The nines with the pro's descriptions in place of the ones in the code. A cleared description shows none. */
export function withHoleNotes(nines: Nine[], notes: Map<string, HoleNote>): Nine[] {
  return nines.map((nine) => ({
    ...nine,
    holes: nine.holes.map((hole) => {
      const note = notes.get(holeNoteId(nine.name, hole.number));
      return note ? { ...hole, description: note.description.trim() || undefined } : hole;
    }),
  }));
}

/**
 * Where hole descriptions are kept. The real app uses the shared Firestore database (see firestoreHoleNoteStore.ts);
 * tests and copies of the app with no database keep them in memory.
 */
export interface HoleNoteStore {
  /** Calls onChange with every hole's description, by holeNoteId, now and whenever one changes. */
  subscribe(onChange: (notes: Map<string, HoleNote>) => void, onError: (message: string) => void): () => void;
  /** The golf pro only. An empty description clears it. Throws an Error with a message the pro can read. */
  save(nineName: string, holeNumber: number, description: string, by: { uid: string; name: string }): Promise<void>;
}

/** Keeps hole descriptions in memory, shared by every screen in this tab. */
export function createLocalHoleNoteStore(): HoleNoteStore {
  const notes = new Map<string, HoleNote>();
  const listeners = new Set<(notes: Map<string, HoleNote>) => void>();
  return {
    subscribe(onChange) {
      listeners.add(onChange);
      onChange(new Map(notes));
      return () => {
        listeners.delete(onChange);
      };
    },
    async save(nineName, holeNumber, description, by) {
      notes.set(holeNoteId(nineName, holeNumber), {
        description: description.trim(),
        updatedByName: by.name,
        updatedAt: new Date().toISOString(),
      });
      listeners.forEach((listener) => listener(new Map(notes)));
    },
  };
}
