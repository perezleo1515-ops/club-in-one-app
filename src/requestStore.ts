import type { Account } from "./accounts";
import {
  applyAnswer,
  bookedMessage,
  declinedAsBooked,
  isBooked,
  partyFor,
  startRequest,
  type CaddieRequest,
  type NewCaddieRequest,
  type RequestAnswer,
  type RequestParty,
} from "./requests";

/**
 * Where caddie requests are kept. The real app uses the shared Firestore database (see firestoreRequestStore.ts), so
 * a request from a member's phone reaches the caddie and the caddie master. Tests, and copies of the app with no
 * database set up, keep requests in memory.
 */
export interface RequestStore {
  /**
   * Calls onChange with every request this account may see (a member's own, a caddie's, or all of them for the
   * caddie master), now and whenever they change. Returns a function that stops listening.
   */
  subscribe(
    account: Account,
    onChange: (requests: CaddieRequest[]) => void,
    onError: (message: string) => void,
  ): () => void;
  /** A member asks for a caddie. Throws an Error with a message a member can read if it can't be sent. */
  add(request: NewCaddieRequest): Promise<void>;
  /** The caddie or caddie master answers, or the member cancels. */
  answer(request: CaddieRequest, answer: RequestAnswer): Promise<void>;
  /** This side of the request has seen its latest change, so it stops counting on the bell. */
  markSeen(request: CaddieRequest, party: RequestParty): Promise<void>;
}

/** The message shown when an answer arrives too late, because someone else already changed the request. */
export const ALREADY_ANSWERED = "This request has already changed. Look at it again before answering.";

/** Keeps requests in memory, shared by every screen in this tab. */
export function createLocalRequestStore(initial: CaddieRequest[] = []): RequestStore {
  let requests = [...initial];
  const listeners = new Set<() => void>();
  const notify = () => listeners.forEach((listener) => listener());
  const save = (...updated: CaddieRequest[]) => {
    const byId = new Map(updated.map((request) => [request.id, request]));
    requests = requests.map((request) => byId.get(request.id) ?? request);
    notify();
  };
  const current = (request: CaddieRequest) => requests.find((saved) => saved.id === request.id);

  return {
    subscribe(account, onChange) {
      const send = () => onChange(requests.filter((request) => partyFor(account, request) !== null));
      listeners.add(send);
      send();
      return () => listeners.delete(send);
    },
    async add(request) {
      if (isBooked(request, requests)) {
        throw new Error(bookedMessage(request.caddieName));
      }
      requests = [
        ...requests,
        { ...startRequest(request), id: crypto.randomUUID(), createdAt: new Date().toISOString() },
      ];
      notify();
    },
    async answer(request, answer) {
      const saved = current(request);
      const updated = saved && applyAnswer(saved, answer);
      if (!saved || !updated) {
        throw new Error(ALREADY_ANSWERED);
      }
      const accepting = "accept" in answer && answer.accept;
      if (accepting && isBooked(saved, requests)) {
        throw new Error(bookedMessage(saved.caddieName));
      }
      save(updated, ...(updated.status === "confirmed" ? declinedAsBooked(updated, requests) : []));
    },
    async markSeen(request, party) {
      const saved = current(request);
      if (saved) {
        save({ ...saved, unseenBy: saved.unseenBy.filter((other) => other !== party) });
      }
    },
  };
}
