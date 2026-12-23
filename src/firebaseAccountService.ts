import type { FirebaseApp } from "firebase/app";
import { GoogleAuthProvider, getAuth, onAuthStateChanged, signInWithPopup, signOut } from "firebase/auth";
import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getFirestore,
  onSnapshot,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  writeBatch,
} from "firebase/firestore";
import type { Account, AccountService, Duty, Role, SignUpChoice } from "./accounts";
import { FIRST_SEASON } from "./season";
import type { Caddie, Rat } from "./roster";

interface StoredAccount {
  name: string;
  email: string;
  role: Role;
  caddieNumber?: string;
  signedUpAs?: SignUpChoice;
  returningCaddie?: boolean;
  previousNumber?: string;
  graduationYear?: number;
  favorites?: string[];
  favoritesSeason?: number;
  lockerNumber?: string;
  duties?: Duty[];
}

const MAX_NAME_LENGTH = 80;

function toAccount(uid: string, data: StoredAccount): Account {
  return {
    uid,
    name: data.name,
    email: data.email,
    role: data.role,
    caddieNumber: data.caddieNumber,
    signedUpAs: data.signedUpAs,
    returningCaddie: data.returningCaddie,
    previousNumber: data.previousNumber,
    graduationYear: data.graduationYear,
    favorites: data.favorites,
    favoritesSeason: data.favoritesSeason,
    lockerNumber: data.lockerNumber,
    duties: data.duties,
  };
}

/** A roster entry as the database stores it: the number is the document's name. */
function storedCaddie(caddie: Caddie) {
  return {
    name: caddie.name,
    ...(caddie.graduationYear !== undefined && { graduationYear: caddie.graduationYear }),
    ...(caddie.secondYearB && { secondYearB: true }),
    addedAt: serverTimestamp(),
  };
}

/**
 * What to tell someone whose sign-in failed, from Firebase's error code, or null when there's nothing to report
 * (they closed the sign-in window). Unknown codes are shown, so a problem can be looked up.
 */
export function signInErrorMessage(code: string | undefined): string | null {
  switch (code) {
    case "auth/popup-closed-by-user":
    case "auth/cancelled-popup-request":
      return null;
    case "auth/popup-blocked":
      return "Your browser blocked the sign-in window. Allow pop-ups for this site and try again.";
    case "auth/network-request-failed":
      return "Sign-in couldn't reach Google. Check your internet connection and try again.";
    case "auth/configuration-not-found":
    case "auth/operation-not-allowed":
      return "Google sign-in isn't turned on for this app yet. Please tell the caddie master.";
    case "auth/unauthorized-domain":
      return "Sign-in isn't allowed from this web address yet. Please tell the caddie master.";
    default:
      return `Sign-in didn't work (${code ?? "unknown error"}). Try again, and tell the caddie master if it keeps happening.`;
  }
}

/**
 * Sign in with Google. Each person gets a users/{uid} document that starts as "waiting for approval".
 * Rats also get a rats/{uid} document with just their name, because caddies can't read the accounts (they hold
 * everyone's email) but do need the Rats on their roster. New caddies get a caddies/{number} document, so everyone's
 * roster includes them.
 */
