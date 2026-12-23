// 5-point Scotch (Leo, 2026-11-30: "Use the standard rules for 5 point scotch"). Two-on-two, gross scores, 5 points
// on every hole: low ball (the team with the lowest single score) 2, low total (the lower combined score) 2, and
// proximity (closest to the pin, tapped in by the member) 1. Ties win nobody those points. A birdie or better by
// anyone doubles the hole, and the trailing team can press a hole to double it again.

export const LOW_BALL_POINTS = 2;
export const LOW_TOTAL_POINTS = 2;
export const PROXIMITY_POINTS = 1;

/** Which team: 0 is the member's, 1 the other. */
export type Team = 0 | 1;

export interface Scotch {
  partner: number; // the member's partner: an index into the round's players (1 to 3)
  closest: (Team | null)[]; // per hole: who was closest to the pin, or null for neither (or not tapped yet)
  presses: boolean[]; // per hole: the trailing team pressed, doubling it
}

/** A new Scotch game for a round of this many holes. */
export function newScotch(partner: number, holeCount: number): Scotch {
  return { partner, closest: Array(holeCount).fill(null), presses: Array(holeCount).fill(false) };
}

/** The two teams, as player indexes: the member's first. */
export function scotchTeams(scotch: Scotch): [number[], number[]] {
  return [[0, scotch.partner], [1, 2, 3].filter((index) => index !== scotch.partner)];
}

export interface HolePoints {
  points: [number, number]; // after doubling
  lowBall: Team | null;
  lowTotal: Team | null;
  birdie: boolean;
  multiplier: number; // 1, 2 (birdie or press), or 4 (both)
}

/**
 * One hole's points, once all four have scored (null before that). `scores` and `pars` are by player index, each
 * player's par from their own card.
 */
export function holePoints(
  scores: (number | null)[],
  pars: (number | undefined)[],
  teams: [number[], number[]],
  closest: Team | null,
  pressed: boolean,
): HolePoints | null {
  const teamScores = teams.map((team) => team.map((index) => scores[index]));
  if (teamScores.some((team) => team.some((score) => score === null || score === undefined))) {
    return null;
  }
  const [ours, theirs] = teamScores as [number[], number[]];
  const winner = (a: number, b: number): Team | null => (a < b ? 0 : a > b ? 1 : null);
  const lowBall = winner(Math.min(...ours), Math.min(...theirs));
  const sum = (team: number[]) => team.reduce((total, score) => total + score, 0);
  const lowTotal = winner(sum(ours), sum(theirs));
  const points: [number, number] = [0, 0];
  if (lowBall !== null) points[lowBall] += LOW_BALL_POINTS;
  if (lowTotal !== null) points[lowTotal] += LOW_TOTAL_POINTS;
  if (closest !== null) points[closest] += PROXIMITY_POINTS;
  const birdie = [...teams[0], ...teams[1]].some((index) => {
    const par = pars[index];
    return par !== undefined && (scores[index] as number) <= par - 1;
  });
  const multiplier = (birdie ? 2 : 1) * (pressed ? 2 : 1);
  return { points: [points[0] * multiplier, points[1] * multiplier], lowBall, lowTotal, birdie, multiplier };
}

/** Points so far for each team, adding up every hole all four have scored. */
export function scotchTotals(holes: (HolePoints | null)[]): [number, number] {
  return holes.reduce<[number, number]>(
    (totals, hole) => (hole ? [totals[0] + hole.points[0], totals[1] + hole.points[1]] : totals),
    [0, 0],
  );
}

/** The team behind on points before a hole, who may press it; null when level. */
export function trailingTeam(totals: [number, number]): Team | null {
  return totals[0] < totals[1] ? 0 : totals[0] > totals[1] ? 1 : null;
}

/** "Pat & Lee up 6 (14 to 8)", "All square (10 to 10)", or for a finished round "Pat & Lee win by 6 (24 to 18)". */
export function describeScotch(totals: [number, number], names: [string, string], finished: boolean): string {
  // The leader's points first: "up 6 (14 to 8)".
  const score = `(${Math.max(...totals)} to ${Math.min(...totals)})`;
  const difference = Math.abs(totals[0] - totals[1]);
  if (difference === 0) {
    return finished ? `Tied ${score}` : `All square ${score}`;
  }
  const leader = totals[0] > totals[1] ? names[0] : names[1];
  return finished ? `${leader} win by ${difference} ${score}` : `${leader} up ${difference} ${score}`;
}
