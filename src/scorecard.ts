import { handicapFor, parFor, yardsFrom, type Hole, type Nine, type ScorecardKind, type Tee } from "./course";
import {
  describeMatch,
  describeNassauPart,
  handicapOf,
  holeResults,
  matchStatus,
  sidesOf,
  strokesByHole,
  strokesGiven,
  type HoleResult,
  type Match,
  type MatchStatus,
} from "./matchPlay";
import {
  describeScotch,
  holePoints,
  newScotch,
  scotchTeams,
  scotchTotals,
  trailingTeam,
  type HolePoints,
  type Scotch,
  type Team,
} from "./scotch";
import { describeSkins, skinsResult, type SkinsResult } from "./skins";
import { describeStableford, handicapStrokes, stablefordPoints, type Stableford } from "./stableford";

// The scorecard: a member and up to three playing partners (by name, no accounts needed) keep score hole by hole.
// Scores must survive the whole round no matter what (Leo's top requirement), so the round in progress is saved on
// the phone after every tap, and a finished round waits on the phone until the database has it.

export const MAX_PLAYERS = 4;
export const MAX_NAME_LENGTH = 40;
export const SCORE_CHOICES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]; // one tap each; 10 means "10 or more"

export interface Player {
  name: string;
  scores: (number | null)[]; // one per hole, in the order played; null until entered
  tee?: Tee; // rounds saved before tees were added (2026-11-30) have none
  card?: ScorecardKind; // men's or ladies' par and handicaps; men's if missing
}

/** Each player's tees and card, chosen when the round starts. */
export interface PlayerSetup {
  tee: Tee;
  card: ScorecardKind;
}

export const DEFAULT_SETUP: PlayerSetup = { tee: "White", card: "men" };

export interface Round {
  id: string;
  memberUid: string;
  date: string; // "YYYY-MM-DD"
  nines: string[]; // the nines played, in order: one for 9 holes, two for 18 (like ["Blue", "White"])
  players: Player[]; // the member first
  startedAt: string; // ISO time
  finishedAt?: string; // ISO time, once finished
  /** A match: one-on-one against a partner, or two-on-two best ball, with handicaps. */
  match?: Match;
  /** A 5-point Scotch game (a round has one game at most: a match, Scotch, or skins). */
  scotch?: Scotch;
  /** Skins, played by everyone in the group. */
  skins?: boolean;
  /** Stableford, played by everyone in the group, with each player's handicap. */
  stableford?: Stableford;
  /** When each hole's scores were all in, for the pace tracker. Kept on the phone only, never uploaded. */
  holeFinishedAt?: (string | null)[];
}

/** A hole on this round's card: which nine it's on, its hole number on that nine, and where it falls in the round. */
export interface CardHole extends Hole {
  nine: string;
  indexOnNine: number; // 0 to 8
  playedSecond: boolean; // on the round's second nine (its handicap is the card's second number)
}

/** The holes of a round, in the order they're played. */
export function holesFor(nines: string[], course: Nine[]): CardHole[] {
  return nines.flatMap((name, nineIndex) => {
    const nine = course.find((other) => other.name === name);
    return nine
      ? nine.holes.map((hole, indexOnNine) => ({ ...hole, nine: name, indexOnNine, playedSecond: nineIndex === 1 }))
      : [];
  });
}

/** What one player's card says about a hole: par, yards from their tees, and handicap. */
export interface HoleFacts {
  par?: number;
  yards?: number;
  handicap?: number;
}

export function holeFactsFor(hole: CardHole, player: Player, course: Nine[]): HoleFacts {
  const card = player.card ?? "men";
  const nine = course.find((other) => other.name === hole.nine);
  return {
    par: parFor(hole, card),
    yards: nine && player.tee ? yardsFrom(nine, hole.indexOnNine, player.tee) : undefined,
    handicap: handicapFor(hole, card, hole.playedSecond),
  };
}

/**
 * A new round, with an empty score for every player on every hole. Blank partner names are left out. `setups` gives
 * each player's tees and card, the member's first, then each partner's in the same order as `partners`.
 */
