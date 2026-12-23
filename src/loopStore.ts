import type { FirebaseApp } from "firebase/app";
import {
  collection,
  deleteDoc,
  doc,
  getFirestore,
  increment,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from "firebase/firestore";
import type { LoopAssignment, LoopGroup, RollCallEntry } from "./loops";

export type NewLoopGroup = Pick<LoopGroup, "date" | "time" | "memberName" | "caddiesNeeded">;

/**
 * Where the day's roll call and groups are kept. The real app uses the shared Firestore database; tests and copies of
 * the app with no database keep them in memory. Every change is the caddie master's.
 */
export interface LoopStore {
  subscribeDay(
    date: string,
    onRollCall: (entries: RollCallEntry[]) => void,
    onGroups: (groups: LoopGroup[]) => void,
    onError: (message: string) => void,
  ): () => void;
  checkIn(date: string, caddie: { caddieKey: string; caddieName: string }): Promise<void>;
  /** Takes back a check-in made by mistake (only before the caddie's first loop). */
  undoCheckIn(date: string, caddieKey: string): Promise<void>;
  /** Adds a group, optionally with caddies already going out with it (a confirmed request). */
  addGroup(group: NewLoopGroup, assignments?: LoopAssignment[]): Promise<void>;
  /** Sends a caddie out with a group. */
  assign(group: LoopGroup, caddie: { caddieKey: string; caddieName: string }, double: boolean): Promise<void>;
  /** Takes a caddie back off a group (a mistake), returning them to where they were in line. */
  unassign(group: LoopGroup, caddieKey: string): Promise<void>;
  /** The caddie is back from their loop and rejoins the line at the back. */
  markBack(date: string, caddieKey: string): Promise<void>;
  /** Removes a group that has no caddies yet. */
  removeGroup(group: LoopGroup): Promise<void>;
}

export function createLocalLoopStore(): LoopStore {
  let rollCall: (RollCallEntry & { date: string })[] = [];
  let groups: LoopGroup[] = [];
  const listeners = new Set<() => void>();
  const notify = () => listeners.forEach((listener) => listener());
  const now = () => new Date().toISOString();
  const updateEntry = (date: string, caddieKey: string, change: (entry: RollCallEntry) => Partial<RollCallEntry>) => {
    rollCall = rollCall.map((entry) =>
      entry.date === date && entry.caddieKey === caddieKey ? { ...entry, ...change(entry) } : entry,
    );
  };
  return {
    subscribeDay(date, onRollCall, onGroups) {
      const send = () => {
        onRollCall(rollCall.filter((entry) => entry.date === date));
        onGroups(groups.filter((group) => group.date === date));
      };
      listeners.add(send);
      send();
      return () => {
        listeners.delete(send);
      };
    },
    async checkIn(date, caddie) {
      if (!rollCall.some((entry) => entry.date === date && entry.caddieKey === caddie.caddieKey)) {
        rollCall = [
          ...rollCall,
          { ...caddie, date, checkedInAt: now(), status: "available", loops: 0, returnedAt: null },
        ];
      }
      notify();
    },
    async undoCheckIn(date, caddieKey) {
      rollCall = rollCall.filter(
        (entry) => !(entry.date === date && entry.caddieKey === caddieKey && entry.loops === 0),
      );
      notify();
    },
    async addGroup(group, assignments = []) {
      groups = [...groups, { ...group, id: crypto.randomUUID(), assignments, createdAt: now() }];
      assignments.forEach((assignment) =>
        updateEntry(group.date, assignment.caddieKey, (entry) => ({ status: "out", loops: entry.loops + 1 })),
      );
      notify();
    },
    async assign(group, caddie, double) {
      groups = groups.map((other) =>
        other.id === group.id ? { ...other, assignments: [...other.assignments, { ...caddie, double }] } : other,
      );
      updateEntry(group.date, caddie.caddieKey, (entry) => ({ status: "out", loops: entry.loops + 1 }));
      notify();
    },
    async unassign(group, caddieKey) {
      groups = groups.map((other) =>
        other.id === group.id
          ? { ...other, assignments: other.assignments.filter((assignment) => assignment.caddieKey !== caddieKey) }
          : other,
      );
      updateEntry(group.date, caddieKey, (entry) => ({ status: "available", loops: Math.max(0, entry.loops - 1) }));
      notify();
    },
    async markBack(date, caddieKey) {
      updateEntry(date, caddieKey, () => ({ status: "available", returnedAt: now() }));
      notify();
    },
    async removeGroup(group) {
      groups = groups.filter((other) => other.id !== group.id || other.assignments.length > 0);
      notify();
    },
  };
}

type Stored<T> = Omit<T, "checkedInAt" | "returnedAt" | "createdAt"> & Record<string, unknown>;

const toIso = (value: unknown): string | null =>
  value instanceof Timestamp
    ? value.toDate().toISOString()
    : value === null || value === undefined
      ? null
      : String(value);

export function createFirestoreLoopStore(app: FirebaseApp): LoopStore {
  const db = getFirestore(app);
  const rollCall = collection(db, "rollCall");
  const loopGroups = collection(db, "loopGroups");
  const entryRef = (date: string, caddieKey: string) => doc(rollCall, `${date}_${caddieKey}`);
  async function saving(action: () => Promise<unknown>) {
    try {
      await action();
    } catch {
      throw new Error("Couldn't save. Check your internet connection and try again.");
    }
  }
  return {
    subscribeDay(date, onRollCall, onGroups, onError) {
      const failed = () =>
        onError("Couldn't load today's board. Check your internet connection, then reload the page.");
      const stopRollCall = onSnapshot(
        query(rollCall, where("date", "==", date)),
        (snapshot) =>
          onRollCall(
            snapshot.docs.map((entryDoc) => {
              const data = entryDoc.data({ serverTimestamps: "estimate" }) as Stored<RollCallEntry>;
              return {
                caddieKey: data.caddieKey as string,
                caddieName: data.caddieName as string,
                status: data.status as RollCallEntry["status"],
                loops: data.loops as number,
                checkedInAt: toIso(data.checkedInAt) ?? new Date().toISOString(),
                returnedAt: toIso(data.returnedAt),
              };
            }),
          ),
        failed,
      );
      const stopGroups = onSnapshot(
        query(loopGroups, where("date", "==", date)),
        (snapshot) =>
          onGroups(
            snapshot.docs.map((groupDoc) => {
              const data = groupDoc.data({ serverTimestamps: "estimate" }) as Stored<LoopGroup>;
              return {
                id: groupDoc.id,
                date: data.date as string,
                time: data.time as string,
                memberName: data.memberName as string,
                caddiesNeeded: data.caddiesNeeded as number,
                assignments: (data.assignments as LoopAssignment[]) ?? [],
                createdAt: toIso(data.createdAt) ?? new Date().toISOString(),
              };
            }),
          ),
        failed,
      );
      return () => {
        stopRollCall();
        stopGroups();
      };
    },
    checkIn: (date, caddie) =>
      saving(() =>
        setDoc(entryRef(date, caddie.caddieKey), {
          ...caddie,
          date,
          checkedInAt: serverTimestamp(),
          status: "available",
          loops: 0,
          returnedAt: null,
        }),
      ),
    undoCheckIn: (date, caddieKey) => saving(() => deleteDoc(entryRef(date, caddieKey))),
    addGroup: (group, assignments = []) =>
      saving(() => {
        const batch = writeBatch(db);
        batch.set(doc(loopGroups), { ...group, assignments, createdAt: serverTimestamp() });
        assignments.forEach((assignment) =>
          batch.update(entryRef(group.date, assignment.caddieKey), { status: "out", loops: increment(1) }),
        );
        return batch.commit();
      }),
    assign: (group, caddie, double) =>
      saving(() => {
        // The group and the caddie's day change together, so the board never shows a caddie in two places.
        const batch = writeBatch(db);
        batch.update(doc(loopGroups, group.id), { assignments: [...group.assignments, { ...caddie, double }] });
        batch.update(entryRef(group.date, caddie.caddieKey), { status: "out", loops: increment(1) });
        return batch.commit();
      }),
    unassign: (group, caddieKey) =>
      saving(() => {
        const batch = writeBatch(db);
        batch.update(doc(loopGroups, group.id), {
          assignments: group.assignments.filter((assignment) => assignment.caddieKey !== caddieKey),
        });
        batch.update(entryRef(group.date, caddieKey), { status: "available", loops: increment(-1) });
        return batch.commit();
      }),
    markBack: (date, caddieKey) =>
      saving(() => updateDoc(entryRef(date, caddieKey), { status: "available", returnedAt: serverTimestamp() })),
    removeGroup: (group) => saving(() => deleteDoc(doc(loopGroups, group.id))),
  };
}
