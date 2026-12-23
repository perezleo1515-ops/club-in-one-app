import type { FirebaseApp } from "firebase/app";
import {
  collection,
  deleteDoc,
  doc,
  getFirestore,
  onSnapshot,
  query,
  type QuerySnapshot,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  where,
  writeBatch,
} from "firebase/firestore";
import {
  DEFAULT_TEE_SHEET_SETTINGS,
  slotId,
  type NewTeeTime,
  type TeeSheetSettings,
  type TeeSlot,
  type TeeTime,
} from "./teeTimes";

/** A member others can add to their group. */
export interface DirectoryEntry {
  uid: string;
  name: string;
}

/**
 * Where the tee sheet is kept. The real app uses the shared Firestore database; tests and copies of the app with no
 * database keep it in memory.
 */
export interface TeeTimeStore {
  /** The pro's settings (the defaults until the pro saves their own), kept up to date. */
  subscribeSettings(onChange: (settings: TeeSheetSettings) => void, onError: (message: string) => void): () => void;
  /** The golf pro only. */
  saveSettings(settings: TeeSheetSettings): Promise<void>;
  /** What's taken or blocked on a day ("HH:MM" -> slot), kept up to date. Members see no names here. */
  subscribeSlots(
    date: string,
    onChange: (slots: Record<string, TeeSlot>) => void,
    onError: (message: string) => void,
  ): () => void;
  /** Tee times a member is in (booked or added as a partner) from today on. */
  subscribeMine(
    uid: string,
    today: string,
    onChange: (teeTimes: TeeTime[]) => void,
    onError: (message: string) => void,
  ): () => void;
  /** The golf pro only: every group on a day. */
  subscribeDay(date: string, onChange: (teeTimes: TeeTime[]) => void, onError: (message: string) => void): () => void;
  /** Books a time, unless someone took it meanwhile. Throws an Error with a message the member can read. */
  book(teeTime: NewTeeTime): Promise<void>;
  /** The member who booked it (or the pro) cancels, and the time opens again. */
  cancel(teeTime: TeeTime): Promise<void>;
  /** The golf pro only: blocks open times for an event. Times already taken are left alone; returns how many. */
  block(date: string, times: string[], label: string): Promise<number>;
  /** The golf pro only: opens a blocked time again. */
  unblock(date: string, time: string): Promise<void>;
  /** Members others can add to their group, kept up to date. */
  subscribeDirectory(onChange: (members: DirectoryEntry[]) => void, onError: (message: string) => void): () => void;
  /** A member puts their own name on the list, so partners can add them. */
  joinDirectory(member: DirectoryEntry): Promise<void>;
}

export const TIME_TAKEN = "Someone just booked that time. Please pick another.";

function playerUidsOf(teeTime: NewTeeTime): string[] {
  return teeTime.players.map((player) => player.uid).filter((uid): uid is string => uid !== null);
}

export function createLocalTeeTimeStore(
  initialSettings: TeeSheetSettings = DEFAULT_TEE_SHEET_SETTINGS,
  initialDirectory: DirectoryEntry[] = [],
): TeeTimeStore {
  let settings = initialSettings;
  let teeTimes: TeeTime[] = [];
  const slots = new Map<string, TeeSlot>(); // slotId -> slot
  let directory = [...initialDirectory];
  const listeners = new Set<() => void>();
  const notify = () => listeners.forEach((listener) => listener());
  const listen = (send: () => void) => {
    listeners.add(send);
    send();
    return () => {
      listeners.delete(send);
    };
  };
  return {
    subscribeSettings: (onChange) => listen(() => onChange(settings)),
    async saveSettings(next) {
      settings = next;
      notify();
    },
    subscribeSlots: (date, onChange) =>
      listen(() =>
        onChange(Object.fromEntries([...slots.values()].filter((slot) => slot.date === date).map((s) => [s.time, s]))),
      ),
    subscribeMine: (uid, today, onChange) =>
      listen(() => onChange(teeTimes.filter((teeTime) => teeTime.playerUids.includes(uid) && teeTime.date >= today))),
    subscribeDay: (date, onChange) => listen(() => onChange(teeTimes.filter((teeTime) => teeTime.date === date))),
    async book(teeTime) {
      const id = slotId(teeTime.date, teeTime.time);
      if (slots.has(id)) {
        throw new Error(TIME_TAKEN);
      }
      const saved: TeeTime = {
        ...teeTime,
        id: crypto.randomUUID(),
        playerUids: playerUidsOf(teeTime),
        createdAt: new Date().toISOString(),
      };
      teeTimes = [...teeTimes, saved];
      slots.set(id, { date: teeTime.date, time: teeTime.time, teeTimeId: saved.id });
      notify();
    },
    async cancel(teeTime) {
      teeTimes = teeTimes.filter((other) => other.id !== teeTime.id);
      const id = slotId(teeTime.date, teeTime.time);
      if (slots.get(id)?.teeTimeId === teeTime.id) {
        slots.delete(id);
      }
      notify();
    },
    async block(date, times, label) {
      const open = times.filter((time) => !slots.has(slotId(date, time)));
      open.forEach((time) => slots.set(slotId(date, time), { date, time, blocked: label }));
      notify();
      return open.length;
    },
    async unblock(date, time) {
      if (slots.get(slotId(date, time))?.blocked !== undefined) {
        slots.delete(slotId(date, time));
      }
      notify();
    },
    subscribeDirectory: (onChange) => listen(() => onChange(directory)),
    async joinDirectory(member) {
      directory = [...directory.filter((other) => other.uid !== member.uid), member];
      notify();
    },
  };
}