export function startRound(input: {
  id: string;
  memberUid: string;
  memberName: string;
  partners: string[];
  setups?: PlayerSetup[];
  /** A match: who's on which side (by player position, 1 for the first named partner) and the handicaps. */
  match?: Match;
  /** 5-point Scotch with this partner (by player position); needs a foursome. */
  scotchPartner?: number;
  /** Skins for everyone; needs at least one partner. */
  skins?: boolean;
  /** Stableford for everyone: each player's handicap, the member's first, then each named partner's. */
  stablefordHandicaps?: number[];
  nines: string[];
  course: Nine[];
  now: Date;
  date: string;
}): Round {
  const holeCount = holesFor(input.nines, input.course).length;
  const setupFor = (index: number) => input.setups?.[index] ?? input.setups?.[0] ?? DEFAULT_SETUP;
  const people = [
    { name: input.memberName, ...setupFor(0) },
    ...input.partners.map((name, index) => ({ name: name.trim(), ...setupFor(index + 1) })),
  ]
    .filter((person, index) => index === 0 || person.name)
    .slice(0, MAX_PLAYERS);
  return {
    id: input.id,
    memberUid: input.memberUid,
    date: input.date,
    nines: input.nines,
    players: people.map((person) => ({
      name: person.name.slice(0, MAX_NAME_LENGTH),
      scores: Array(holeCount).fill(null),
      tee: person.tee,
      card: person.card,
    })),
    startedAt: input.now.toISOString(),
    ...(input.match &&
    sidesOf(input.match, people.length).every((side) => side.length > 0) &&
    matchFits(input.match, people.length)
      ? { match: input.match }
      : {}),
    ...(input.scotchPartner && !input.match && people.length === 4 && input.scotchPartner <= 3
      ? { scotch: newScotch(input.scotchPartner, holeCount) }
      : {}),
    ...(input.skins && !input.match && !input.scotchPartner && people.length >= 2 ? { skins: true } : {}),
    ...(input.stablefordHandicaps &&
    !input.match &&
    !input.scotchPartner &&
    !input.skins &&
    input.stablefordHandicaps.length === people.length
      ? { stableford: { handicaps: input.stablefordHandicaps } }
      : {}),
  };
}

/** Everything the scorecard shows about Stableford. */
export interface StablefordView {
  strokes: number[][]; // per player, per hole
  points: (number | null)[][]; // per player, per hole
  totals: number[];
  summary: string; // "Sam 14 · Pat 12"
}

export function stablefordView(round: Round, course: Nine[]): StablefordView | null {
  const stableford = round.stableford;
  if (!stableford || stableford.handicaps.length !== round.players.length) {
    return null;
  }
  const holes = holesFor(round.nines, course);
  const strokes = round.players.map((player, index) =>
    handicapStrokes(
      holes.map((hole) => handicapFor(hole, player.card ?? "men", hole.playedSecond)),
      stableford.handicaps[index],
    ),
  );
  const points = round.players.map((player, index) =>
    holes.map((hole, holeIndex) =>
      stablefordPoints(player.scores[holeIndex], parFor(hole, player.card ?? "men"), strokes[index][holeIndex]),
    ),
  );
  const totals = points.map((perHole) => perHole.reduce<number>((sum, value) => sum + (value ?? 0), 0));
  const names = round.players.map((player) => player.name.split(" ")[0]);
  return { strokes, points, totals, summary: describeStableford(totals, names) };
}

/** Everything the scorecard shows about skins. */
export interface SkinsView {
  result: SkinsResult;
  summary: string; // "Pat 3 · Sam 1 · 2 carrying"
  /** Skins riding on the first hole not yet decided (1, or more after ties). */
  nextWorth: number;
}

export function skinsView(round: Round): SkinsView | null {
  if (!round.skins || round.players.length < 2) {
    return null;
  }
  const result = skinsResult(round.players.map((player) => player.scores));
  const finished = result.holes.every((hole) => hole !== null);
  const names = round.players.map((player) => player.name.split(" ")[0]);
  return { result, summary: describeSkins(result, names, finished), nextWorth: result.carrying + 1 };
}

/** A match only fits a round that has its players: best ball needs all four. */
function matchFits(match: Match, playerCount: number): boolean {
  return "partner" in match ? playerCount === 4 && match.partner < 4 : match.opponent < playerCount;
}

