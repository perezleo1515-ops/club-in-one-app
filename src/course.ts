// The course, hole by hole, copied from Butterfield's paper scorecard (Leo's photos, 2026-11-30, saved in
// docs/scorecard/). Like club.ts, this is one club's information; a different club would get its own list.
// Butterfield has three nines (Red, White, and Blue), each with holes 1 to 9. How to play each hole is written by the
// golf pro in the app (see holeNotes.ts). Kept in the app itself, so it shows even with no signal on the course.

/** The five sets of tees, longest first, as the card lists them. */
export const SINGLE_TEES = ["Black", "Blue", "White", "Gold", "Red"] as const;
export type SingleTee = (typeof SINGLE_TEES)[number];

/** Combination tees play some holes from one set and the rest from the next shorter one. */
export const COMBO_TEES = ["Black/Blue", "Blue/White", "White/Gold", "Gold/Red"] as const;
export type ComboTee = (typeof COMBO_TEES)[number];

export type Tee = SingleTee | ComboTee;

/** Every choice of tees, in the card's order: Black, Black/Blue, Blue, Blue/White, and so on. */
export const ALL_TEES: Tee[] = SINGLE_TEES.flatMap((tee, index) =>
  index < COMBO_TEES.length ? [tee, COMBO_TEES[index]] : [tee],
);

/** The card's handicap boxes show two numbers, like 3/4: the first when this nine is played first, the second when
 * it's played second. (So every 18-hole combination has handicaps 1 to 18 exactly once.) */
export type HandicapPair = [whenFirst: number, whenSecond: number];

export type ScorecardKind = "men" | "ladies";

export interface Hole {
  number: number; // 1 to 9 within its nine
  par?: number; // men's par
  ladiesPar?: number;
  handicap?: HandicapPair; // men's
  ladiesHandicap?: HandicapPair;
  yards?: Record<SingleTee, number>;
  description?: string; // how to play it, written by the pro in the app
}

export interface Nine {
  name: string; // "Red", "White", or "Blue"
  color: string; // shown next to the name
  holes: Hole[];
  /** For each combination tee, hole by hole: ▲ plays the longer tee, ▼ the shorter one, as on the paper card. */
  comboMarks?: Record<ComboTee, string>;
}

export const HOLES_PER_NINE = 9;

/** Builds a nine's holes from the card's rows, one number per hole. */
function holesFromCard(card: {
  yards: Record<SingleTee, number[]>;
  par: number[];
  handicap: HandicapPair[];
  ladiesPar: number[];
  ladiesHandicap: HandicapPair[];
}): Hole[] {
  return Array.from({ length: HOLES_PER_NINE }, (_, index) => ({
    number: index + 1,
    par: card.par[index],
    ladiesPar: card.ladiesPar[index],
    handicap: card.handicap[index],
    ladiesHandicap: card.ladiesHandicap[index],
    yards: Object.fromEntries(SINGLE_TEES.map((tee) => [tee, card.yards[tee][index]])) as Record<SingleTee, number>,
  }));
}

/** The tees a combination is made of: the longer one first. */
export function comboParts(tee: ComboTee): [SingleTee, SingleTee] {
  const [longer, shorter] = tee.split("/") as [SingleTee, SingleTee];
  return [longer, shorter];
}

export function isComboTee(tee: Tee): tee is ComboTee {
  return (COMBO_TEES as readonly string[]).includes(tee);
}

/** How long a hole plays from a set of tees, or undefined if the card doesn't say. */
export function yardsFrom(nine: Nine, holeIndex: number, tee: Tee): number | undefined {
  const hole = nine.holes[holeIndex];
  if (!hole?.yards) {
    return undefined;
  }
  if (!isComboTee(tee)) {
    return hole.yards[tee];
  }
  const mark = [...(nine.comboMarks?.[tee] ?? "")][holeIndex];
  if (mark === undefined) {
    return undefined;
  }
  const [longer, shorter] = comboParts(tee);
  return hole.yards[mark === "▲" ? longer : shorter];
}

/** Par for the men's or ladies' card. */
export function parFor(hole: Hole, kind: ScorecardKind): number | undefined {
  return kind === "ladies" ? hole.ladiesPar : hole.par;
}

/** The hole's handicap for the men's or ladies' card, played as the first or second nine of the round. */
export function handicapFor(hole: Hole, kind: ScorecardKind, playedSecond: boolean): number | undefined {
  const pair = kind === "ladies" ? hole.ladiesHandicap : hole.handicap;
  return pair?.[playedSecond ? 1 : 0];
}

