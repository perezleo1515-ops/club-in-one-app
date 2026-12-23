import { ROSTER_RAT_NAMES, SAMPLE_ROSTER, type Caddie, type Rat } from "./roster";
import { FIRST_SEASON, type EndOfSeasonPlan, type SeasonInfo } from "./season";

// Who is using the app, and what they're allowed to see. Every new account waits for approval, so a caddie can't make
// a second account and rate themselves. Who approves depends on who they are (Leo, 2026-12-06: "The caddie master
// shouldn't be the one controling the rest of the staff at the club"): the caddie master approves caddies and Rats,
// the membership office approves members, and the Club manager approves club staff, golf pros, and caddie masters.

export type Role =
  | "pending"
  | "declined"
  | "member"
  | "caddie"
  | "rat"
  | "master"
  | "shack"
  | "pro"
  | "manager"
  | "staff"
  // One-job staff roles from before Club staff had duties. Accounts that have them keep working, as Club staff with
  // that one duty, but they're no longer offered.
  | "halfway"
  | "dining"
  | "proshop";

export const ROLE_LABELS: Record<Role, string> = {
  pending: "Waiting for approval",
  declined: "Declined",
  member: "Member",
  caddie: "Caddie",
  rat: "Rat (college caddie)",
  master: "Caddie master",
  shack: "Shack screen",
  pro: "Golf pro",
  halfway: "Halfway house staff",
  dining: "Clubhouse staff",
  proshop: "Pro shop staff",
  manager: "Club manager",
  staff: "Club staff",
};

/** What a Club staff account can do. One person can have several (Leo, 2026-12-06). */
export type Duty = "halfway" | "dining" | "pool" | "proshop" | "membership";

export const DUTIES: Duty[] = ["halfway", "dining", "pool", "proshop", "membership"];

export const DUTY_LABELS: Record<Duty, string> = {
  halfway: "Halfway House",
  dining: "Clubhouse",
  pool: "Pool House",
  proshop: "Pro Shop",
  membership: "Membership office",
};

/** The duties an account has: a Club staff account's ticked duties, or the one duty of an older one-job role. */
export function dutiesOf(account: Pick<Account, "role" | "duties">): Duty[] {
  if (account.role === "staff") {
    return DUTIES.filter((duty) => account.duties?.includes(duty));
  }
  return account.role === "halfway" || account.role === "dining" || account.role === "proshop" ? [account.role] : [];
}

export function hasDuty(account: Pick<Account, "role" | "duties">, duty: Duty): boolean {
  return dutiesOf(account).includes(duty);
}

/** Who approves and manages an account: the caddie master, the membership office, or the Club manager. */
export type Office = "caddies" | "members" | "staff";

/** Which office looks after an account, from its role, or from what it said at sign-up while waiting. */
export function officeFor(account: Pick<Account, "role" | "signedUpAs" | "graduationYear">): Office {
  switch (account.role) {
    case "caddie":
    case "rat":
    case "shack":
      return "caddies";
    case "member":
      return "members";
    case "pending":
    case "declined":
      // Accounts from before the member-or-caddie question only saved a grade.
      if (
        account.signedUpAs === "caddie" ||
        (account.signedUpAs === undefined && account.graduationYear !== undefined)
      ) {
        return "caddies";
      }
      return account.signedUpAs === "staff" ? "staff" : "members";
    default:
      return "staff";
  }
}

/** The offices an account runs. */
export function officesRunBy(account: Pick<Account, "role" | "duties">): Office[] {
  return [
    ...(account.role === "master" ? ["caddies" as const] : []),
    ...(hasDuty(account, "membership") ? ["members" as const] : []),
    ...(account.role === "manager" ? ["staff" as const] : []),
  ];
}

export interface Account {
  uid: string;
  name: string;
  email: string;
  role: Role;
  caddieNumber?: string; // only for caddies: which roster number this account belongs to
  signedUpAs?: SignUpChoice; // what they said they are while waiting for approval
  returningCaddie?: boolean; // caddies only: true if already on the roster from an earlier season
  previousNumber?: string; // returning caddies only: the number they say they had last summer, like "A-60"
  graduationYear?: number; // only for caddies who gave their year in school: when they finish high school
  favorites?: string[]; // caddie numbers this account starred, in the order they were starred
  favoritesSeason?: number; // the season the favorites' numbers belong to (they follow caddies to new numbers)
  lockerNumber?: string; // members only: where the pro shop delivers, saved the first time they ask for it
  duties?: Duty[]; // Club staff only: what they do, like the halfway house and the pro shop
}

