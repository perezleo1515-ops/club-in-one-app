import type { RatingCard, RatingChange } from "./ratings";

// Ratings saved in this browser, used when no shared database is set up (see ratingStore.ts).
const STORAGE_KEY = "caddie-ratings:cards";

export function loadRatingCards(): RatingCard[] {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved ? (JSON.parse(saved) as RatingCard[]) : [];
  } catch {
    return [];
  }
}

/** Returns false if the browser refused to save (for example, in a private window). */
export function saveRatingCards(cards: RatingCard[]): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(cards));
    return true;
  } catch {
    return false;
  }
}

// The caddie master's change history, kept alongside the ratings in this browser.
const CHANGES_KEY = "caddie-ratings:changes";

export function loadRatingChanges(): RatingChange[] {
  try {
    const saved = localStorage.getItem(CHANGES_KEY);
    return saved ? (JSON.parse(saved) as RatingChange[]) : [];
  } catch {
    return [];
  }
}

export function saveRatingChanges(changes: RatingChange[]): boolean {
  try {
    localStorage.setItem(CHANGES_KEY, JSON.stringify(changes));
    return true;
  } catch {
    return false;
  }
}