type StoredTeeTime = Omit<TeeTime, "id" | "createdAt"> & { createdAt: Timestamp | null };

export function createFirestoreTeeTimeStore(app: FirebaseApp): TeeTimeStore {
  const db = getFirestore(app);
  const settingsRef = doc(db, "teeSheetSettings", "main");
  const slots = collection(db, "teeSlots");
  const teeTimes = collection(db, "teeTimes");
  const directory = collection(db, "memberDirectory");
  const failed = (message: string) => () => {
    throw new Error(message);
  };
  const toTeeTimes = (onChange: (teeTimes: TeeTime[]) => void) => (snapshot: QuerySnapshot) =>
    onChange(
      snapshot.docs.map((teeTimeDoc) => {
        const data = teeTimeDoc.data({ serverTimestamps: "estimate" }) as StoredTeeTime;
        return { ...data, id: teeTimeDoc.id, createdAt: (data.createdAt ?? Timestamp.now()).toDate().toISOString() };
      }),
    );

  return {
    subscribeSettings(onChange, onError) {
      return onSnapshot(
        settingsRef,
        (snapshot) => onChange({ ...DEFAULT_TEE_SHEET_SETTINGS, ...(snapshot.data() as Partial<TeeSheetSettings>) }),
        () => onError("Couldn't load the tee sheet. Check your internet connection, then reload the page."),
      );
    },
    saveSettings: (settings) =>
      setDoc(settingsRef, settings).catch(failed("Couldn't save. Check your internet connection and try again.")),
    subscribeSlots(date, onChange, onError) {
      return onSnapshot(
        query(slots, where("date", "==", date)),
        (snapshot) =>
          onChange(
            Object.fromEntries(snapshot.docs.map((slotDoc) => [slotDoc.data().time, slotDoc.data() as TeeSlot])),
          ),
        () => onError("Couldn't load open times. Check your internet connection, then reload the page."),
      );
    },
    subscribeMine(uid, today, onChange, onError) {
      // Filtered to upcoming here, since filtering on both in the database would need a separate index.
      return onSnapshot(
        query(teeTimes, where("playerUids", "array-contains", uid)),
        toTeeTimes((mine) => onChange(mine.filter((teeTime) => teeTime.date >= today))),
        () => onError("Couldn't load your tee times. Check your internet connection, then reload the page."),
      );
    },
    subscribeDay(date, onChange, onError) {
      return onSnapshot(query(teeTimes, where("date", "==", date)), toTeeTimes(onChange), () =>
        onError("Couldn't load the tee sheet. Check your internet connection, then reload the page."),
      );
    },
    async book(teeTime) {
      const slotRef = doc(slots, slotId(teeTime.date, teeTime.time));
      const teeTimeRef = doc(teeTimes);
      let taken = false;
      try {
        // The time and the group are saved together, and only if nobody has the time yet.
        await runTransaction(db, async (transaction) => {
          taken = (await transaction.get(slotRef)).exists();
          if (taken) {
            return;
          }
          transaction.set(teeTimeRef, { ...teeTime, playerUids: playerUidsOf(teeTime), createdAt: serverTimestamp() });
          transaction.set(slotRef, { date: teeTime.date, time: teeTime.time, teeTimeId: teeTimeRef.id });
        });
      } catch {
        throw new Error("Your tee time couldn't be booked. Check your signal and try again.");
      }
      if (taken) {
        throw new Error(TIME_TAKEN);
      }
    },
    async cancel(teeTime) {
      const batch = writeBatch(db);
      batch.delete(doc(teeTimes, teeTime.id));
      batch.delete(doc(slots, slotId(teeTime.date, teeTime.time)));
      await batch.commit().catch(failed("Couldn't cancel. Check your signal and try again."));
    },
    async block(date, times, label) {
      // Each block is its own small step, so a time someone books meanwhile is just skipped.
      const results = await Promise.all(
        times.map((time) =>
          runTransaction(db, async (transaction) => {
            const slotRef = doc(slots, slotId(date, time));
            if ((await transaction.get(slotRef)).exists()) {
              return 0;
            }
            transaction.set(slotRef, { date, time, blocked: label });
            return 1;
          }),
        ),
      ).catch(failed("Couldn't block those times. Check your internet connection and try again."));
      return results.reduce<number>((sum, added) => sum + added, 0);
    },
    unblock: (date, time) =>
      deleteDoc(doc(slots, slotId(date, time))).catch(failed("Couldn't open that time. Try again.")),
    subscribeDirectory(onChange, onError) {
      return onSnapshot(
        directory,
        (snapshot) => onChange(snapshot.docs.map((entry) => ({ uid: entry.id, name: entry.data().name as string }))),
        () => onError("Couldn't load the list of members."),
      );
    },
    joinDirectory: (member) =>
      setDoc(doc(directory, member.uid), { name: member.name }).catch(failed("Couldn't join the member list.")),
  };
}