export type SignUpChoice = "member" | "caddie" | "staff";

/** What a new account says about itself while waiting: a member, or a caddie with their graduation year. */
export interface SignUpAnswer {
  signedUpAs: SignUpChoice;
  graduationYear?: number;
  returningCaddie?: boolean;
  previousNumber?: string;
}

/** Roster entries whose "has an account" flag is out of date. */
export interface AccountFlagChanges {
  caddies: { number: string; hasAccount: boolean }[];
  rats: { id: string; hasAccount: boolean }[];
}

/**
 * Which roster entries need their "has an account" flag changed, so members know whether a request goes to the
 * caddie first. Removed caddies are left alone.
 */
export function accountFlagChanges(accounts: Account[], caddies: Caddie[], rats: Rat[]): AccountFlagChanges {
  const linkedNumbers = new Set(
    accounts.filter((account) => account.role === "caddie" && account.caddieNumber).map((a) => a.caddieNumber),
  );
  const ratUids = new Set(accounts.filter((account) => account.role === "rat").map((account) => account.uid));
  return {
    caddies: caddies
      .filter((caddie) => !caddie.removed && !!caddie.hasAccount !== linkedNumbers.has(caddie.number))
      .map((caddie) => ({ number: caddie.number, hasAccount: linkedNumbers.has(caddie.number) })),
    rats: rats
      .filter((rat) => !!rat.hasAccount !== ratUids.has(rat.id))
      .map((rat) => ({ id: rat.id, hasAccount: ratUids.has(rat.id) })),
  };
}

export interface AccountChanges {
  role: Role;
  caddieNumber?: string;
  /** Club staff only: their duties. */
  duties?: Duty[];
  /** A new caddie joining the roster under `caddieNumber` (the end of the B list) when approved. */
  newCaddie?: { name: string; graduationYear?: number };
}

/**
 * Signing in and managing accounts. The real app uses Firebase (see firebaseAccountService.ts); tests and copies
 * of the app with no Firebase set up use createLocalAccountService.
 */
export interface AccountService {
  /** Calls onChange with the signed-in account (or null when signed out) now and whenever it changes. */
  subscribe(onChange: (account: Account | null) => void, onError: (message: string) => void): () => void;
  signIn(): Promise<void>;
  signOut(): Promise<void>;
  /** While waiting for approval: member or caddie, and a caddie's year in school as a graduation year. */
  saveSignUpAnswer(answer: SignUpAnswer): Promise<void>;
  /** Saves the signed-in account's favorite caddies (caddie numbers), and the season those numbers belong to. */
  saveFavorites(caddieNumbers: string[], season?: number): Promise<void>;
  /** Saves the signed-in member's locker number, for pro shop deliveries. */
  saveLockerNumber(lockerNumber: string): Promise<void>;
  /** The current season (which ended seasons count only ratings after), kept up to date. */
  subscribeSeason(onChange: (season: SeasonInfo) => void, onError: (message: string) => void): () => void;
  /** How numbers changed at the end of each season after `afterSeason`, up to `throughSeason`, in order. */
  loadRenumberings(afterSeason: number, throughSeason: number): Promise<Record<string, string | null>[]>;
  /**
   * Caddie master only: ends the season. In one step: next season's roster, retired numbers, accounts moved to their
   * new numbers (or made Rats, or their access removed), a copy of the old roster, and the new season's start.
   */
  endSeason(plan: EndOfSeasonPlan, oldRoster: Caddie[]): Promise<void>;
  /** A declined account asks again: it goes back to waiting for approval. */
  requestAccessAgain(): Promise<void>;
  /** Every caddie on the roster this season, including removed ones, kept up to date. */
  subscribeToRoster(onChange: (caddies: Caddie[]) => void, onError: (message: string) => void): () => void;
  /** The Rats (college caddies) on the roster, kept up to date. Rats have no number. */
  subscribeToRats(onChange: (rats: Rat[]) => void, onError: (message: string) => void): () => void;
  /** Caddie master only: fixes a caddie's name. Their number and points stay the same. */
  renameCaddie(caddieNumber: string, name: string): Promise<void>;
  /** Caddie master only: takes a caddie off the roster. Their number isn't reused this season. */
  removeCaddie(caddieNumber: string): Promise<void>;
  removeRat(id: string): Promise<void>;
  /** Caddie master only: loads a whole roster at once (the sample now, the club's real roster later). */
  loadRoster(caddies: Caddie[], ratNames: string[]): Promise<void>;
  /** Caddie master only: every account, kept up to date. */
  subscribeToAllAccounts(onChange: (accounts: Account[]) => void, onError: (message: string) => void): () => void;
  /** Caddie master only: approve an account, change its role, or link it to a caddie number. */
  updateAccount(uid: string, changes: AccountChanges): Promise<void>;
  /** Caddie master only: corrects roster entries' "has an account" flags (see accountFlagChanges). */
  saveAccountFlags(changes: AccountFlagChanges): Promise<void>;
}

