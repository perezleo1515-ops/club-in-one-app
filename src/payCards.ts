import { ratIdFromKey } from "./roster";

// The pay card: after a round, the member fills out a card with the total they're paying their caddie, which comes
// out of their club account (linked to their app account once the club uses the app, so there's no number to type).
// Laid out like Butterfield's paper pay card, including its suggested rates per bag. Once sent, only the caddie
// master can change a card: members usually settle the amount with the caddie master anyway.

export type PayKind = "carry" | "forecaddie";
export type CaddieClass = "Rat" | "Honor" | "A" | "B";

export const PAY_KIND_LABELS: Record<PayKind, string> = {
  carry: "Walking / carry",
  forecaddie: "Forecaddie",
};

/** One box of the paper card's rate table: the base rate, and the suggested total with tip, fair to excellent. */
export interface SuggestedRate {
  rate: number; // dollars
  low: number; // dollars, fair
  high: number; // dollars, excellent ("or more" when plus is set)
  plus: boolean;
}

const r = (rate: number, low: number, high: number, plus = false): SuggestedRate => ({ rate, low, high, plus });

/** The whole rate table: walking/carry and forecaddie, each class, 9 and 18 holes. */
export type PayRates = Record<PayKind, Record<CaddieClass, Record<9 | 18, SuggestedRate>>>;

export const PAY_KINDS: PayKind[] = ["carry", "forecaddie"];
export const CADDIE_CLASSES: CaddieClass[] = ["Rat", "Honor", "A", "B"];
export const MAX_RATE = 1000; // dollars, far above any real rate, to catch a typo

// From the paper pay card (photo from Leo, 2026-11-28): suggested rate per bag. These are the starting rates; the
// caddie master can change them in the app when the club raises rates (2026-11-30).
export const SUGGESTED_RATES: PayRates = {
  carry: {
    Rat: { 9: r(40, 50, 70, true), 18: r(80, 100, 120, true) },
    Honor: { 9: r(30, 40, 60), 18: r(60, 80, 100) },
    A: { 9: r(20, 25, 40), 18: r(40, 50, 80) },
    B: { 9: r(15, 20, 30), 18: r(30, 35, 50) },
  },
  forecaddie: {
    Rat: { 9: r(20, 30, 40, true), 18: r(40, 50, 60, true) },
    Honor: { 9: r(15, 25, 35), 18: r(30, 40, 50) },
    A: { 9: r(15, 20, 30), 18: r(25, 35, 45) },
    B: { 9: r(10, 15, 20), 18: r(20, 30, 40) },
  },
};

/** What's wrong with a rate table, in words for the caddie master, or null if it's fine. */
export function rateProblem(rates: PayRates): string | null {
  for (const kind of PAY_KINDS) {
    for (const caddieClass of CADDIE_CLASSES) {
      for (const holes of [9, 18] as const) {
        const { rate, low, high } = rates[kind][caddieClass][holes];
        const where = `${PAY_KIND_LABELS[kind]}, ${caddieClass}, ${holes} holes`;
        if (![rate, low, high].every((value) => Number.isInteger(value) && value >= 0 && value <= MAX_RATE)) {
          return `${where}: use whole dollars from 0 to ${MAX_RATE}.`;
        }
        if (low > high) {
          return `${where}: the fair amount can't be more than the excellent amount.`;
        }
      }
    }
  }
  return null;
}

/** A separate copy of a rate table, safe to change. */
export function copyRates(rates: PayRates): PayRates {
  return JSON.parse(JSON.stringify(rates)) as PayRates;
}

/** Saved rates laid over the starting ones, so a missing or damaged box falls back to the paper card's. */
export function ratesFrom(saved: unknown): PayRates {
  const result = copyRates(SUGGESTED_RATES);
  const table = saved as Partial<
    Record<string, Partial<Record<string, Partial<Record<string, Partial<SuggestedRate>>>>>>
  >;
  for (const kind of PAY_KINDS) {
    for (const caddieClass of CADDIE_CLASSES) {
      for (const holes of [9, 18] as const) {
        const box = table?.[kind]?.[caddieClass]?.[String(holes)];
        if (box && [box.rate, box.low, box.high].every((value) => Number.isInteger(value))) {
          result[kind][caddieClass][holes] = {
            rate: box.rate!,
            low: box.low!,
            high: box.high!,
            plus: box.plus === true,
          };
        }
      }
    }
  }
  return result;
}

/** Which row of the rate table a caddie is on: a Rat, or the class letter of their number. */
export function caddieClassOf(caddieKey: string): CaddieClass {
  if (ratIdFromKey(caddieKey) !== undefined) {
    return "Rat";
  }
  const letter = caddieKey.charAt(0);
  return letter === "H" ? "Honor" : letter === "A" ? "A" : "B";
}

/** "$25 to $40", or "$50 to $70+" */
export function formatRange(rate: SuggestedRate): string {
  return `$${rate.low} to $${rate.high}${rate.plus ? "+" : ""}`;
}

export interface PayCard {
  id: string;
  memberUid: string;
  memberName: string; // the signature line
  caddieKey: string; // the caddie's number, or "rat:" and the Rat's id
  caddieName: string;
  date: string; // "YYYY-MM-DD"
  holes: 9 | 18;
  kind: PayKind;
  total: number; // in cents, including tip
  createdAt: string; // ISO time
  editedByName?: string; // the caddie master who last changed it, if anyone did
}

export type NewPayCard = Omit<PayCard, "id" | "createdAt" | "editedByName">;

/** What the caddie master can change on a sent pay card. */
export type PayCardChanges = Pick<PayCard, "total" | "holes" | "kind">;