/** Butterfield's three nines, from the paper scorecard. */
export const BUTTERFIELD_NINES: Nine[] = [
  {
    name: "Red",
    color: "#b3261e",
    holes: holesFromCard({
      yards: {
        Black: [418, 431, 362, 408, 150, 415, 353, 584, 171],
        Blue: [368, 423, 362, 393, 142, 390, 319, 573, 171],
        White: [340, 401, 350, 364, 122, 374, 277, 530, 159],
        Gold: [316, 382, 328, 341, 108, 351, 227, 482, 139],
        Red: [284, 363, 311, 318, 85, 256, 197, 447, 118],
      },
      par: [4, 4, 4, 4, 3, 4, 4, 5, 3],
      handicap: [
        [9, 10],
        [1, 2],
        [11, 12],
        [5, 6],
        [17, 18],
        [7, 8],
        [15, 16],
        [13, 14],
        [3, 4],
      ],
      ladiesPar: [4, 5, 4, 4, 3, 4, 4, 5, 3],
      ladiesHandicap: [
        [5, 6],
        [9, 10],
        [11, 12],
        [3, 4],
        [15, 16],
        [7, 8],
        [13, 14],
        [1, 2],
        [17, 18],
      ],
    }),
    comboMarks: {
      "Black/Blue": "▼▲▲▼▲▼▲▲▲",
      "Blue/White": "▲▼▲▼▲▲▲▼▲",
      "White/Gold": "▲▼▼▲▲▲▼▲▼",
      "Gold/Red": "▲▲▼▲▲▲▲▼▼",
    },
  },
  {
    name: "White",
    color: "#ffffff",
    holes: holesFromCard({
      yards: {
        Black: [527, 193, 395, 445, 430, 201, 406, 396, 490],
        Blue: [519, 185, 395, 409, 405, 173, 396, 388, 457],
        White: [484, 160, 377, 372, 386, 148, 377, 356, 427],
        Gold: [447, 131, 278, 336, 367, 136, 363, 320, 399],
        Red: [447, 111, 278, 269, 332, 121, 320, 308, 383],
      },
      par: [5, 3, 4, 4, 4, 3, 4, 4, 4],
      handicap: [
        [11, 12],
        [17, 18],
        [7, 8],
        [5, 6],
        [1, 2],
        [15, 16],
        [9, 10],
        [13, 14],
        [3, 4],
      ],
      ladiesPar: [5, 3, 4, 4, 4, 3, 4, 4, 5],
      ladiesHandicap: [
        [1, 2],
        [17, 18],
        [7, 8],
        [3, 4],
        [5, 6],
        [15, 16],
        [11, 12],
        [9, 10],
        [13, 14],
      ],
    }),
    comboMarks: {
      "Black/Blue": "▲▲▲▼▲▼▲▲▼",
      "Blue/White": "▲▲▲▼▲▼▲▲▼",
      "White/Gold": "▼▼▲▼▲▼▲▼▼",
      "Gold/Red": "▲▼▲▼▲▼▼▲▲",
    },
  },
  {
    name: "Blue",
    color: "#1f4e9c",
    holes: holesFromCard({
      yards: {
        Black: [412, 379, 433, 229, 570, 170, 547, 428, 458],
        Blue: [390, 363, 408, 213, 563, 170, 520, 400, 426],
        White: [369, 348, 369, 182, 526, 156, 484, 377, 400],
        Gold: [339, 320, 344, 150, 473, 135, 456, 355, 362],
        Red: [306, 284, 316, 127, 473, 124, 410, 325, 308],
      },
      par: [4, 4, 4, 3, 5, 3, 5, 4, 4],
      handicap: [
        [3, 4],
        [13, 14],
        [5, 6],
        [15, 16],
        [11, 12],
        [9, 10],
        [17, 18],
        [7, 8],
        [1, 2],
      ],
      ladiesPar: [4, 4, 4, 3, 5, 3, 5, 4, 4],
      ladiesHandicap: [
        [3, 4],
        [15, 16],
        [5, 6],
        [17, 18],
        [1, 2],
        [13, 14],
        [7, 8],
        [9, 10],
        [11, 12],
      ],
    }),
    comboMarks: {
      "Black/Blue": "▼▲▼▼▲▲▼▲▼",
      "Blue/White": "▼▲▼▼▼▲▲▲▼",
      "White/Gold": "▼▲▼▼▲▲▼▼▼",
      "Gold/Red": "▼▼▲▲▲▼▲▼▼",
    },
  },
];

/** The local rules from the inside of the paper card. */
export const LOCAL_RULES = [
  "Relief must be taken from flower beds without penalty.",
  "Water retaining walls are considered a part of the hazard.",
  "Entry is prohibited to Environmentally Sensitive Areas defined by red stakes with green caps.",
  "Sprinkler head relief around the green is in effect.",
  "Out of bounds in effect daily, except during elite competition.",
  "The parking lot is always considered out of bounds.",
  "Embedded ball in the bunker face relief in effect, except during elite competition.",
  "Expected pace of play is 4 hours or less.",
];
