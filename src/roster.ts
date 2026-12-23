import { isSameFirstName, nicknamesFor } from "./nicknames";
import { normalizeCaddieNumber } from "./ratings";

export interface Caddie {
  number: string; // e.g. "B-38"
  name: string;
  secondYearB?: boolean; // a B caddie who already missed promotion once
  graduationYear?: number; // high school graduation year, when known (see schoolYear.ts)
  removed?: boolean; // taken off the roster by the caddie master; kept so the number isn't reused this season
  hasAccount?: boolean; // an approved account belongs to this caddie, so they can answer requests themselves
  retired?: boolean; // a number nobody kept when the last season ended (removed too); free for new caddies again
}

/** A Rat (college caddie) on the roster. Rats have no number, so they're known by name. */
export interface Rat {
  id: string;
  name: string;
  hasAccount?: boolean; // the Rat signed in and was approved (their id is then their account's id)
}

// Caddie requests name a caddie by their number, or a Rat by "rat:" and their id, since Rats have no number.
const RAT_KEY_PREFIX = "rat:";

export function ratKey(ratId: string): string {
  return RAT_KEY_PREFIX + ratId;
}

export function ratIdFromKey(key: string): string | undefined {
  return key.startsWith(RAT_KEY_PREFIX) ? key.slice(RAT_KEY_PREFIX.length) : undefined;
}

/** "B-38" for a caddie, "Rat" for a Rat. */
export function caddieLabel(key: string): string {
  return ratIdFromKey(key) === undefined ? key : "Rat";
}

// Sample roster for development, until the club's real roster arrives. Caddies are numbered in the order listed,
// and every B is first-year. The caddie master loads it into the database once from the Roster tab, then edits it
// there. Tests and copies of the app with no database use it directly.

const FIRST_YEAR_NAMES = [
  "Aadi Randall",
  "Aaliyah Pierce",
  "Aashi Alvarado",
  "Abhi Pendleton",
  "Addi Lockhart",
  "Adrian Mayfield",
  "Advit Atwood",
  "Aidan Hadley",
  "Akshat Shelby",
  "Alex Ellison",
  "Alisha Vaughn",
  "Alyssa Hollis",
  "Ames Pruitt",
  "Amogha Raynor",
  "Anand Jarvis",
  "Ananth Vance",
  "Anasofia Zeller",
  "Anika Blake",
  "Anika Stanton",
  "Anirudh Ramsey",
  "Anthony Goodwin",
  "Anvesh Reeves",
  "Armaan Reed",
  "Arshiya Arden",
  "Arthur Parrish",
  "Austin Joyner",
  "Ayush Thatcher",
  "Bella Ashford",
  "Bella Nash",
  "Ben Nugent",
  "Bijou Langley",
  "Bode Ashby",
  "Brayden Delaney",
  "Brian Crane",
  "Bricen Whitaker",
  "Bryce Jennings",
  "Caroline Osborne",
  "Chris Talbot",
  "Christian Paige",
  "Christopher Chilton",
  "Cole Murdock",
  "David Lawson",
  "Dominique Gentry",
  "Duane Bowen",
  "Elena Kendrick",
  "Elijah Mosley",
  "Elise Colby",
  "Elizabeth Aldridge",
  "Ella Hilton",
  "Emilia Lindell",
  "Emma Dorsey",
  "Emma Fairbanks",
  "Ereney Yates",
  "Goksu Kaplan",
  "Gracie Rockwell",
  "Griffin Rockwell",
  "Isabella Bradley",
  "Jack Chandler",
  "Jack Garrison",
  "Jack Kimball",
  "Jake Ackerly",
  "Jonah Rowland",
  "Jordyn Conway",
  "Juliana Ashford",
  "Kaden Lowry",
  "Kate Fenwick",
  "Kate Lyons",
  "Krish Maddox",
  "Kyra Gunther",
  "Larsen Prescott",
  "Lauren Farrow",
  "Lauryn Reese",
  "Leeza Gilmore",
  "Leila Ayers",
  "Leo Perez",
  "Lexi Brennan",
  "Lilly Fletcher",
  "London Ambrose",
  "Lucas Norris",
  "Luke Mercer",
  "Marco Monroe",
  "Maria Fuller",
  "Matthew Beckett",
  "Maya Shelby",
  "Mia Sutton",
  "Mukund Keller",
  "Natalie Cullen",
  "Neal Merritt",
  "Nico Calloway",
  "Niva Archer",
  "Nolan Hunt",
  "Paul Clarke",
  "Peter Thornton",
  "Rocky Carver",
  "Ryan Lambert",
  "Ryo Irving",
  "Sahil Morrow",
  "Sammy Sexton",
  "Sarah Granger",
  "Shruti Reeves",
  "Sindhu Underwood",
  "Sophia Pullman",
  "Sophia Sawyer",
  "Sophie Pearce",
  "Spandna Marsh",
  "Stefani Paxton",
  "Tanay Radford",
  "Tania Fielding",
  "Tej Shelby",
  "Trevor Tolliver",
  "Tristan Zimmer",
  "Vaari Sinclair",
  "Vicki Keating",
  "Viraj Sinclair Rankin",
  "Vivian Walsh",
  "Yashvardhan Rawlings",
  "Zachary Zook",
];

