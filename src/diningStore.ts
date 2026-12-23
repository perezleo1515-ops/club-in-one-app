import type { FirebaseApp } from "firebase/app";
import {
  collection,
  doc,
  getFirestore,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from "firebase/firestore";
import { hasDuty, type Account } from "./accounts";
import {
  DEFAULT_DINING_SETTINGS,
  seatingId,
  type DiningSettings,
  type NewReservation,
  type Reservation,
} from "./dining";

/**
 * Where dinner reservations are kept. The real app uses the shared Firestore database; tests and copies of the app
 * with no database keep them in memory.
 */
export interface DiningStore {
  /** The clubhouse's settings (the defaults until staff save their own), kept up to date. */
  subscribeSettings(onChange: (settings: DiningSettings) => void, onError: (message: string) => void): () => void;
  /** Clubhouse staff only. */
  saveSettings(settings: DiningSettings): Promise<void>;
  /** How many guests are booked at each seating on a night ("HH:MM" -> guests), kept up to date. */
  subscribeSeatings(
    date: string,
    onChange: (guestsByTime: Record<string, number>) => void,
    onError: (message: string) => void,
  ): () => void;
  /** A member's own reservations, or every reservation from today on for clubhouse staff. */
  subscribeReservations(
    account: Account,
    today: string,
    onChange: (reservations: Reservation[]) => void,
    onError: (message: string) => void,
  ): () => void;
  /** Books a table, unless the seating filled up meanwhile. Throws an Error with a message the member can read. */
  book(reservation: NewReservation, maxGuestsPerSeating: number): Promise<void>;
  /** Cancels a reservation and frees its seats. The clubhouse cancelling tells the member. */
  cancel(reservation: Reservation, by: "member" | "clubhouse"): Promise<void>;
  /** The member has seen that the clubhouse cancelled. */
  markSeen(reservation: Reservation): Promise<void>;
}

export const SEATING_FILLED = "That time just filled up. Please pick another time.";

export function createLocalDiningStore(initialSettings: DiningSettings = DEFAULT_DINING_SETTINGS): DiningStore {
  let settings = initialSettings;
  let reservations: Reservation[] = [];
  const guests = new Map<string, number>(); // seatingId -> guests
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
    subscribeSeatings: (date, onChange) =>
      listen(() =>
        onChange(
          Object.fromEntries(
            [...guests.entries()]
              .filter(([id]) => id.startsWith(`${date}_`))
              .map(([id, count]) => [`${id.slice(11, 13)}:${id.slice(13)}`, count]),
          ),
        ),
      ),
    subscribeReservations: (account, today, onChange) =>
      listen(() =>
        onChange(
          reservations.filter((reservation) =>
            hasDuty(account, "dining") ? reservation.date >= today : reservation.memberUid === account.uid,
          ),
        ),
      ),
    async book(reservation, maxGuestsPerSeating) {
      const id = seatingId(reservation.date, reservation.time);
      const booked = guests.get(id) ?? 0;
      if (booked + reservation.partySize > maxGuestsPerSeating) {
        throw new Error(SEATING_FILLED);
      }
      guests.set(id, booked + reservation.partySize);
      reservations = [
        ...reservations,
        {
          ...reservation,
          id: crypto.randomUUID(),
          status: "booked",
          memberUnseen: false,
          createdAt: new Date().toISOString(),
        },
      ];
      notify();
    },
    async cancel(reservation, by) {
      const saved = reservations.find((other) => other.id === reservation.id);
      if (!saved || saved.status !== "booked") {
        return;
      }
      const id = seatingId(saved.date, saved.time);
      guests.set(id, Math.max(0, (guests.get(id) ?? 0) - saved.partySize));
      reservations = reservations.map((other) =>
        other.id === saved.id
          ? { ...other, status: "cancelled", cancelledBy: by, memberUnseen: by === "clubhouse" }
          : other,
      );
      notify();
    },
    async markSeen(reservation) {
      reservations = reservations.map((other) =>
        other.id === reservation.id ? { ...other, memberUnseen: false } : other,
      );
      notify();
    },
  };
}

type StoredReservation = Omit<Reservation, "id" | "createdAt"> & { createdAt: Timestamp | null };