export function createFirebaseAccountService(app: FirebaseApp): AccountService {
  const auth = getAuth(app);
  const db = getFirestore(app);

  return {
    subscribe(onChange, onError) {
      let stopWatchingAccount = () => {};
      const stopWatchingSignIn = onAuthStateChanged(auth, async (user) => {
        stopWatchingAccount();
        if (!user) {
          onChange(null);
          return;
        }
        const accountRef = doc(db, "users", user.uid);
        try {
          if (!(await getDoc(accountRef)).exists()) {
            await setDoc(accountRef, {
              name: (user.displayName || user.email || "New member").slice(0, MAX_NAME_LENGTH),
              email: user.email,
              role: "pending",
              createdAt: serverTimestamp(),
            });
          }
        } catch {
          onError("Couldn't set up your account. Check your internet connection, then reload the page.");
          return;
        }
        // Keep watching, so an approval from the caddie master shows up without a reload.
        stopWatchingAccount = onSnapshot(
          accountRef,
          (snapshot) => {
            const data = snapshot.data() as StoredAccount | undefined;
            if (data) {
              onChange(toAccount(user.uid, data));
            }
          },
          () => onError("Couldn't load your account. Check your internet connection, then reload the page."),
        );
      });
      return () => {
        stopWatchingSignIn();
        stopWatchingAccount();
      };
    },
    async signIn() {
      try {
        await signInWithPopup(auth, new GoogleAuthProvider());
      } catch (error) {
        const message = signInErrorMessage((error as { code?: string }).code);
        if (message) {
          throw new Error(message);
        }
      }
    },
    async signOut() {
      await signOut(auth);
    },
    subscribeToAllAccounts(onChange, onError) {
      return onSnapshot(
        collection(db, "users"),
        (snapshot) => onChange(snapshot.docs.map((d) => toAccount(d.id, d.data() as StoredAccount))),
        () => onError("Couldn't load accounts. Check your internet connection, then reload the page."),
      );
    },
    async saveSignUpAnswer({ signedUpAs, graduationYear, returningCaddie, previousNumber }) {
      const user = auth.currentUser;
      if (!user) {
        throw new Error("Sign in first.");
      }
      await updateDoc(doc(db, "users", user.uid), {
        signedUpAs,
        graduationYear: graduationYear ?? deleteField(),
        returningCaddie: returningCaddie ?? deleteField(),
        previousNumber: previousNumber ?? deleteField(),
      });
    },
    async saveFavorites(favorites, season) {
      const user = auth.currentUser;
      if (!user) {
        throw new Error("Sign in first.");
      }
      await updateDoc(doc(db, "users", user.uid), {
        favorites,
        ...(season !== undefined && { favoritesSeason: season }),
      });
    },
    async saveLockerNumber(lockerNumber) {
      const user = auth.currentUser;
      if (!user) {
        throw new Error("Sign in first.");
      }
      await updateDoc(doc(db, "users", user.uid), { lockerNumber });
    },
    subscribeSeason(onChange, onError) {
      return onSnapshot(
        doc(db, "seasonInfo", "current"),
        (snapshot) => {
          const data = snapshot.data({ serverTimestamps: "estimate" }) as
            { number: number; startedAt: Timestamp | null } | undefined;
          onChange(
            data
              ? { number: data.number, startedAt: (data.startedAt ?? Timestamp.now()).toDate().toISOString() }
              : FIRST_SEASON,
          );
        },
        () => onError("Couldn't load the season. Check your internet connection, then reload the page."),
      );
    },
    async loadRenumberings(afterSeason, throughSeason) {
      const seasons = [];
      for (let number = afterSeason + 1; number <= throughSeason; number++) {
        const saved = await getDoc(doc(db, "seasons", String(number)));
        seasons.push((saved.data()?.renumbering as Record<string, string | null> | undefined) ?? {});
      }
      return seasons;
    },
    async endSeason(plan, oldRoster) {
      const seasonRef = doc(db, "seasonInfo", "current");
      const current = await getDoc(seasonRef);
      const nextNumber = ((current.data()?.number as number | undefined) ?? 0) + 1;
      const user = auth.currentUser;
      // Everything in one step, so the roster, accounts, and season never disagree. (Firestore allows up to 500
      // changes in one step: enough for a club's roster and its caddies' accounts.)
      const batch = writeBatch(db);
      batch.set(seasonRef, { number: nextNumber, startedAt: serverTimestamp() });
      batch.set(doc(db, "seasons", String(nextNumber)), {
        startedAt: serverTimestamp(),
        endedByUid: user?.uid ?? "",
        renumbering: plan.renumbering,
        // A copy of the roster as it was, in case anything ever needs checking.
        previousRoster: oldRoster.map((caddie) => ({
          number: caddie.number,
          name: caddie.name,
          ...(caddie.graduationYear !== undefined && { graduationYear: caddie.graduationYear }),
          ...(caddie.secondYearB && { secondYearB: true }),
          ...(caddie.removed && { removed: true }),
        })),
      });
      for (const caddie of plan.caddies) {
        batch.set(doc(db, "caddies", caddie.number), {
          ...storedCaddie(caddie),
          ...(caddie.hasAccount && { hasAccount: true }),
          season: nextNumber,
        });
      }
      const oldNames = new Map(oldRoster.map((caddie) => [caddie.number, caddie.name]));
      for (const number of plan.retiredNumbers) {
        batch.set(doc(db, "caddies", number), {
          name: oldNames.get(number) ?? number,
          removed: true,
          retired: true,
          addedAt: serverTimestamp(),
          season: nextNumber,
        });
      }
      for (const change of plan.accountChanges) {
        batch.update(doc(db, "users", change.uid), {
          role: change.role,
          caddieNumber: change.role === "caddie" && change.caddieNumber ? change.caddieNumber : deleteField(),
        });
        if (change.role === "rat") {
          batch.set(doc(db, "rats", change.uid), { name: change.name, hasAccount: true });
        }
      }
      await batch.commit();
    },
    async requestAccessAgain() {
      const user = auth.currentUser;
      if (!user) {
        throw new Error("Sign in first.");
      }
      await updateDoc(doc(db, "users", user.uid), { role: "pending" });
    },
    subscribeToRoster(onChange, onError) {
      return onSnapshot(
        collection(db, "caddies"),
        (snapshot) =>
          onChange(
            snapshot.docs.map((d): Caddie => {
              const data = d.data() as Omit<Caddie, "number">;
              return {
                number: d.id,
                name: data.name,
                graduationYear: data.graduationYear,
                secondYearB: data.secondYearB,
                removed: data.removed,
                hasAccount: data.hasAccount,
                retired: data.retired,
              };
            }),
          ),
        () => onError("Couldn't load the roster. Check your internet connection, then reload the page."),
      );
    },
    subscribeToRats(onChange, onError) {
      return onSnapshot(
        collection(db, "rats"),
        (snapshot) =>
          onChange(
            snapshot.docs.map((d): Rat => {
              const data = d.data() as Omit<Rat, "id">;
              return { id: d.id, name: data.name, hasAccount: data.hasAccount };
            }),
          ),
        () => onError("Couldn't load the Rats. Check your internet connection, then reload the page."),
      );
    },
    async renameCaddie(caddieNumber, name) {
      await updateDoc(doc(db, "caddies", caddieNumber), { name });
    },
    async removeCaddie(caddieNumber) {
      await updateDoc(doc(db, "caddies", caddieNumber), { removed: true });
    },
    async removeRat(id) {
      await deleteDoc(doc(db, "rats", id));
    },
    async loadRoster(caddies, ratNames) {
      const batch = writeBatch(db);
      caddies.forEach((caddie) => batch.set(doc(db, "caddies", caddie.number), storedCaddie(caddie)));
      ratNames.forEach((name) => batch.set(doc(collection(db, "rats")), { name }));
      await batch.commit();
    },
    async updateAccount(uid, changes) {
      const accountRef = doc(db, "users", uid);
      const { name, role: oldRole } = (await getDoc(accountRef)).data() as StoredAccount;
      // The account and the Rats list change together, so the roster never disagrees with the account.
      const batch = writeBatch(db);
      batch.update(accountRef, {
        role: changes.role,
        caddieNumber: changes.role === "caddie" && changes.caddieNumber ? changes.caddieNumber : deleteField(),
        duties: changes.role === "staff" ? (changes.duties ?? []) : deleteField(),
      });
      // Only the caddie master's changes touch the Rats list: becoming a Rat, or stopping being one.
      const ratRef = doc(db, "rats", uid);
      if (changes.role === "rat") {
        batch.set(ratRef, { name });
      } else if (oldRole === "rat") {
        batch.delete(ratRef);
      }
      // Someone who stops being a member leaves the list partners pick from when booking a tee time.
      if (oldRole === "member" && changes.role !== "member") {
        batch.delete(doc(db, "memberDirectory", uid));
      }
      // A new caddie joins the end of the B list. The rules refuse a number that's already taken.
      if (changes.newCaddie && changes.caddieNumber) {
        batch.set(
          doc(db, "caddies", changes.caddieNumber),
          storedCaddie({ number: changes.caddieNumber, ...changes.newCaddie }),
        );
      }
      await batch.commit();
    },
    async saveAccountFlags({ caddies, rats }) {
      const batch = writeBatch(db);
      caddies.forEach(({ number, hasAccount }) => batch.update(doc(db, "caddies", number), { hasAccount }));
      rats.forEach(({ id, hasAccount }) => batch.update(doc(db, "rats", id), { hasAccount }));
      await batch.commit();
    },
  };
}