const SECOND_YEAR_NAMES = [
  "Aashi Alvarado",
  "Advit Atwood",
  "Alisha Vaughn",
  "Anirudh Ramsey",
  "Anvesh Reeves",
  "Arthur Parrish",
  "Austin Joyner",
  "David Lawson",
  "Dominique Gentry",
  "Duane Bowen",
  "Elena Kendrick",
  "Emma Dorsey",
  "Emma Fairbanks",
  "Goksu Kaplan",
  "Gracie Rockwell",
  "Lilly Fletcher",
  "Matthew Beckett",
  "Nolan Hunt",
  "Ryan Lambert",
  "Shruti Reeves",
  "Stefani Paxton",
  "Tanay Radford",
  "Viraj Sinclair Rankin",
];

const HONOR_NAMES = [
  "Aadi Kessler",
  "Aarav Shelby",
  "Aarav Sheridan",
  "Anagha Kingsley",
  "Ariya Palmer",
  "Ben Norris",
  "Ben Sloane",
  "Bhavya Bishop",
  "Debanshi Dalton",
  "Dominic Knox",
  "Elise Pemberton",
  "Isabella Griffith",
  "James Barlow",
  "Jenna Ridley",
  "Matthew Hughes",
  "Olivia Forbes",
  "Oluwadarasimi Oakley",
  "Rohan Bolton",
  "Ryan Porter",
  "Siya Shelby",
  "Sophie Burke",
  "Zubaidah Bailey",
];

// Rats (college caddies) loaded with the sample roster, from Leo (2026-11-21).
export const ROSTER_RAT_NAMES = ["Sargon Abbott", "Annabel Truman", "Josie Bellamy", "Will Galloway", "Dylan Malone"];

// Sample years in school: the first two Honor caddies finished high school this year, so they become Rats
// (college caddies) next season and the promotions preview has someone to move.
const SAMPLE_COLLEGE_FRESHMEN = new Set(HONOR_NAMES.slice(0, 2));

function numberCaddies(classLetter: string, names: string[]): Caddie[] {
  return names.map((name, index) => ({
    number: `${classLetter}-${index + 1}`,
    name,
    ...(SAMPLE_COLLEGE_FRESHMEN.has(name) && { graduationYear: new Date().getFullYear() }),
  }));
}

// A caddie belongs to one class only: anyone promoted to A is left off the B list.
const promotedNames = new Set([...SECOND_YEAR_NAMES, ...HONOR_NAMES]);

export const SAMPLE_ROSTER: Caddie[] = [
  ...numberCaddies(
    "B",
    FIRST_YEAR_NAMES.filter((name) => !promotedNames.has(name)),
  ),
  ...numberCaddies("A", SECOND_YEAR_NAMES),
  ...numberCaddies("H", HONOR_NAMES),
];

export const CADDIE_CLASSES = [
  { letter: "H", title: "Honor caddies" },
  { letter: "A", title: "A caddies" },
  { letter: "B", title: "B caddies" },
] as const;

