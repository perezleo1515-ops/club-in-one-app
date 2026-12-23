import type { Account } from "./accounts";
import { caddieLabel, ratIdFromKey } from "./roster";

// Caddie requests: a member asks for a caddie (or a Rat) for a day, around a time. The time is only a suggestion,
// because the club assigns tee times when members arrive. The caddie answers first; only once they accept does the
// request go to the caddie master, and it's confirmed only when the caddie master approves it too. Only caddies with
// an approved account can be requested, since they're the ones who can answer. (Every caddie signs up for an account.)
// Once a caddie is confirmed for a day, they're booked: nobody can request them that day, and their other waiting
// requests for that day are declined.

export type RequestStatus = "waitingForCaddie" | "waitingForMaster" | "confirmed" | "declined" | "cancelled";

/** Who is told about a change they didn't make, until they open their requests. */
export type RequestParty = "member" | "caddie" | "master";

export interface CaddieRequest {
  id: string;
  memberUid: string;
  memberName: string;
  caddieKey: string; // the caddie's number ("B-38"), or "rat:" and the Rat's id
  caddieName: string; // the caddie's name when the request was made
  ratId?: string; // only for Rats
  date: string; // the day of the round, "YYYY-MM-DD" in the club's time zone
  time: string; // the suggested time, "HH:MM" on a 24-hour clock
  status: RequestStatus;
  declinedBy?: "caddie" | "master" | "booked"; // "booked": the caddie was confirmed for someone else that day
  unseenBy: RequestParty[];
  createdAt: string; // ISO time
}

export type NewCaddieRequest = Pick<
  CaddieRequest,
  "memberUid" | "memberName" | "caddieKey" | "caddieName" | "date" | "time"
>;

/** A new request as it's first saved, waiting for the caddie. */
export function startRequest(request: NewCaddieRequest): Omit<CaddieRequest, "id" | "createdAt"> {
  const ratId = ratIdFromKey(request.caddieKey);
  return {
    ...request,
    ...(ratId !== undefined && { ratId }),
    status: "waitingForCaddie",
    unseenBy: [],
  };
}

/** The name of the record that says a caddie is booked for a day. */
export function bookingId(request: Pick<CaddieRequest, "caddieKey" | "date">): string {
  return `${request.caddieKey}_${request.date}`;
}

/** True if this caddie is already confirmed for someone on this day. */
export function isBooked(request: Pick<CaddieRequest, "caddieKey" | "date">, requests: CaddieRequest[]): boolean {
  return requests.some((other) => other.status === "confirmed" && bookingId(other) === bookingId(request));
}

/** When `confirmed` is confirmed, the caddie's other waiting requests that day are declined, and those members told. */
export function declinedAsBooked(confirmed: CaddieRequest, requests: CaddieRequest[]): CaddieRequest[] {
  return requests
    .filter(
      (other) =>
        other.id !== confirmed.id &&
        bookingId(other) === bookingId(confirmed) &&
        (other.status === "waitingForCaddie" || other.status === "waitingForMaster"),
    )
    .map((other) => ({
      ...other,
      status: "declined",
      declinedBy: "booked",
      unseenBy: [...new Set([...other.unseenBy, "member" as const])],
    }));
}

export const bookedMessage = (caddieName: string) =>
  `${caddieName} is already booked that day. Pick another caddie or day.`;

/** Someone's answer to a request, and the person giving it. */
export type RequestAnswer =
  { by: "caddie"; accept: boolean } | { by: "master"; accept: boolean } | { by: "member"; cancel: true };

// Members can ask up to a week ahead.
export const MAX_DAYS_AHEAD = 7;

