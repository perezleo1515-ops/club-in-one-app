import type { FirebaseApp } from "firebase/app";
import {
  addDoc,
  collection,
  doc,
  getFirestore,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  type QuerySnapshot,
} from "firebase/firestore";
import {
  copyRates,
  ratesFrom,
  SUGGESTED_RATES,
  type NewPayCard,
  type PayCard,
  type PayCardChanges,
  type PayRates,
} from "./payCards";

/**
 * Where pay cards are kept. The real app uses the shared Firestore database; tests and copies of the app with no
 * database keep them in memory.
 */
export interface PayCardStore {
  /** A member's own pay cards, kept up to date. */
  subscribe(memberUid: string, onChange: (cards: PayCard[]) => void, onError: (message: string) => void): () => void;
  /** Sends a pay card. Throws an Error with a message the member can read if it can't be sent. */
  add(card: NewPayCard): Promise<void>;
  /** Caddie master only: every pay card, kept up to date. */
  subscribeAll(onChange: (cards: PayCard[]) => void, onError: (message: string) => void): () => void;
  /** Caddie master only: changes a sent pay card, recorded under their name. */
  update(card: PayCard, changes: PayCardChanges, editorName: string): Promise<void>;
  /** The suggested rates (the paper card's until the caddie master changes them), kept up to date. */
  subscribeRates(onChange: (rates: PayRates) => void, onError: (message: string) => void): () => void;
  /** Caddie master only: saves new suggested rates, under their name. */
  saveRates(rates: PayRates, by: { uid: string; name: string }): Promise<void>;
}

export function createLocalPayCardStore(): PayCardStore {
  let cards: PayCard[] = [];
  let rates: PayRates = SUGGESTED_RATES;
  const rateListeners = new Set<(rates: PayRates) => void>();
  // A listener with no uid is the caddie master, who sees every card.
  const listeners = new Set<{ uid: string | null; onChange: (cards: PayCard[]) => void }>();
  const send = (listener: { uid: string | null; onChange: (cards: PayCard[]) => void }) =>
    listener.onChange(listener.uid === null ? cards : cards.filter((card) => card.memberUid === listener.uid));
  return {
    subscribe(memberUid, onChange) {
      const listener = { uid: memberUid, onChange };
      listeners.add(listener);
      send(listener);
      return () => listeners.delete(listener);
    },
    async add(card) {
      cards = [...cards, { ...card, id: crypto.randomUUID(), createdAt: new Date().toISOString() }];
      listeners.forEach(send);
    },
    subscribeAll(onChange) {
      const listener = { uid: null, onChange };
      listeners.add(listener);
      send(listener);
      return () => listeners.delete(listener);
    },
    async update(card, changes, editorName) {
      cards = cards.map((other) => (other.id === card.id ? { ...other, ...changes, editedByName: editorName } : other));
      listeners.forEach(send);
    },
    subscribeRates(onChange) {
      rateListeners.add(onChange);
      onChange(rates);
      return () => {
        rateListeners.delete(onChange);
      };
    },
    async saveRates(next) {
      rates = copyRates(next);
      rateListeners.forEach((listener) => listener(rates));
    },
  };
}

type StoredPayCard = Omit<PayCard, "id" | "createdAt"> & { createdAt: Timestamp | null };

export function createFirestorePayCardStore(app: FirebaseApp): PayCardStore {
  const payCards = collection(getFirestore(app), "payCards");
  const ratesDoc = doc(getFirestore(app), "payCardSettings", "rates");
  const toCards = (snapshot: QuerySnapshot) =>
    snapshot.docs.map((cardDoc) => {
      const data = cardDoc.data({ serverTimestamps: "estimate" }) as StoredPayCard;
      return { ...data, id: cardDoc.id, createdAt: (data.createdAt ?? Timestamp.now()).toDate().toISOString() };
    });
  const loadError = "Couldn't load pay cards. Check your internet connection, then reload the page.";
  return {
    subscribe(memberUid, onChange, onError) {
      return onSnapshot(
        query(payCards, where("memberUid", "==", memberUid)),
        (snapshot) => onChange(toCards(snapshot)),
        () => onError(loadError),
      );
    },
    subscribeAll(onChange, onError) {
      return onSnapshot(
        payCards,
        (snapshot) => onChange(toCards(snapshot)),
        () => onError(loadError),
      );
    },
    async update(card, changes, editorName) {
      try {
        await updateDoc(doc(payCards, card.id), { ...changes, editedByName: editorName });
      } catch {
        throw new Error("Couldn't save the change. Check your internet connection and try again.");
      }
    },
    subscribeRates(onChange, onError) {
      return onSnapshot(
        ratesDoc,
        (snapshot) => onChange(ratesFrom(snapshot.data()?.rates)),
        () => onError("Couldn't load the suggested rates. Check your internet connection, then reload the page."),
      );
    },
    async saveRates(rates, by) {
      try {
        await setDoc(ratesDoc, { rates, updatedByUid: by.uid, updatedByName: by.name, updatedAt: serverTimestamp() });
      } catch {
        throw new Error("Couldn't save the rates. Check your internet connection and try again.");
      }
    },
    async add(card) {
      try {
        await addDoc(payCards, { ...card, createdAt: serverTimestamp() });
      } catch {
        throw new Error("Your pay card couldn't be sent. Check your signal and try again.");
      }
    },
  };
}
