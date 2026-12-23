// Match play with handicaps (Leo, 2026-11-30): one-on-one (the member against one partner), or two-on-two best ball
// (the member and a partner against the other two, each team's better net score counting). Net scores: everyone
// gets strokes off the lowest handicap in the match, one on each of the hardest holes by the card's hole handicaps
// (a second stroke on the hardest holes once every hole has one). A 9-hole match gets half the strokes, rounded.

export const MAX_HANDICAP = 54;
/** The best plus handicap accepted. A plus handicap is better than scratch: "+2" is kept as -2. */
export const BEST_PLUS_HANDICAP = 10;

/**
 * Reads a handicap as a golfer types it: "12", or "+2" for a plus handicap (kept as -2). Returns null for anything
 * else, including "-2", which golfers don't write.
 */
export function parseHandicap(typed: string): number | null {
  const match = /^(\+)?\s*(\d{1,2})$/.exec(typed.trim());
  if (!match) {
    return null;
  }
  const value = match[1] ? -Number(match[2]) : Number(match[2]);
  return value >= -BEST_PLUS_HANDICAP && value <= MAX_HANDICAP ? value : null;
}

/** "12", or "+2" for a plus handicap. */
export function formatHandicap(handicap: number): string {
  return handicap < 0 ? `+${-handicap}` : String(handicap);
}

/** One-on-one. Plus handicaps are negative: +2 is -2. */
export interface SinglesMatch {
  opponent: number; // which player the member plays: an index into the round's players (1 to 3)
  handicaps: [member: number, opponent: number];
  nassau?: true; // played as a Nassau: front 9, back 9, and overall, three matches in one (18 holes only)
}

/** Two-on-two best ball: the member and `partner` against the other two players. */
export interface BestBallMatch {
  partner: number; // the member's partner: an index into the round's players (1 to 3)
  handicaps: number[]; // one per player, in the round's player order
  nassau?: true;
}

export type Match = SinglesMatch | BestBallMatch;

export function isBestBall(match: Match): match is BestBallMatch {
  return "partner" in match;
}

/** The two sides, as player indexes: the member's first. */
export function sidesOf(match: Match, playerCount: number): [number[], number[]] {
  if (!isBestBall(match)) {
    return [[0], [match.opponent]];
  }
  const others = Array.from({ length: playerCount }, (_, index) => index).filter(
    (index) => index !== 0 && index !== match.partner,
  );
  return [[0, match.partner], others];
}

/** A player's handicap in the match, or undefined if they aren't in it. */
export function handicapOf(match: Match, playerIndex: number): number | undefined {
  if (isBestBall(match)) {
    return match.handicaps[playerIndex];
  }
  return playerIndex === 0 ? match.handicaps[0] : playerIndex === match.opponent ? match.handicaps[1] : undefined;
}

/**
 * How many strokes a player gets on each hole: `strokes` handed out to the holes in order of difficulty (hole
 * handicap 1 first). Holes with no handicap get strokes last.
 */
export function strokesByHole(holeHandicaps: (number | undefined)[], strokes: number): number[] {
  const byDifficulty = holeHandicaps
    .map((handicap, index) => ({ handicap: handicap ?? Infinity, index }))
    .sort((a, b) => a.handicap - b.handicap || a.index - b.index);
  const result = holeHandicaps.map(() => 0);
  for (let given = 0; given < strokes && holeHandicaps.length > 0; given++) {
    result[byDifficulty[given % byDifficulty.length].index] += 1;
  }
  return result;
}

/** How many strokes the higher handicap gets for a round of this many holes. */
export function strokesGiven(handicaps: [number, number], holeCount: number): number {
  const difference = Math.abs(handicaps[0] - handicaps[1]);
  return holeCount >= 18 ? difference : Math.round((difference * holeCount) / 18);
}

export type HoleResult = "member" | "opponent" | "halved" | null; // null: not everyone in the match has scored yet

/** One player in the match: their scores and their strokes on each hole. */
export interface MatchPlayer {
  scores: (number | null)[];
  strokes: number[];
}

/** A side's net score on a hole: the best of its players' (one player in singles). Null until all have scored. */
function sideNet(side: MatchPlayer[], hole: number): number | null {
  const nets = side.map((player) => {
    const score = player.scores[hole];
    return score === null || score === undefined ? null : score - (player.strokes[hole] ?? 0);
  });
  return nets.some((net) => net === null) ? null : Math.min(...(nets as number[]));
}

/** Who won each hole on net scores. */
export function holeResults(memberSide: MatchPlayer[], opponentSide: MatchPlayer[]): HoleResult[] {
  return memberSide[0].scores.map((_, hole) => {
    const ours = sideNet(memberSide, hole);
    const theirs = sideNet(opponentSide, hole);
    if (ours === null || theirs === null) {
      return null;
    }
    return ours < theirs ? "member" : ours > theirs ? "opponent" : "halved";
  });
}

export interface MatchStatus {
  leader: "member" | "opponent" | null; // null: all square
  holesUp: number;
  toPlay: number;
  finished: boolean; // won before the last hole, or every hole played
}

/**
 * Where the match stands after the holes both players have scored, in playing order. Once one player leads by more
 * holes than are left, the match is over, and holes scored after that don't change it.
 */
export function matchStatus(results: HoleResult[]): MatchStatus {
  let lead = 0;
  let decided = 0;
  for (const result of results) {
    if (result === null) {
      continue;
    }
    decided += 1;
    lead += result === "member" ? 1 : result === "opponent" ? -1 : 0;
    if (Math.abs(lead) > results.length - decided) {
      break;
    }
  }
  const toPlay = results.length - decided;
  return {
    leader: lead > 0 ? "member" : lead < 0 ? "opponent" : null,
    holesUp: Math.abs(lead),
    toPlay,
    finished: toPlay === 0 || Math.abs(lead) > toPlay,
  };
}

/**
 * The match in golf's words: "All square", "Pat 2 up with 5 to play", "Pat dormie 3", "Pat wins 3 & 2",
 * "Pat wins 1 up", or "Match halved".
 */
export function describeMatch(status: MatchStatus, names: [member: string, opponent: string]): string {
  const leader = status.leader === "member" ? names[0] : status.leader === "opponent" ? names[1] : null;
  if (status.finished) {
    if (!leader) {
      return "Match halved";
    }
    return status.toPlay === 0
      ? `${leader} wins ${status.holesUp} up`
      : `${leader} wins ${status.holesUp} & ${status.toPlay}`;
  }
  if (!leader) {
    return status.toPlay > 0 ? `All square with ${status.toPlay} to play` : "All square";
  }
  if (status.holesUp === status.toPlay) {
    return `${leader} dormie ${status.holesUp}`;
  }
  return `${leader} ${status.holesUp} up with ${status.toPlay} to play`;
}

/**
 * One of a Nassau's three matches, briefly: "Pat 2 up", "All square", or once decided "Pat wins 3 & 2" (or
 * "Halved").
 */
export function describeNassauPart(status: MatchStatus, names: [string, string]): string {
  const leader = status.leader === "member" ? names[0] : status.leader === "opponent" ? names[1] : null;
  if (status.finished) {
    if (!leader) {
      return "Halved";
    }
    return status.toPlay === 0
      ? `${leader} wins ${status.holesUp} up`
      : `${leader} wins ${status.holesUp} & ${status.toPlay}`;
  }
  return leader ? `${leader} ${status.holesUp} up` : "All square";
}