/**
 * Keeps accounts and the roster in memory. Starts signed in as `signedInAs` (or signed out), alongside any
 * `otherAccounts`, with the sample roster already loaded (or `roster`, if given).
 */
export function createLocalAccountService(
  signedInAs: Account | null,
  otherAccounts: Account[] = [],
  roster: { caddies: Caddie[]; ratNames: string[] } = { caddies: SAMPLE_ROSTER, ratNames: ROSTER_RAT_NAMES },
): AccountService {
  let accounts = signedInAs ? [signedInAs, ...otherAccounts] : [...otherAccounts];
  let currentUid = signedInAs?.uid ?? null;
  let caddies = [...roster.caddies];
  let nextRatId = 1;
  const newRat = (name: string): Rat => ({ id: `rat-${nextRatId++}`, name });
  let rats: Rat[] = [
    ...roster.ratNames.map(newRat),
    ...accounts.filter((account) => account.role === "rat").map((account) => ({ id: account.uid, name: account.name })),
  ];
  let season: SeasonInfo = FIRST_SEASON;
  const renumberings: Record<string, string | null>[] = []; // index n-1 holds season n's
  const seasonListeners = new Set<(season: SeasonInfo) => void>();
  const accountListeners = new Set<(account: Account | null) => void>();
  const listListeners = new Set<(accounts: Account[]) => void>();
  const ratListeners = new Set<(rats: Rat[]) => void>();
  const rosterListeners = new Set<(caddies: Caddie[]) => void>();
  const current = () => accounts.find((account) => account.uid === currentUid) ?? null;
  // In memory, the "has an account" flags are worked out from the accounts each time.
  const flaggedCaddies = () =>
    caddies.map((caddie) =>
      accounts.some((account) => account.role === "caddie" && account.caddieNumber === caddie.number)
        ? { ...caddie, hasAccount: true }
        : caddie,
    );
  const flaggedRats = () =>
    rats.map((rat) =>
      accounts.some((account) => account.role === "rat" && account.uid === rat.id) ? { ...rat, hasAccount: true } : rat,
    );
  const notify = () => {
    accountListeners.forEach((listener) => listener(current()));
    listListeners.forEach((listener) => listener(accounts));
    ratListeners.forEach((listener) => listener(flaggedRats()));
    rosterListeners.forEach((listener) => listener(flaggedCaddies()));
    seasonListeners.forEach((listener) => listener(season));
  };
  function addCaddieNow(caddie: Caddie) {
    if (caddies.some((existing) => existing.number === caddie.number)) {
      throw new Error(`${caddie.number} is already taken.`);
    }
    caddies = [...caddies, caddie];
  }

  return {
    subscribe(onChange) {
      accountListeners.add(onChange);
      onChange(current());
      return () => accountListeners.delete(onChange);
    },
    async signIn() {
      currentUid = signedInAs?.uid ?? null;
      notify();
    },
    async signOut() {
      currentUid = null;
      notify();
    },
    async saveSignUpAnswer({ signedUpAs, graduationYear, returningCaddie, previousNumber }) {
      accounts = accounts.map((account) =>
        account.uid === currentUid
          ? { ...account, signedUpAs, graduationYear, returningCaddie, previousNumber }
          : account,
      );
      notify();
    },
    async saveFavorites(favorites, season) {
      accounts = accounts.map((account) =>
        account.uid === currentUid
          ? { ...account, favorites, ...(season !== undefined && { favoritesSeason: season }) }
          : account,
      );
      notify();
    },
    async saveLockerNumber(lockerNumber) {
      accounts = accounts.map((account) => (account.uid === currentUid ? { ...account, lockerNumber } : account));
      notify();
    },
    async requestAccessAgain() {
      accounts = accounts.map((account) =>
        account.uid === currentUid && account.role === "declined" ? { ...account, role: "pending" } : account,
      );
      notify();
    },
    subscribeToRoster(onChange) {
      rosterListeners.add(onChange);
      onChange(flaggedCaddies());
      return () => rosterListeners.delete(onChange);
    },
    subscribeToRats(onChange) {
      ratListeners.add(onChange);
      onChange(flaggedRats());
      return () => ratListeners.delete(onChange);
    },
    async renameCaddie(caddieNumber, name) {
      caddies = caddies.map((caddie) => (caddie.number === caddieNumber ? { ...caddie, name } : caddie));
      notify();
    },
    async removeCaddie(caddieNumber) {
      caddies = caddies.map((caddie) => (caddie.number === caddieNumber ? { ...caddie, removed: true } : caddie));
      notify();
    },
    async removeRat(id) {
      rats = rats.filter((rat) => rat.id !== id);
      notify();
    },
    async loadRoster(newCaddies, ratNames) {
      newCaddies.forEach(addCaddieNow);
      rats = [...rats, ...ratNames.map(newRat)];
      notify();
    },
    subscribeToAllAccounts(onChange) {
      listListeners.add(onChange);
      onChange(accounts);
      return () => listListeners.delete(onChange);
    },
    async updateAccount(uid, changes) {
      const { newCaddie, caddieNumber } = changes;
      if (newCaddie && caddieNumber) {
        addCaddieNow({ number: caddieNumber, ...newCaddie });
      }
      // The Rats list follows the account's role, as in the database.
      const name = accounts.find((account) => account.uid === uid)?.name ?? "";
      rats = rats.filter((rat) => rat.id !== uid);
      if (changes.role === "rat") {
        rats = [...rats, { id: uid, name }];
      }
      accounts = accounts.map((account) =>
        account.uid === uid
          ? {
              ...account,
              role: changes.role,
              caddieNumber: changes.role === "caddie" ? changes.caddieNumber : undefined,
              duties: changes.role === "staff" ? (changes.duties ?? []) : undefined,
            }
          : account,
      );
      notify();
    },
    subscribeSeason(onChange) {
      seasonListeners.add(onChange);
      onChange(season);
      return () => seasonListeners.delete(onChange);
    },
    async loadRenumberings(afterSeason, throughSeason) {
      return renumberings.slice(afterSeason, throughSeason);
    },
    async endSeason(plan) {
      const nextNumbers = new Set(plan.caddies.map((caddie) => caddie.number));
      const retired = caddies
        .filter((caddie) => !nextNumbers.has(caddie.number) && plan.retiredNumbers.includes(caddie.number))
        .map((caddie) => ({ ...caddie, removed: true, retired: true }));
      caddies = [...plan.caddies, ...retired];
      for (const change of plan.accountChanges) {
        accounts = accounts.map((account) =>
          account.uid === change.uid
            ? {
                ...account,
                role: change.role,
                caddieNumber: change.role === "caddie" ? change.caddieNumber : undefined,
              }
            : account,
        );
        if (change.role === "rat") {
          rats = [...rats.filter((rat) => rat.id !== change.uid), { id: change.uid, name: change.name }];
        }
      }
      renumberings.push(plan.renumbering);
      season = { number: season.number + 1, startedAt: new Date().toISOString() };
      notify();
    },
    async saveAccountFlags() {
      // Nothing to save: the flags are always worked out from the accounts here.
    },
  };
}