/**
 * Where a caddie's photo would be, named after them so it stays the same when their number changes.
 * Example: Leo Perez -> /caddie-photos/leo-perez.jpg. Caddies without a photo file show their initials instead.
 */
export function photoPathFor(caddie: Caddie): string {
  const fileName = caddie.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return `/caddie-photos/${fileName}.jpg`;
}

/**
 * Tidies a typed name for the roster: extra spaces removed, and the first letter of each part capitalized, also
 * after a hyphen or apostrophe ("david ritter" -> "David Ritter", "o'brien" -> "O'Brien"). Other letters stay as
 * typed, so "McDonald" isn't changed.
 */
export function formatName(typedName: string): string {
  return typedName
    .trim()
    .replace(/\s+/g, " ")
    .replace(/(^|[\s'-])(\p{L})/gu, (_, before: string, letter: string) => before + letter.toUpperCase());
}

/** Lowercases and collapses spaces so "  Ella Hilton " matches "Ella Hilton". */
function simplifyName(name: string): string {
  return name.trim().replace(/\s+/g, " ").toLowerCase();
}

// Shorter text matches the middle of too many names ("el" is in dozens), so inside matches wait for 3 letters.
const MIN_LETTERS_FOR_INSIDE_MATCH = 3;

/**
 * How many single-letter changes turn one word into the other, where a change is adding, removing, or replacing
 * a letter, or swapping two neighboring letters ("elal" -> "ella" is one swap).
 */
function typoDistance(a: string, b: string): number {
  const distances = Array.from({ length: a.length + 1 }, (_, i) =>
    Array.from({ length: b.length + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)),
  );
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const replaceCost = a[i - 1] === b[j - 1] ? 0 : 1;
      distances[i][j] = Math.min(
        distances[i - 1][j] + 1,
        distances[i][j - 1] + 1,
        distances[i - 1][j - 1] + replaceCost,
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        distances[i][j] = Math.min(distances[i][j], distances[i - 2][j - 2] + 1);
      }
    }
  }
  return distances[a.length][b.length];
}

// Typo matching starts at 4 letters (shorter text is too easy to match by accident). Long text allows 2 typos.
const MIN_LETTERS_FOR_TYPO_MATCH = 4;
const allowedTypos = (query: string) => (query.length >= 8 ? 2 : 1);

/** True if the typed text is the start of `text`, give or take a typo or two. */
function startsWithDespiteTypos(text: string, query: string): boolean {
  for (let length = query.length - 1; length <= query.length + 1; length++) {
    if (length > 0 && typoDistance(query, text.slice(0, length)) <= allowedTypos(query)) {
      return true;
    }
  }
  return false;
}

/** Looking caddies up by number or name, over one list of caddies. */
export interface Roster {
  /** Caddies on the roster now. */
  caddies: Caddie[];
  /** Every caddie this season, including removed ones (whose numbers aren't reused). */
  allCaddies: Caddie[];
  /** The caddie for a typed number ("b38", "B-38") or full name ("Ella Hilton"), or undefined. */
  find(numberOrName: string): Caddie | undefined;
  /** Caddies for suggestions while typing, best matches first. */
  search(partialName: string, limit?: number): Caddie[];
  /** Grouped by class, highest class first, each group in number order. */
  byClass(): { title: string; caddies: Caddie[] }[];
  /** The number a new caddie gets: the end of the B list, like "B-95". */
  nextNewCaddieNumber(): string;
}

const numberWithinClass = (caddie: Caddie) => Number(caddie.number.slice(2));

/** Builds a roster from every caddie this season. Removed caddies are left out of everything but numbering. */
export function createRoster(allCaddies: Caddie[]): Roster {
  const caddies = allCaddies.filter((caddie) => !caddie.removed);
  const byNumber = new Map(caddies.map((caddie) => [caddie.number, caddie]));
  const byName = new Map(caddies.map((caddie) => [simplifyName(caddie.name), caddie]));
  const inClass = (letter: string) => caddies.filter((caddie) => caddie.number.startsWith(`${letter}-`));

  /**
   * Finds the caddie for a typed number ("b38", "B-38") or full name ("Ella Hilton"), or returns undefined.
   * A full name may use a nickname for the first name ("Isabella Ashford" finds "Bella Ashford"), as long as
   * only one caddie matches.
   */
  function find(numberOrName: string): Caddie | undefined {
    const normalizedNumber = normalizeCaddieNumber(numberOrName);
    if (normalizedNumber) {
      return byNumber.get(normalizedNumber);
    }
    const typedName = simplifyName(numberOrName);
    const exactMatch = byName.get(typedName);
    if (exactMatch) {
      return exactMatch;
    }
    const [typedFirst, ...typedRest] = typedName.split(" ");
    const nicknameMatches = caddies.filter((caddie) => {
      const [first, ...rest] = simplifyName(caddie.name).split(" ");
      return typedRest.length > 0 && rest.join(" ") === typedRest.join(" ") && isSameFirstName(typedFirst, first);
    });
    return nicknameMatches.length === 1 ? nicknameMatches[0] : undefined;
  }

  /**
   * Caddies for suggestions while typing, best matches first:
   * 1. The full name, or a first or last name, starts with the typed text ("ella h", "hil").
   * 2. A first or last name contains it ("bella" finds "Isabella").
   * 3. The name starts with it when the first name is swapped for a nickname ("isabella" finds "Bella", "tony" finds
   *    "Anthony").
   * 4. Only if nothing matched above: close despite a typo ("ela hilton" or "elal" finds "Ella Hilton").
   */
  function search(partialName: string, limit = 5): Caddie[] {
    const query = simplifyName(partialName);
    if (query.length < 2) {
      return [];
    }
    const fullName = (caddie: Caddie) => simplifyName(caddie.name);
    const nameParts = (caddie: Caddie) => fullName(caddie).split(" ");
    /** The full name with each nickname in place of the first name: "bella ashford" -> "isabella ashford", ... */
    const nicknameFullNames = (caddie: Caddie) => {
      const [first, ...rest] = nameParts(caddie);
      return nicknamesFor(first).map((nickname) => [nickname, ...rest].join(" "));
    };
    const longEnough = (minimum: number) => query.length >= minimum;

    const exactTiers: ((caddie: Caddie) => boolean)[] = [
      (caddie) => fullName(caddie).startsWith(query) || nameParts(caddie).some((part) => part.startsWith(query)),
      (caddie) => longEnough(MIN_LETTERS_FOR_INSIDE_MATCH) && nameParts(caddie).some((part) => part.includes(query)),
      (caddie) =>
        longEnough(MIN_LETTERS_FOR_INSIDE_MATCH) && nicknameFullNames(caddie).some((name) => name.startsWith(query)),
    ];
    const found = new Set<Caddie>();
    for (const matches of exactTiers) {
      caddies.filter(matches).forEach((caddie) => found.add(caddie));
    }
    // Typos are only a fallback, so a correctly typed "bella" doesn't also suggest "Ella".
    if (found.size === 0 && longEnough(MIN_LETTERS_FOR_TYPO_MATCH)) {
      caddies
        .filter((caddie) =>
          [fullName(caddie), ...nameParts(caddie)].some((text) => startsWithDespiteTypos(text, query)),
        )
        .forEach((caddie) => found.add(caddie));
    }
    return [...found].slice(0, limit);
  }

  function byClass() {
    return CADDIE_CLASSES.map(({ letter, title }) => ({
      title,
      caddies: inClass(letter).sort((a, b) => numberWithinClass(a) - numberWithinClass(b)),
    }));
  }

  function nextNewCaddieNumber() {
    // Caddies removed this season count, so a removed caddie's number (and their ratings) never passes to someone new
    // this season. Numbers retired when the last season ended don't: they belonged to last season.
    const bNumbers = allCaddies
      .filter((caddie) => caddie.number.startsWith("B-") && !caddie.retired)
      .map(numberWithinClass);
    return `B-${Math.max(0, ...bNumbers) + 1}`;
  }

  return { caddies, allCaddies, find, search, byClass, nextNewCaddieNumber };
}

/** The sample roster on its own, for tests and for screens shown before anyone is approved. */
export const SAMPLE = createRoster(SAMPLE_ROSTER);
