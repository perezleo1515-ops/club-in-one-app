import type { Round } from "./scorecard";

/**
 * Where finished rounds are kept, on each member's account. The real app uses the shared Firestore database (see
 * firestoreRoundStore.ts); tests and copies of the app with no database keep them in memory.
 */
export interface RoundStore {
  /** Calls onChange with this member's finished rounds, now and whenever they change. */
  subscribe(memberUid: string, onChange: (rounds: Round[]) => void, onError: (message: string) => void): () => void;
  /** Saves a finished round. Throws if it can't be confirmed (for example, no signal); saving again is safe. */
  save(round: Round): Promise<void>;
}

/** Keeps rounds in memory. `setOnline(false)` makes saving fail, like a dead zone on the course. */
export function createLocalRoundStore(): RoundStore & { setOnline: (online: boolean) => void } {
  const rounds = new Map<string, Round>();
  const listeners = new Set<{ uid: string; onChange: (rounds: Round[]) => void }>();
  let online = true;
  const send = (listener: { uid: string; onChange: (rounds: Round[]) => void }) =>
    listener.onChange([...rounds.values()].filter((round) => round.memberUid === listener.uid));
  return {
    subscribe(memberUid, onChange) {
      const listener = { uid: memberUid, onChange };
      listeners.add(listener);
      send(listener);
      return () => listeners.delete(listener);
    },
    async save(round) {
      if (!online) {
        throw new Error("No signal");
      }
      rounds.set(round.id, round);
      listeners.forEach(send);
    },
    setOnline(value) {
      online = value;
    },
  };
}
