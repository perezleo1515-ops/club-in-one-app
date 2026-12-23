// Everything that makes the app look like one particular club. The app is meant for any club, customized for
// each: a new club gets its own settings here, and the rest of the app reads from CLUB.
// (Still to move here later: the roster and the rating card's wording and boxes.)

export interface ClubSettings {
  name: string;
  location: string;
  founded?: number; // shown on the crest and sign-in when known
  /** The club crest, in public/. Until the file exists, a monogram of the club's first letter is shown. */
  crestImage: string;
  /** Photos of the course, in public/. */
  headerPhoto: string;
  signInPhoto: string;
  colors: {
    primary: string; // the club's main color, used for the header, buttons, and links
    accent: string; // fine lines and highlights
  };
}

export const BUTTERFIELD: ClubSettings = {
  name: "Butterfield Country Club",
  location: "Oak Brook, Illinois",
  founded: 1920,
  crestImage: "/club-crest.png",
  headerPhoto: "/course/fairway-sunset.jpg", // Leo's photo of the course at sunset
  signInPhoto: "/course/clubhouse-pond.jpg", // Leo's photo of the clubhouse across the pond
  colors: {
    primary: "#4e5d32", // the olive green from the club's website
    accent: "#b8995a", // the gold from the crest
  },
};

export const CLUB = BUTTERFIELD;

/** A club listed on the first page that has no photos or crest here: its crest shows its first letter. */
function listedClub(name: string, location: string): ClubSettings {
  return {
    name,
    location,
    crestImage: "",
    headerPhoto: "",
    signInPhoto: "",
    colors: { primary: "#4e5d32", accent: "#b8995a" },
  };
}

/**
 * Every club on Club in One, for the first page's club list. Each club has its own copy of the app (Leo,
 * 2026-11-30), so another club's entry carries the link to its own copy. Butler and LaGrange are listed for testing
 * how one person switches between clubs (Leo, 2026-12-06); they have no copy yet, so picking one says so. When a
 * club's copy is set up, its link goes here.
 */
export interface ClubListing {
  club: ClubSettings;
  here: boolean; // this copy of the app
  url: string | null; // another club's own copy, or null if it isn't set up yet
}

export const CLUB_DIRECTORY: ClubListing[] = [
  { club: CLUB, here: true, url: null },
  { club: listedClub("Butler Country Club", "Oak Brook, Illinois"), here: false, url: null },
  { club: listedClub("LaGrange Country Club", "La Grange, Illinois"), here: false, url: null },
];

// The clubs this person uses, so the first page lists them first as "Your clubs" (Leo, 2026-12-06: the same person
// can belong to, or caddie at, two clubs). Each club's copy has its own address, and a phone keeps each address's
// memory apart, so switching clubs hands the list along in the link (club names only).
const YOUR_CLUBS_KEY = "club-in-one:your-clubs";
const CLUBS_IN_LINK = "clubs";

export function loadYourClubs(): string[] {
  try {
    const saved = JSON.parse(localStorage.getItem(YOUR_CLUBS_KEY) ?? "[]");
    return Array.isArray(saved) ? saved.filter((name): name is string => typeof name === "string") : [];
  } catch {
    return [];
  }
}

/** Adds clubs to this phone's list of the person's clubs, and returns the whole list. */
export function rememberClubs(names: string[]): string[] {
  const all = [...new Set([...loadYourClubs(), ...names.filter((name) => name.trim() !== "")])].slice(0, 20);
  try {
    localStorage.setItem(YOUR_CLUBS_KEY, JSON.stringify(all));
  } catch {
    // A phone that won't save just lists every club the same way.
  }
  return all;
}

/** Takes the clubs handed along in the link (from switching clubs), remembers them, and tidies the address bar. */
export function takeClubsFromLink(): void {
  try {
    const url = new URL(window.location.href);
    const handed = url.searchParams.get(CLUBS_IN_LINK);
    if (handed === null) {
      return;
    }
    rememberClubs(handed.split("|"));
    url.searchParams.delete(CLUBS_IN_LINK);
    window.history.replaceState(null, "", url.toString());
  } catch {
    // A link that can't be read just doesn't add clubs.
  }
}

/** The link to another club's copy, carrying this person's clubs along. */
export function switchLink(url: string): string {
  const link = new URL(url);
  link.searchParams.set(CLUBS_IN_LINK, loadYourClubs().join("|"));
  return link.toString();
}

// The club a person picked on this phone, so they go straight to its sign-in next time.
const PICKED_CLUB_KEY = "club-in-one:picked-club";

export function loadPickedClub(): string | null {
  try {
    return localStorage.getItem(PICKED_CLUB_KEY);
  } catch {
    return null;
  }
}

export function savePickedClub(name: string | null): void {
  try {
    if (name === null) {
      localStorage.removeItem(PICKED_CLUB_KEY);
    } else {
      localStorage.setItem(PICKED_CLUB_KEY, name);
    }
  } catch {
    // A phone that won't save just asks again next time.
  }
}

/**
 * The app's own name, the same for every club that uses it (Leo, 2026-11-30): "Club in One", from "all-in-one" and
 * "hole-in-one", and "club" for the country club, a golf club, and the club's app.
 */
export const APP_NAME = "Club in One";

/** Applies the club's colors and header photo to the page's style settings. */
export function applyClubTheme(club: ClubSettings, root: HTMLElement = document.documentElement) {
  root.style.setProperty("--green", club.colors.primary);
  root.style.setProperty("--gold", club.colors.accent);
  root.style.setProperty("--header-photo", `url("${club.headerPhoto}")`);
  document.title = `${club.name} · ${APP_NAME}`;
}
