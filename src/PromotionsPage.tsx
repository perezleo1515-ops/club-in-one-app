import { useState } from "react";
import type { Account } from "./accounts";
import { planEndOfSeason, type EndOfSeasonPlan } from "./season";
import {
  B_PROMOTION_POINTS,
  computeNextYear,
  nextSeasonYear,
  type NextYearCaddie,
  type PromotionChange,
  type SeasonCaddie,
} from "./promotions";
import type { LeaderboardRow } from "./ratings";
import type { Caddie } from "./roster";
import { useRoster } from "./RosterContext";

interface PromotionsPageProps {
  leaderboard: LeaderboardRow[];
  /** Caddie master only: everything needed to end the season for real. */
  endSeason?: {
    accounts: Account[];
    seasonNumber: number;
    /** Caddie requests still open (waiting or confirmed, today or later). The season can't end until there are none. */
    openRequests: number;
    /** Resolves to an error message, or null if the season ended. */
    onEnd: (plan: EndOfSeasonPlan) => Promise<string | null>;
  };
}

const CHANGE_LABELS: Record<PromotionChange, string> = {
  promoted: "↑ Promoted",
  dropped: "↓ Moved down",
  stayed: "",
  secondYearB: "2nd-year B",
  new: "New",
};

const NEXT_YEAR_GROUPS = [
  { letter: "H", title: "Honor caddies" },
  { letter: "A", title: "A caddies" },
  { letter: "B", title: "B caddies" },
];

