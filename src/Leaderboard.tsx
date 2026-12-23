import { useState } from "react";
import { projectedNumbers } from "./promotions";
import { rankByPoints, startOfPreviousWeek, startOfWeek, type LeaderboardRow, type RankedEntry } from "./ratings";
import { useRoster } from "./RosterContext";

interface LeaderboardProps {
  rows: LeaderboardRow[]; // one row per caddie, including caddies with 0 points
  now: Date;
  highlightCaddieNumber?: string; // a signed-in caddie's own number, so they can spot themselves
}

// Each list shows this many caddies until "Show all" is tapped.
const TOP_COUNT = 10;

function formatPoints(points: number): string {
  return points > 0 ? `+${points}` : String(points);
}

function formatDay(date: Date): string {
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

interface RankedListProps {
  id: string;
  title: string;
  dates: string;
  entries: RankedEntry[];
  projectedNumbers?: Map<string, string>; // this year's number -> next year's number (year to date only)
  highlightCaddieNumber?: string;
}

/**
 * The rows to show: everyone when expanded, otherwise the top 10, plus the signed-in caddie's own row if they're
 * further down, so a caddie can always find themselves.
 */
function visibleEntries(entries: RankedEntry[], expanded: boolean, ownNumber?: string): RankedEntry[] {
  if (expanded) {
    return entries;
  }
  const top = entries.slice(0, TOP_COUNT);
  const own = entries.find((entry) => entry.caddieNumber === ownNumber);
  return own && !top.includes(own) ? [...top, own] : top;
}

function RankedList({ id, title, dates, entries, projectedNumbers, highlightCaddieNumber }: RankedListProps) {
  const roster = useRoster();
  const [expanded, setExpanded] = useState(false);
  const headingId = `${id}-heading`;

  return (
    <section className="ranked-list" aria-labelledby={headingId}>
      <h3 id={headingId}>{title}</h3>
      <p className="hint">{dates}</p>
      <table className="leaderboard">
        <thead>
          <tr>
            <th scope="col">#</th>
            <th scope="col">Caddie</th>
            <th scope="col">Points</th>
            {projectedNumbers && <th scope="col">Next year</th>}
          </tr>
        </thead>
        <tbody>
          {visibleEntries(entries, expanded, highlightCaddieNumber).map((entry) => (
            <tr key={entry.caddieNumber} className={entry.caddieNumber === highlightCaddieNumber ? "own-row" : ""}>
              <td>{entry.rank}</td>
              <td>
                <span className="caddie-number">{entry.caddieNumber}</span>
                <span className="caddie-name">{roster.find(entry.caddieNumber)?.name ?? "Unknown caddie"}</span>
                {entry.caddieNumber === highlightCaddieNumber && <span className="you-badge">You</span>}
              </td>
              <td className={entry.points < 0 ? "negative" : ""}>{formatPoints(entry.points)}</td>
              {projectedNumbers && (
                <td className="projected-number">{projectedNumbers.get(entry.caddieNumber) ?? "Not returning"}</td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
      {entries.length > TOP_COUNT && (
        <button type="button" className="show-all" onClick={() => setExpanded(!expanded)}>
          {expanded ? `Show top ${TOP_COUNT}` : `Show all ${entries.length}`}
        </button>
      )}
    </section>
  );
}

export function Leaderboard({ rows, now, highlightCaddieNumber }: LeaderboardProps) {
  const roster = useRoster();
  const weekStart = startOfWeek(now);
  const lastWeekStart = startOfPreviousWeek(now);
  const lastWeekEnd = new Date(weekStart);
  lastWeekEnd.setDate(lastWeekEnd.getDate() - 1);

  const nextYearNumbers = projectedNumbers(rows, roster.caddies);

  return (
    <section className="card">
      <h2>Leaderboard</h2>
      {rows.every((row) => row.yearToDatePoints === 0 && row.lastWeekPoints === 0) && (
        <p className="empty">No points yet this year. Every caddie starts at 0 until golfers submit ratings.</p>
      )}
      <div className="ranked-lists">
        <RankedList
          id="last-week"
          title="Last week"
          dates={`${formatDay(lastWeekStart)} – ${formatDay(lastWeekEnd)}`}
          entries={rankByPoints(rows.map((row) => ({ caddieNumber: row.caddieNumber, points: row.lastWeekPoints })))}
          highlightCaddieNumber={highlightCaddieNumber}
        />
        <RankedList
          id="this-week"
          title="This week"
          dates={`${formatDay(weekStart)} – today`}
          entries={rankByPoints(rows.map((row) => ({ caddieNumber: row.caddieNumber, points: row.weeklyPoints })))}
          highlightCaddieNumber={highlightCaddieNumber}
        />
        <RankedList
          id="year-to-date"
          title="Year to date"
          dates={`${now.getFullYear()} season · next year's number if it ended today`}
          entries={rankByPoints(rows.map((row) => ({ caddieNumber: row.caddieNumber, points: row.yearToDatePoints })))}
          projectedNumbers={nextYearNumbers}
          highlightCaddieNumber={highlightCaddieNumber}
        />
      </div>
    </section>
  );
}