export function createFirestoreDiningStore(app: FirebaseApp): DiningStore {
  const db = getFirestore(app);
  const settingsRef = doc(db, "diningSettings", "main");
  const seatings = collection(db, "diningSeatings");
  const reservations = collection(db, "diningReservations");
  const failed = (message: string) => () => {
    throw new Error(message);
  };

  return {
    subscribeSettings(onChange, onError) {
      return onSnapshot(
        settingsRef,
        (snapshot) => onChange({ ...DEFAULT_DINING_SETTINGS, ...(snapshot.data() as Partial<DiningSettings>) }),
        () => onError("Couldn't load the clubhouse's hours. Check your internet connection, then reload the page."),
      );
    },
    saveSettings: (settings) =>
      setDoc(settingsRef, settings).catch(failed("Couldn't save. Check your internet connection and try again.")),
    subscribeSeatings(date, onChange, onError) {
      return onSnapshot(
        query(seatings, where("date", "==", date)),
        (snapshot) =>
          onChange(
            Object.fromEntries(
              snapshot.docs.map((seating) => {
                const data = seating.data() as { time: string; guests: number };
                return [data.time, data.guests];
              }),
            ),
          ),
        () => onError("Couldn't load open times. Check your internet connection, then reload the page."),
      );
    },
    subscribeReservations(account, today, onChange, onError) {
      const visible = hasDuty(account, "dining")
        ? query(reservations, where("date", ">=", today))
        : query(reservations, where("memberUid", "==", account.uid));
      return onSnapshot(
        visible,
        (snapshot) =>
          onChange(
            snapshot.docs.map((reservationDoc) => {
              const data = reservationDoc.data({ serverTimestamps: "estimate" }) as StoredReservation;
              return {
                ...data,
                id: reservationDoc.id,
                createdAt: (data.createdAt ?? Timestamp.now()).toDate().toISOString(),
              };
            }),
          ),
        () => onError("Couldn't load reservations. Check your internet connection, then reload the page."),
      );
    },
    async book(reservation, maxGuestsPerSeating) {
      const seatingRef = doc(seatings, seatingId(reservation.date, reservation.time));
      const reservationRef = doc(reservations);
      let filled = false;
      try {
        // The seat count and the reservation change together, so two members can't take the last seats at once.
        await runTransaction(db, async (transaction) => {
          filled = false;
          const seating = await transaction.get(seatingRef);
          const booked = (seating.data()?.guests as number | undefined) ?? 0;
          if (booked + reservation.partySize > maxGuestsPerSeating) {
            filled = true;
            return;
          }
          transaction.set(reservationRef, {
            ...reservation,
            status: "booked",
            memberUnseen: false,
            createdAt: serverTimestamp(),
          });
          transaction.set(seatingRef, {
            date: reservation.date,
            time: reservation.time,
            guests: booked + reservation.partySize,
            lastReservationId: reservationRef.id,
          });
        });
      } catch {
        throw new Error("Your reservation couldn't be made. Check your signal and try again.");
      }
      if (filled) {
        throw new Error(SEATING_FILLED);
      }
    },
    async cancel(reservation, by) {
      const seatingRef = doc(seatings, seatingId(reservation.date, reservation.time));
      const reservationRef = doc(reservations, reservation.id);
      try {
        await runTransaction(db, async (transaction) => {
          const saved = await transaction.get(reservationRef);
          const seating = await transaction.get(seatingRef);
          if ((saved.data() as StoredReservation | undefined)?.status !== "booked") {
            return;
          }
          transaction.update(reservationRef, {
            status: "cancelled",
            cancelledBy: by,
            memberUnseen: by === "clubhouse",
          });
          transaction.set(seatingRef, {
            date: reservation.date,
            time: reservation.time,
            guests: Math.max(0, ((seating.data()?.guests as number | undefined) ?? 0) - reservation.partySize),
            lastReservationId: reservation.id,
          });
        });
      } catch {
        throw new Error("Couldn't cancel. Check your signal and try again.");
      }
    },
    markSeen: (reservation) =>
      updateDoc(doc(reservations, reservation.id), { memberUnseen: false }).catch(failed("Couldn't save.")),
  };
}
