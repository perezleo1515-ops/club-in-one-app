// Skins (Leo, 2026-11-30: "implement it with its standard rules"). Everyone in the group plays, gross scores. Each
// hole is worth one skin; the lowest score wins it, but only if nobody ties it. A tie carries the skin to the next
// hole, so that hole is worth two, and so on. Skins still carrying after the last hole are left unclaimed.

export interface SkinsHole {
  winner: number | null; // the player who won it, or null for a tie (carried)
  worth: number; // skins at stake on this hole, carry-overs included
}

export interface SkinsResult {
  holes: (SkinsHole | null)[]; // null for holes not yet decided (not everyone has scored, or an earlier hole hasn't)
  won: number[]; // skins won, per player
  carrying: number; // skins riding on the next hole (or unclaimed, once the round is over)
}

/**
 * Plays out the skins hole by hole, in playing order. `scores` is per player, per hole. A hole someone hasn't
 * scored stops the count there, since the carry-over has to be settled in order.
 */
export function skinsResult(scores: (number | null)[][]): SkinsResult {
  const holeCount = scores[0]?.length ?? 0;
  const holes: (SkinsHole | null)[] = Array(holeCount).fill(null);
  const won = scores.map(() => 0);
  let carrying = 0;
  for (let hole = 0; hole < holeCount; hole++) {
    const onHole = scores.map((playerScores) => playerScores[hole]);
    if (onHole.some((score) => score === null || score === undefined)) {
      break;
    }
    const worth = carrying + 1;
    const low = Math.min(...(onHole as number[]));
    const lowest = onHole.flatMap((score, player) => (score === low ? [player] : []));
    if (lowest.length === 1) {
      won[lowest[0]] += worth;
      carrying = 0;
      holes[hole] = { winner: lowest[0], worth };
    } else {
      carrying = worth;
      holes[hole] = { winner: null, worth };
    }
  }
  return { holes, won, carrying };
}

/** "Pat 3 · Sam 1 · 2 carrying", or at the finish "Pat 3 · Sam 1 · 2 unclaimed". Players with no skins are left out. */
export function describeSkins(result: SkinsResult, names: string[], finished: boolean): string {
  const winners = names.flatMap((name, player) => (result.won[player] > 0 ? [`${name} ${result.won[player]}`] : []));
  const carry = result.carrying > 0 ? [`${result.carrying} ${finished ? "unclaimed" : "carrying"}`] : [];
  const parts = [...winners, ...carry];
  return parts.length > 0 ? parts.join(" · ") : "No skins won yet";
}
