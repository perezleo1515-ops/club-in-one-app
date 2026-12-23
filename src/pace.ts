// The pace tracker (Leo, 2026-11-23; built 2026-11-30): tells a group whether they're on pace for the club's
// "4 hours or less" (from the paper card), with no extra taps. Using a phone a lot while golfing is rude, so the
// scorecard notes when each hole's scores are all in, and the hole strip shows one quiet line. No sounds, no pop-ups.

/** The club's expected pace for 18 holes, from the paper scorecard. */
export const ROUND_MINUTES = 240;
/** Within this many minutes either way counts as on pace. */
export const ON_PACE_MINUTES = 3;
/** A round left open far longer than any real round (forgotten yesterday, say) shows no pace at all. */
const STALE_MINUTES = 8 * 60;

/**
 * Minutes each hole should take, splitting the 4 hours by par: a par 3 gets less time than a par 5. A 9-hole round
 * gets 2 hours. Holes with no par count as par 4.
 */
export function targetMinutes(pars: (number | undefined)[]): number[] {
  const parOf = (par: number | undefined) => par ?? 4;
  const totalPar = pars.reduce<number>((sum, par) => sum + parOf(par), 0);
  const roundMinutes = (ROUND_MINUTES * pars.length) / 18;
  return pars.map((par) => (roundMinutes * parOf(par)) / totalPar);
}

export type Pace =
  { kind: "on pace" } | { kind: "ahead"; minutes: number } | { kind: "behind"; minutes: number } | { kind: "none" }; // nothing finished yet, or a round left open far too long

/**
 * How the group is doing: the latest hole (in playing order) with all its scores in, compared with where a 4-hour
 * round would be by the end of that hole.
 */
export function paceOf(input: {
  startedAt: string;
  holeFinishedAt: (string | null | undefined)[];
  pars: (number | undefined)[];
}): Pace {
  const lastDone = input.holeFinishedAt.reduce((last, time, index) => (time ? index : last), -1);
  if (lastDone === -1) {
    return { kind: "none" };
  }
  const elapsed = (Date.parse(input.holeFinishedAt[lastDone]!) - Date.parse(input.startedAt)) / 60_000;
  if (!(elapsed >= 0) || elapsed > STALE_MINUTES) {
    return { kind: "none" };
  }
  const expected = targetMinutes(input.pars)
    .slice(0, lastDone + 1)
    .reduce((sum, minutes) => sum + minutes, 0);
  const difference = Math.round(elapsed - expected);
  if (Math.abs(difference) <= ON_PACE_MINUTES) {
    return { kind: "on pace" };
  }
  return difference > 0 ? { kind: "behind", minutes: difference } : { kind: "ahead", minutes: -difference };
}

/** "On pace", "4 min ahead", "6 min behind", or "" when there's nothing to say yet. */
export function describePace(pace: Pace): string {
  switch (pace.kind) {
    case "on pace":
      return "On pace";
    case "ahead":
      return `${pace.minutes} min ahead`;
    case "behind":
      return `${pace.minutes} min behind`;
    case "none":
      return "";
  }
}

/** "3 h 52 min", for how long a finished round took. */
export function formatDuration(startedAt: string, finishedAt: string): string {
  const minutes = Math.round((Date.parse(finishedAt) - Date.parse(startedAt)) / 60_000);
  if (!(minutes >= 0)) {
    return "";
  }
  const hours = Math.floor(minutes / 60);
  return hours > 0 ? `${hours} h ${minutes % 60} min` : `${minutes} min`;
}