function NextYearTable({ caddies }: { caddies: NextYearCaddie[] }) {
  return (
    <table className="promotions">
      <thead>
        <tr>
          <th scope="col">Next year</th>
          <th scope="col">Name</th>
          <th scope="col">This year</th>
          <th scope="col">Points</th>
        </tr>
      </thead>
      <tbody>
        {caddies.map((caddie) => (
          <tr key={caddie.newNumber}>
            <td className="caddie-number">{caddie.newNumber}</td>
            <td>
              {caddie.name}
              {CHANGE_LABELS[caddie.change] && (
                <span className={`change-badge ${caddie.change}`}>{CHANGE_LABELS[caddie.change]}</span>
              )}
            </td>
            <td>{caddie.oldNumber ?? "—"}</td>
            <td>{caddie.points ?? "—"}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/**
 * Made-up season totals (roughly 90 to 230) so the preview can be tried before a real season of ratings exists.
 * Every eighth B caddie is treated as second-year so the "Not returning" list can be seen too.
 */
function withSamplePoints(caddie: Caddie, index: number): SeasonCaddie {
  return {
    ...caddie,
    points: 90 + ((index * 53) % 141),
    secondYearB: caddie.number.startsWith("B-") && index % 8 === 0,
  };
}

export function PromotionsPage({ leaderboard, endSeason }: PromotionsPageProps) {
  const [useSamplePoints, setUseSamplePoints] = useState(false);
  const pointsByNumber = new Map(leaderboard.map((row) => [row.caddieNumber, row.yearToDatePoints]));
  const roster = useRoster();
  const thisYear: SeasonCaddie[] = useSamplePoints
    ? roster.caddies.map(withSamplePoints)
    : roster.caddies.map((caddie) => ({ ...caddie, points: pointsByNumber.get(caddie.number) ?? 0 }));
  const nextYear = computeNextYear(thisYear, [], nextSeasonYear(new Date()));

  return (
    <section className="card">
      <h2>Next season preview</h2>
      <p className="hint">
        Next year's numbers if the season ended today. This is a preview only. Nothing changes yet.
      </p>
      <label className="checkbox">
        <input
          type="checkbox"
          checked={useSamplePoints}
          onChange={(event) => setUseSamplePoints(event.target.checked)}
        />
        Preview with sample points instead of this year's ratings
      </label>
      {!useSamplePoints && leaderboard.every((row) => row.yearToDatePoints === 0) && (
        <p className="empty">
          No ratings yet this year, so every caddie has 0 points. Turn on sample points to see how promotions work.
        </p>
      )}
      {endSeason && !useSamplePoints && <EndSeason leaderboard={leaderboard} {...endSeason} />}
      <ul className="promotion-rules">
        <li>
          B caddies need <strong>{B_PROMOTION_POINTS}</strong> points to reach A.
        </li>
        <li>
          Top B score: <strong>{nextYear.topBScore ?? "—"}</strong>. A and Honor caddies need more than this to be Honor
          next year.
        </li>
      </ul>

      {NEXT_YEAR_GROUPS.map(({ letter, title }) => {
        const caddies = nextYear.caddies.filter((caddie) => caddie.newNumber.startsWith(`${letter}-`));
        return (
          <section key={letter} className="roster-group">
            <h3>
              {title} <span className="hint">({caddies.length})</span>
            </h3>
            {caddies.length === 0 ? <p className="empty">Nobody</p> : <NextYearTable caddies={caddies} />}
          </section>
        );
      })}

      <section className="roster-group" aria-labelledby="becoming-rats-heading">
        <h3 id="becoming-rats-heading">
          Becoming Rats <span className="hint">({nextYear.becomingRats.length})</span>
        </h3>
        {nextYear.becomingRats.length === 0 ? (
          <p className="empty">Nobody. Caddies who will be in college next summer are listed here.</p>
        ) : (
          <>
            <p className="hint">In college next summer, so they leave the numbered list. No ratings or points.</p>
            <ul>
              {nextYear.becomingRats.map((caddie) => (
                <li key={caddie.number}>
                  {caddie.number} {caddie.name}
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      <section className="roster-group">
        <h3>
          Not returning <span className="hint">({nextYear.fired.length})</span>
        </h3>
        {nextYear.fired.length === 0 ? (
          <p className="empty">Nobody. Second-year B caddies who miss {B_PROMOTION_POINTS} points are listed here.</p>
        ) : (
          <ul>
            {nextYear.fired.map((caddie) => (
              <li key={caddie.number}>
                {caddie.number} {caddie.name} ({caddie.points} points)
              </li>
            ))}
          </ul>
        )}
      </section>
    </section>
  );
}

/**
 * Applies the preview for real, after a summary of everything that will change. It can't be undone, so the app keeps a
 * copy of the old roster, and the caddie master confirms first.
 */
function EndSeason({
  leaderboard,
  accounts,
  openRequests,
  onEnd,
}: { leaderboard: LeaderboardRow[] } & NonNullable<PromotionsPageProps["endSeason"]>) {
  const roster = useRoster();
  const [confirming, setConfirming] = useState(false);
  const [ending, setEnding] = useState(false);
  const [status, setStatus] = useState<{ text: string; ok: boolean } | null>(null);
  const plan = planEndOfSeason(roster.allCaddies, leaderboard, accounts, new Date());
  const moved = plan.accountChanges.filter((change) => change.role === "caddie").length;
  const toRats = plan.accountChanges.filter((change) => change.role === "rat").length;
  const removed = plan.accountChanges.filter((change) => change.role === "declined").length;

  async function end() {
    setEnding(true);
    setStatus(null);
    const error = await onEnd(plan);
    setEnding(false);
    setConfirming(false);
    setStatus(
      error
        ? { text: error, ok: false }
        : {
            text: "The season is over. Everyone has their new number, and the leaderboard starts fresh at zero.",
            ok: true,
          },
    );
  }

  return (
    <div className="end-season">
      {status && (
        <p className={status.ok ? "confirmation" : "errors"} role={status.ok ? "status" : "alert"}>
          {status.text}
        </p>
      )}
      {openRequests > 0 && (
        <p className="hint">
          {openRequests === 1 ? "1 caddie request is" : `${openRequests} caddie requests are`} still open. Requests are
          filed under caddie numbers, so finish or decline them on the Requests tab before ending the season.
        </p>
      )}
      {!confirming ? (
        <button
          type="button"
          className="decline-account"
          disabled={openRequests > 0}
          onClick={() => setConfirming(true)}
        >
          End season…
        </button>
      ) : (
        <div className="end-season-confirm" role="group" aria-label="End the season">
          <h3>End the season and apply these numbers?</h3>
          {leaderboard.every((row) => row.yearToDatePoints === 0) && (
            <p className="errors" role="alert">
              No caddie has any points this season, so ending it now would move every Honor caddie down to A. Only end
              the season once this season's ratings are in.
            </p>
          )}
          <ul>
            <li>
              {plan.caddies.length} caddies move to next year's numbers, as shown below. {plan.nextYear.fired.length}{" "}
              {plan.nextYear.fired.length === 1 ? "caddie is" : "caddies are"} not returning, and{" "}
              {plan.nextYear.becomingRats.length}{" "}
              {plan.nextYear.becomingRats.length === 1 ? "becomes a Rat" : "become Rats"}.
            </li>
            <li>
              Accounts: {moved} {moved === 1 ? "caddie moves" : "caddies move"} to their new number, {toRats}{" "}
              {toRats === 1 ? "becomes a Rat" : "become Rats"}, and {removed} {removed === 1 ? "loses" : "lose"} access.
            </li>
            <li>The leaderboard starts fresh at zero. This season's ratings are kept, but no longer count.</li>
            <li>Members' favorites follow their caddies to their new numbers.</li>
            <li>This can't be undone. A copy of today's roster is kept.</li>
          </ul>
          <button type="button" className="decline-account" disabled={ending} onClick={end}>
            {ending ? "Ending the season…" : "Yes, end the season"}
          </button>{" "}
          <button type="button" className="link-button" onClick={() => setConfirming(false)}>
            Not yet
          </button>
        </div>
      )}
    </div>
  );
}