/** Everything the scorecard shows about a match: strokes on each hole, who won each hole, and the standing. */
export interface MatchView {
  sides: [number[], number[]]; // player indexes, the member's side first
  names: [member: string, opponent: string]; // "Pat", or "Pat & Lee" for a team
  strokes: (number[] | undefined)[]; // each player's strokes per hole; undefined for anyone not in the match
  results: HoleResult[];
  status: MatchStatus;
  summary: string; // "Pat 2 up with 5 to play", or for a Nassau "Front: Pat 2 up · Back: All square · Overall: Pat 2 up"
  /** A Nassau's three matches, each described briefly. */
  nassau?: { front: string; back: string; overall: string };
}

export function matchView(round: Round, course: Nine[]): MatchView | null {
  const match = round.match;
  if (!match || !matchFits(match, round.players.length)) {
    return null;
  }
  const sides = sidesOf(match, round.players.length);
  const inMatch = [...sides[0], ...sides[1]];
  const holes = holesFor(round.nines, course);
  // Everyone plays off the lowest handicap in the match, getting the difference in strokes on the hardest holes by
  // their own card's hole handicaps.
  const lowest = Math.min(...inMatch.map((index) => handicapOf(match, index) ?? 0));
  const strokes = round.players.map((player, index) =>
    inMatch.includes(index)
      ? strokesByHole(
          holes.map((hole) => handicapFor(hole, player.card ?? "men", hole.playedSecond)),
          strokesGiven([lowest, handicapOf(match, index) ?? lowest], holes.length),
        )
      : undefined,
  );
  const side = (indexes: number[]) =>
    indexes.map((index) => ({ scores: round.players[index].scores, strokes: strokes[index]! }));
  const results = holeResults(side(sides[0]), side(sides[1]));
  const status = matchStatus(results);
  const nameOf = (indexes: number[]) => indexes.map((index) => round.players[index].name.split(" ")[0]).join(" & ");
  const names: [string, string] = [nameOf(sides[0]), nameOf(sides[1])];
  if (match.nassau && holes.length === 18) {
    const nassau = {
      front: describeNassauPart(matchStatus(results.slice(0, 9)), names),
      back: describeNassauPart(matchStatus(results.slice(9)), names),
      overall: describeNassauPart(status, names),
    };
    const summary = `Front: ${nassau.front} · Back: ${nassau.back} · Overall: ${nassau.overall}`;
    return { sides, names, strokes, results, status, summary, nassau };
  }
  return { sides, names, strokes, results, status, summary: describeMatch(status, names) };
}

/** Everything the scorecard shows about a Scotch game. */
export interface ScotchView {
  teams: [number[], number[]];
  names: [string, string]; // "Pat & Lee"
  holes: (HolePoints | null)[]; // each hole's points, once all four have scored
  totals: [number, number];
  summary: string;
  /** Who may press each hole: the team behind on points before it (null when level). */
  trailingBefore: (Team | null)[];
}

export function scotchView(round: Round, course: Nine[]): ScotchView | null {
  const scotch = round.scotch;
  if (!scotch || round.players.length !== 4) {
    return null;
  }
  const teams = scotchTeams(scotch);
  const holes = holesFor(round.nines, course).map((hole, index) =>
    holePoints(
      round.players.map((player) => player.scores[index]),
      round.players.map((player) => parFor(hole, player.card ?? "men")),
      teams,
      scotch.closest[index] ?? null,
      scotch.presses[index] ?? false,
    ),
  );
  const totals = scotchTotals(holes);
  const nameOf = (team: number[]) => team.map((index) => round.players[index].name.split(" ")[0]).join(" & ");
  const names: [string, string] = [nameOf(teams[0]), nameOf(teams[1])];
  const finished = holes.every((hole) => hole !== null);
  return {
    teams,
    names,
    holes,
    totals,
    summary: describeScotch(totals, names, finished),
    trailingBefore: holes.map((_, index) => trailingTeam(scotchTotals(holes.slice(0, index)))),
  };
}

/** Records who was closest to the pin on a hole (null for neither). */
export function setClosest(round: Round, holeIndex: number, team: Team | null): Round {
  return round.scotch
    ? {
        ...round,
        scotch: { ...round.scotch, closest: round.scotch.closest.map((old, i) => (i === holeIndex ? team : old)) },
      }
    : round;
}

/** Records a press on a hole (or takes it back). */
export function setPress(round: Round, holeIndex: number, pressed: boolean): Round {
  return round.scotch
    ? {
        ...round,
        scotch: { ...round.scotch, presses: round.scotch.presses.map((old, i) => (i === holeIndex ? pressed : old)) },
      }
    : round;
}

