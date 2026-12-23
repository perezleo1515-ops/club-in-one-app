// Tee times (Leo, 2026-12-07): members book an open time on the tee sheet from their phone, with up to three partners
// (other members by name, or guests), instead of calling the pro shop. The golf pro runs the tee sheet: sees every
// group, blocks times for events, and sets the hours and spacing. Each tee time on the sheet is one record named after
// its day and time, and the database refuses to make one that already exists, so a time can only be taken once.

import { addDays, dateKey } from "./requests";

export interface TeeSheetSettings {
  firstTime: string; // "HH:MM", the first tee time of the day
  lastTime: string; // "HH:MM", the last
  intervalMinutes: number; // minutes between tee times
  daysAhead: number; // how far ahead members can book
}

export const INTERVAL_CHOICES = [7, 8, 9, 10, 12, 15];

// Until the pro changes them (Leo chose to let the pro set these; the numbers are Claude's).
export const DEFAULT_TEE_SHEET_SETTINGS: TeeSheetSettings = {
  firstTime: "07:00",
  lastTime: "16:00",
  intervalMinutes: 10,
  daysAhead: 7,
};

export const MAX_PLAYERS = 4;
export const MAX_NAME_LENGTH = 60;
export const MAX_BLOCK_LABEL_LENGTH = 40;

/** One player in a group: a member with an account (their uid), or a guest (no uid). */
export interface Player {
  name: string;
  uid: string | null;
}

export interface TeeTime {
  id: string;
  date: string; // "YYYY-MM-DD"
  time: string; // "HH:MM"
  bookedByUid: string;
  bookedByName: string;
  players: Player[]; // the member who booked first, then partners
  playerUids: string[]; // the members in the group, so each can see it
  createdAt: string; // ISO time
}

export type NewTeeTime = Pick<TeeTime, "date" | "time" | "bookedByUid" | "bookedByName" | "players">;

/** What's on the sheet at one time: a group's tee time, or a block the pro put there, like "Ladies' day". */
export interface TeeSlot {
  date: string;
  time: string;
  teeTimeId?: string;
  blocked?: string;
}

/** The record for one time on the sheet. */
export function slotId(date: string, time: string): string {
  return `${date}_${time.replace(":", "")}`;
}

export function toMinutes(time: string): number {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
}

function fromMinutes(total: number): string {
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

/** Every tee time of a day, from the first to the last. */
export function teeTimesOfDay(settings: TeeSheetSettings): string[] {
  const times: string[] = [];
  const step = Math.max(5, settings.intervalMinutes);
  for (let minutes = toMinutes(settings.firstTime); minutes <= toMinutes(settings.lastTime); minutes += step) {
    times.push(fromMinutes(minutes));
  }
  return times;
}

/** The days members can book, starting today. */
export function bookableDays(settings: TeeSheetSettings, now: Date): string[] {
  return Array.from({ length: settings.daysAhead + 1 }, (_, days) => dateKey(addDays(now, days)));
}

/** True once a tee time has gone by (or is right now). */
export function isPast(date: string, time: string, now: Date): boolean {
  const today = dateKey(now);
  return date < today || (date === today && toMinutes(time) <= now.getHours() * 60 + now.getMinutes());
}

/** The times in a range, like 8:00 to 8:30 for an event, that are on the sheet. */
export function timesBetween(settings: TeeSheetSettings, from: string, to: string): string[] {
  return teeTimesOfDay(settings).filter((time) => time >= from && time <= to);
}

/** The players in a group, with the uids of those who are members, ready to save. */
export function groupFor(booker: { uid: string; name: string }, partners: Player[]): Player[] {
  return [{ name: booker.name, uid: booker.uid }, ...partners];
}

/** Why a group can't be booked as it is, or null if it can. */
export function groupProblem(partners: Player[]): string | null {
  if (partners.length > MAX_PLAYERS - 1) {
    return "A group is up to four players.";
  }
  const names = partners.map((partner) => partner.name.trim().toLowerCase());
  if (names.some((name) => name === "")) {
    return "Type each guest's name.";
  }
  if (new Set(names).size !== names.length) {
    return "That player is already in your group.";
  }
  return null;
}

/** "Pat Golfer, Lee Smith, and Kim Park (guest)" */
export function describePlayers(players: Player[]): string {
  const names = players.map((player) => (player.uid ? player.name : `${player.name} (guest)`));
  if (names.length <= 2) {
    return names.join(" and ");
  }
  return `${names.slice(0, -1).join(", ")}, and ${names[names.length - 1]}`;
}

/** "Twosome", "Foursome" */
export function groupSize(count: number): string {
  return ["Single", "Twosome", "Threesome", "Foursome"][count - 1] ?? `${count} players`;
}
