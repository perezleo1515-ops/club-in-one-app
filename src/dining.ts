// Dinner reservations at the clubhouse, booked the way restaurant apps do it: pick the party size, the night, and an
// open time, and it's confirmed on the spot. Clubhouse staff set the hours, how many guests each seating holds, and
// closed nights, so the club runs it without a developer. Each seating keeps a running guest count, changed in the
// same step as every booking or cancellation, so a full seating can't be overbooked.

import { addDays, dateKey } from "./requests";

export interface DiningSettings {
  firstSeating: string; // "HH:MM", like "17:00"
  lastSeating: string; // "HH:MM", the last time a party can sit down
  intervalMinutes: number; // minutes between seatings
  maxGuestsPerSeating: number;
  maxPartySize: number; // larger parties call the clubhouse
  daysAhead: number; // how far ahead members can book
  closedDates: string[]; // "YYYY-MM-DD", like a private event
  dressCode?: string; // shown under the hours, like "Jackets preferred"; may be empty or missing
}

export const MAX_DRESS_CODE_LENGTH = 60;

// Until clubhouse staff change them. Claude's choices, typical for a club dining room.
export const DEFAULT_DINING_SETTINGS: DiningSettings = {
  firstSeating: "17:00",
  lastSeating: "20:30",
  intervalMinutes: 30,
  maxGuestsPerSeating: 20,
  maxPartySize: 8,
  daysAhead: 30,
  closedDates: [],
};

export type ReservationStatus = "booked" | "cancelled";

export interface Reservation {
  id: string;
  memberUid: string;
  memberName: string;
  date: string; // "YYYY-MM-DD"
  time: string; // "HH:MM"
  partySize: number;
  notes: string; // occasion or requests; may be empty
  status: ReservationStatus;
  cancelledBy?: "member" | "clubhouse";
  memberUnseen: boolean; // true when the clubhouse cancelled it and the member hasn't seen that yet
  createdAt: string; // ISO time
}

export type NewReservation = Pick<Reservation, "memberUid" | "memberName" | "date" | "time" | "partySize" | "notes">;

export const MAX_NOTES_LENGTH = 200;

/** The record of how many guests are booked at one seating. */
export function seatingId(date: string, time: string): string {
  return `${date}_${time.replace(":", "")}`;
}

function toMinutes(time: string): number {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
}

function fromMinutes(total: number): string {
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

/** Every seating time in a night, from the first to the last. */
export function seatingTimes(settings: DiningSettings): string[] {
  const times: string[] = [];
  const step = Math.max(5, settings.intervalMinutes);
  for (let minutes = toMinutes(settings.firstSeating); minutes <= toMinutes(settings.lastSeating); minutes += step) {
    times.push(fromMinutes(minutes));
  }
  return times;
}

/** The nights members can pick, starting today. */
export function bookableDates(settings: DiningSettings, now: Date): string[] {
  return Array.from({ length: settings.daysAhead + 1 }, (_, days) => dateKey(addDays(now, days)));
}

export type SeatingState = "open" | "full" | "past";

/** Whether a party of this size can book this seating, given the guests already booked there. */
export function seatingState(
  settings: DiningSettings,
  date: string,
  time: string,
  bookedGuests: number,
  partySize: number,
  now: Date,
): SeatingState {
  // A night that's already gone (the page was left open past midnight), or a time that has passed tonight.
  if (date < dateKey(now) || (date === dateKey(now) && toMinutes(time) <= now.getHours() * 60 + now.getMinutes())) {
    return "past";
  }
  return bookedGuests + partySize > settings.maxGuestsPerSeating ? "full" : "open";
}

/** "6:30 PM" */
export function formatSeating(time: string): string {
  const [hours, minutes] = time.split(":").map(Number);
  return `${hours % 12 === 0 ? 12 : hours % 12}:${String(minutes).padStart(2, "0")} ${hours < 12 ? "AM" : "PM"}`;
}

/** "Today", "Tomorrow", or "Wed, Dec 2" */
export function formatNight(date: string, now: Date): string {
  if (date === dateKey(now)) {
    return "Today";
  }
  if (date === dateKey(addDays(now, 1))) {
    return "Tomorrow";
  }
  const [year, month, day] = date.split("-").map(Number);
  return new Date(year, month - 1, day).toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

/** "Party of 2" or "Just you" */
export function formatParty(size: number): string {
  return size === 1 ? "Just you" : `Party of ${size}`;
}