/** A date as "YYYY-MM-DD", in this device's time zone. */
export function dateKey(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

/** "Saturday, Nov 28" */
export function formatRequestDate(date: string): string {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(year, month - 1, day).toLocaleDateString("en-US", {
    weekday: "long",
    month: "short",
    day: "numeric",
  });
}

/** "9:00 AM" */
export function formatRequestTime(time: string): string {
  const [hours, minutes] = time.split(":").map(Number);
  const suffix = hours < 12 ? "AM" : "PM";
  return `${hours % 12 === 0 ? 12 : hours % 12}:${String(minutes).padStart(2, "0")} ${suffix}`;
}

/**
 * Reads a typed time the way people write it: "8:45", "845", "8:45am", "8.45 a.m.", "2pm", "14:30", or "noon".
 * Returns "HH:MM" on a 24-hour clock, or null if it isn't a time. Without AM or PM, golf hours decide: 6 to 11 is the
 * morning, and 12 to 5 is the afternoon.
 */
export function parseTypedTime(typed: string): string | null {
  const text = typed.trim().toLowerCase().replace(/\s+/g, " ");
  if (text === "noon") {
    return "12:00";
  }
  const match = /^(\d{1,2})(?:[:.]?(\d{2}))? ?(a|am|a\.m\.|p|pm|p\.m\.)?$/.exec(text);
  if (!match) {
    return null;
  }
  let hours = Number(match[1]);
  const minutes = Number(match[2] ?? "0");
  const meridiem = match[3]?.[0]; // "a", "p", or undefined
  if (minutes > 59) {
    return null;
  }
  if (meridiem) {
    if (hours < 1 || hours > 12) {
      return null;
    }
    hours = (hours % 12) + (meridiem === "p" ? 12 : 0);
  } else if (hours > 23) {
    return null;
  } else if (hours >= 1 && hours <= 5) {
    hours += 12;
  }
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

/** Problems with a new request, in words a member can act on. Empty when it's fine to send. */
export function requestProblems(
  request: { caddieKey: string | null; date: string; time: string },
  now: Date,
  existing: CaddieRequest[],
): string[] {
  const problems: string[] = [];
  const today = dateKey(now);
  const lastDay = dateKey(addDays(now, MAX_DAYS_AHEAD));
  if (!request.date) {
    problems.push("Pick the day you're playing.");
  } else if (request.date < today) {
    problems.push("That day has already passed. Pick today or a later day.");
  } else if (request.date > lastDay) {
    problems.push(`You can ask up to ${MAX_DAYS_AHEAD} days ahead.`);
  }
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(request.time)) {
    problems.push("Type about what time you'd like to go out, like 8:45 or 2 pm.");
  }
  const alreadyAsked = existing.some(
    (other) => other.caddieKey === request.caddieKey && other.date === request.date && isActive(other.status),
  );
  if (request.caddieKey && request.date && alreadyAsked) {
    problems.push("You've already asked for this caddie that day.");
  }
  return problems;
}

/** Still waiting on someone, or confirmed. */
export function isActive(status: RequestStatus): boolean {
  return status === "waitingForCaddie" || status === "waitingForMaster" || status === "confirmed";
}

/**
 * The request after someone answers it, or null if they can't answer it now (for example, the caddie master can't
 * approve before the caddie has accepted). Whoever didn't make the change, and needs to know, is marked unseen.
 */
export function applyAnswer(request: CaddieRequest, answer: RequestAnswer): CaddieRequest | null {
  const tell = (...parties: RequestParty[]) => [...new Set([...request.unseenBy, ...parties])];
  if (answer.by === "caddie") {
    if (request.status !== "waitingForCaddie") {
      return null;
    }
    return answer.accept
      ? { ...request, status: "waitingForMaster" }
      : { ...request, status: "declined", declinedBy: "caddie", unseenBy: tell("member") };
  }
  if (answer.by === "master") {
    if (request.status !== "waitingForMaster") {
      return null;
    }
    return answer.accept
      ? { ...request, status: "confirmed", unseenBy: tell("member", "caddie") }
      : { ...request, status: "declined", declinedBy: "master", unseenBy: tell("member", "caddie") };
  }
  if (!isActive(request.status)) {
    return null;
  }
  // Once the caddie has said yes, the caddie and the caddie master are counting on it, so they're told.
  const caddieAccepted = request.status !== "waitingForCaddie";
  return {
    ...request,
    status: "cancelled",
    unseenBy: caddieAccepted ? tell("caddie", "master") : request.unseenBy,
  };
}

/** Which side of a request this account is on, or null if it isn't theirs to see. */
export function partyFor(account: Account, request: CaddieRequest): RequestParty | null {
  if (account.role === "master") {
    return "master";
  }
  if (account.role === "caddie" && account.caddieNumber === request.caddieKey) {
    return "caddie";
  }
  if (account.role === "rat" && request.ratId === account.uid) {
    return "caddie";
  }
  if (account.role === "member" && account.uid === request.memberUid) {
    return "member";
  }
  return null;
}

/** True if this account needs to answer the request. Requests for days that have passed don't need an answer. */
export function needsAnswerFrom(account: Account, request: CaddieRequest, now: Date): boolean {
  if (request.date < dateKey(now)) {
    return false;
  }
  const party = partyFor(account, request);
  return (
    (party === "caddie" && request.status === "waitingForCaddie") ||
    (party === "master" && request.status === "waitingForMaster")
  );
}

/** True if something changed on this request that this account hasn't seen yet. */
export function isUnseenBy(account: Account, request: CaddieRequest): boolean {
  const party = partyFor(account, request);
  return party !== null && request.unseenBy.includes(party);
}

/** What the bell counts: requests waiting on this account, plus news they haven't opened yet. */
export function notificationsFor(account: Account, requests: CaddieRequest[], now: Date): CaddieRequest[] {
  return requests.filter((request) => needsAnswerFrom(account, request, now) || isUnseenBy(account, request));
}

/** One line telling this account what happened, for the bell and the pop-up alert. */
export function describeForAccount(account: Account, request: CaddieRequest): string {
  const when = `${formatRequestDate(request.date)} around ${formatRequestTime(request.time)}`;
  const party = partyFor(account, request);
  const caddieName = request.caddieName;
  const caddie = `${caddieName} (${caddieLabel(request.caddieKey)})`;
  switch (request.status) {
    case "waitingForCaddie":
      return party === "caddie"
        ? `${request.memberName} asked for you ${when}.`
        : `${request.memberName} asked for ${caddie} ${when}.`;
    case "waitingForMaster":
      return party === "master"
        ? `${caddie} accepted ${request.memberName}'s request for ${when}. Needs your approval.`
        : `${caddie} accepted. Waiting for the caddie master.`;
    case "confirmed":
      return party === "member"
        ? `Confirmed: ${caddie} ${when}.`
        : `Confirmed: ${request.memberName} with ${party === "caddie" ? "you" : caddie} ${when}.`;
    case "declined":
      if (party !== "member") {
        return `Declined: ${request.memberName}'s request for ${caddie} ${when}.`;
      }
      if (request.declinedBy === "booked") {
        return `${caddieName} was booked by someone else for ${formatRequestDate(request.date)}, so your request was declined.`;
      }
      return `${request.declinedBy === "caddie" ? caddieName : "The caddie master"} couldn't take your request for ${when}.`;
    case "cancelled":
      return `${request.memberName} cancelled their request for ${party === "caddie" ? "you" : caddie} ${when}.`;
  }
}
