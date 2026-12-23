import { contentsOf, type RatingCard, type RatingChange, type RatingContents } from "./ratings";
import { loadRatingCards, loadRatingChanges, saveRatingCards, saveRatingChanges } from "./storage";

/** What a golfer fills in. The store adds the id and the time it was submitted. */
export type NewRatingCard = Omit<RatingCard, "id" | "submittedAt" | "edited">;

/** The caddie master, when they change ratings. Every change is recorded under their name. */
export interface Editor {
  uid: string;
  name: string;
}

/**
 * Where ratings are kept. The real app uses the shared Firestore database (see firestoreRatingStore.ts),
 * so every phone and the caddie shack screen see the same ratings. Tests, and copies of the app with no
 * database set up, keep ratings in this browser instead.
 */
export interface RatingStore {
  /** "shared" means every device sees the same ratings; "browser" means only this browser does. */
  kind: "shared" | "browser";
  /**
   * Calls onChange with all ratings now and again whenever they change, leaving out deleted ones.
   * Returns a function that stops listening.
   */
  subscribe(onChange: (cards: RatingCard[]) => void, onError: (message: string) => void): () => void;
  /**
   * Saves a rating. When the caddie master enters a paper card, pass `enteredBy` so it's recorded in the change
   * history. Throws an Error with a message a golfer can read if it can't be saved.
   */
  add(card: NewRatingCard, enteredBy?: Editor): Promise<void>;
  /** Caddie master only: changes a rating and records what changed and why. */
  edit(card: RatingCard, after: RatingContents, reason: string, editor: Editor): Promise<void>;
  /** Caddie master only: deletes a rating (it stops counting, but stays in the history) and records why. */
  remove(card: RatingCard, reason: string, editor: Editor): Promise<void>;
  /** Caddie master only: every recorded change, kept up to date. */
  subscribeToChanges(onChange: (changes: RatingChange[]) => void, onError: (message: string) => void): () => void;
}

/** The reason recorded when the caddie master enters a paper card (there's nothing to explain). */
export const PAPER_CARD_REASON = "Paper card entered by the caddie master";

/** Keeps ratings in this browser's localStorage, like Milestone 1 did. */
export function createBrowserRatingStore(): RatingStore {
  const listeners = new Set<(cards: RatingCard[]) => void>();
  const changeListeners = new Set<(changes: RatingChange[]) => void>();
  // Deleted ratings stay saved, marked deleted, just like in the shared database.
  type SavedCard = RatingCard & { deleted?: boolean };
  const visible = (cards: SavedCard[]) => cards.filter((card) => !card.deleted);

  function save(cards: SavedCard[], change?: Omit<RatingChange, "id" | "at">) {
    if (!saveRatingCards(cards)) {
      throw new Error("Your rating could not be saved in this browser. Try a non-private window.");
    }
    if (change) {
      const changes = [...loadRatingChanges(), { ...change, id: crypto.randomUUID(), at: new Date().toISOString() }];
      saveRatingChanges(changes);
      changeListeners.forEach((listener) => listener(changes));
    }
    listeners.forEach((listener) => listener(visible(cards)));
  }

  return {
    kind: "browser",
    subscribe(onChange) {
      listeners.add(onChange);
      onChange(visible(loadRatingCards()));
      return () => listeners.delete(onChange);
    },
    async add(card, enteredBy) {
      const saved: RatingCard = { ...card, id: crypto.randomUUID(), submittedAt: new Date().toISOString() };
      save(
        [...loadRatingCards(), saved],
        enteredBy && {
          ratingId: saved.id,
          kind: "added",
          byName: enteredBy.name,
          reason: PAPER_CARD_REASON,
          before: null,
          after: contentsOf(card),
        },
      );
    },
    async edit(card, after, reason, editor) {
      const cards = loadRatingCards() as SavedCard[];
      const before = cards.find((saved) => saved.id === card.id)!;
      save(
        cards.map((saved) => (saved.id === card.id ? { ...saved, ...after, edited: true } : saved)),
        { ratingId: card.id, kind: "edited", byName: editor.name, reason, before: contentsOf(before), after },
      );
    },
    async remove(card, reason, editor) {
      const cards = loadRatingCards() as SavedCard[];
      const before = cards.find((saved) => saved.id === card.id)!;
      save(
        cards.map((saved) => (saved.id === card.id ? { ...saved, deleted: true } : saved)),
        { ratingId: card.id, kind: "deleted", byName: editor.name, reason, before: contentsOf(before), after: null },
      );
    },
    subscribeToChanges(onChange) {
      changeListeners.add(onChange);
      onChange(loadRatingChanges());
      return () => changeListeners.delete(onChange);
    },
  };
}
