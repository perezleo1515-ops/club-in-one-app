// The official: which two nines are played on a day, in order (like Blue, then White). The golf pro chooses it each
// day, and only the pro can change it; everyone with an account sees it, live. The pro can set days ahead.

export interface Official {
  first: string; // the nine played first: "Red", "White", or "Blue"
  second: string; // the nine played second
  setByName: string;
  setAt: string; // ISO time
}

export type NewOfficial = Pick<Official, "first" | "second">;

/** "Blue → White" */
export function formatOfficial(official: Pick<Official, "first" | "second">): string {
  return `${official.first} → ${official.second}`;
}

/**
 * Where officials are kept, one per day ("YYYY-MM-DD"). The real app uses the shared Firestore database (see
 * firestoreOfficialStore.ts); tests and copies of the app with no database keep them in memory.
 */
export interface OfficialStore {
  /** Calls onChange with that day's official (or null if the pro hasn't set it), now and whenever it changes. */
  subscribe(
    date: string,
    onChange: (official: Official | null) => void,
    onError: (message: string) => void,
  ): () => void;
  /** The golf pro only: sets a day's official. Throws an Error with a message the pro can read if it can't be saved. */
  set(date: string, official: NewOfficial, by: { uid: string; name: string }): Promise<void>;
}

/** Keeps officials in memory, shared by every screen in this tab. */
export function createLocalOfficialStore(initial: Record<string, Official> = {}): OfficialStore {
  const officials = new Map(Object.entries(initial));
  const listeners = new Set<{ date: string; onChange: (official: Official | null) => void }>();
  return {
    subscribe(date, onChange) {
      const listener = { date, onChange };
      listeners.add(listener);
      onChange(officials.get(date) ?? null);
      return () => listeners.delete(listener);
    },
    async set(date, official, by) {
      const saved: Official = { ...official, setByName: by.name, setAt: new Date().toISOString() };
      officials.set(date, saved);
      listeners.forEach((listener) => listener.date === date && listener.onChange(saved));
    },
  };
}