/** The round with one player's score on one hole set (or cleared, with null). */
export function setScore(round: Round, playerIndex: number, holeIndex: number, score: number | null): Round {
  return {
    ...round,
    players: round.players.map((player, index) =>
      index === playerIndex
        ? { ...player, scores: player.scores.map((old, hole) => (hole === holeIndex ? score : old)) }
        : player,
    ),
  };
}

/** Notes when a hole's scores are all in, the first time they are (fixing a score later doesn't move it). */
export function noteHoleFinished(round: Round, holeIndex: number, now: Date): Round {
  if (!holeIsDone(round, holeIndex) || round.holeFinishedAt?.[holeIndex]) {
    return round;
  }
  const times = round.holeFinishedAt ?? Array(round.players[0]?.scores.length ?? 0).fill(null);
  return { ...round, holeFinishedAt: times.map((time, index) => (index === holeIndex ? now.toISOString() : time)) };
}

/** A finished round as it's saved to the member's account: without the phone-only pace times. */
export function forUpload(round: Round): Round {
  const uploaded = { ...round };
  delete uploaded.holeFinishedAt;
  return uploaded;
}

/** The total of the scores entered so far, for some of the holes (all of them by default). */
export function totalOf(scores: (number | null)[], from = 0, to = scores.length): number {
  return scores.slice(from, to).reduce<number>((sum, score) => sum + (score ?? 0), 0);
}

/** How many holes still have no score for some player. */
export function holesMissingScores(round: Round): number {
  const holeCount = round.players[0]?.scores.length ?? 0;
  return Array.from({ length: holeCount }, (_, hole) => hole).filter((hole) =>
    round.players.some((player) => player.scores[hole] === null),
  ).length;
}

/** True once every player has a score on this hole. */
export function holeIsDone(round: Round, holeIndex: number): boolean {
  return round.players.every((player) => player.scores[holeIndex] !== null);
}

// Saved on the phone, per account, so two members sharing a phone don't see each other's rounds.
const inProgressKey = (uid: string) => `caddie-ratings:round-in-progress:${uid}`;
const lastSetupKey = (uid: string) => `caddie-ratings:last-tees:${uid}`;
const lastHandicapKey = (uid: string) => `caddie-ratings:last-handicap:${uid}`;
const waitingKey = (uid: string) => `caddie-ratings:rounds-waiting:${uid}`;

function read<T>(key: string, fallback: T): T {
  try {
    const saved = localStorage.getItem(key);
    return saved ? (JSON.parse(saved) as T) : fallback;
  } catch {
    return fallback;
  }
}

/** Returns false if the phone refused to save (for example, a private window that's full). */
function write(key: string, value: unknown): boolean {
  try {
    if (value === null) {
      localStorage.removeItem(key);
    } else {
      localStorage.setItem(key, JSON.stringify(value));
    }
    return true;
  } catch {
    return false;
  }
}

/** The round this account has in progress on this phone, if any. */
export function loadRoundInProgress(uid: string): Round | null {
  return read<Round | null>(inProgressKey(uid), null);
}

/** Saves (or, with null, clears) the round in progress. Returns false if the phone refused to save. */
export function saveRoundInProgress(uid: string, round: Round | null): boolean {
  return write(inProgressKey(uid), round);
}

/** Finished rounds the database hasn't confirmed yet (for example, finished in a dead zone). */
export function loadRoundsWaiting(uid: string): Round[] {
  return read<Round[]>(waitingKey(uid), []);
}

export function saveRoundsWaiting(uid: string, rounds: Round[]): boolean {
  return write(waitingKey(uid), rounds.length > 0 ? rounds : null);
}

/** The tees and card this member played last time on this phone, so the next round starts the same way. */
export function loadLastSetup(uid: string): PlayerSetup {
  return { ...DEFAULT_SETUP, ...read<Partial<PlayerSetup>>(lastSetupKey(uid), {}) };
}

export function saveLastSetup(uid: string, setup: PlayerSetup): void {
  write(lastSetupKey(uid), setup);
}

/** The member's handicap from their last match on this phone, as typed ("" if none), so it's filled in next time. */
export function loadLastHandicap(uid: string): string {
  return read<string>(lastHandicapKey(uid), "");
}

export function saveLastHandicap(uid: string, handicap: string): void {
  write(lastHandicapKey(uid), handicap);
}
