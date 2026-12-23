import { useMemo, useState, type FormEvent } from "react";
import { CaddieLookup } from "./CaddieLookup";
import {
  byTeeTime,
  caddiesStillNeeded,
  isRatKey,
  MAX_CADDIES_PER_GROUP,
  upNext,
  type LoopGroup,
  type RollCallEntry,
} from "./loops";
import type { LoopStore } from "./loopStore";
import { formatRequestTime, parseTypedTime, type CaddieRequest } from "./requests";
import { caddieLabel, createRoster, ratKey, type Rat } from "./roster";
import { RosterContext, useRoster } from "./RosterContext";

interface LoopBoardPageProps {
  /** The caddie master runs the board; everyone else (caddies, Rats, the shack screen) watches it. */
  canEdit: boolean;
  ownKey?: string; // the signed-in caddie's number or Rat key, to point out their own place
  today: string;
  rollCall: RollCallEntry[] | null;
  groups: LoopGroup[] | null;
  loadError: string | null;
  lastWeekPoints: Map<string, number>;
  store: LoopStore;
  rats: Rat[]; // Rats with accounts, for roll call
  confirmedRequests: CaddieRequest[]; // today's confirmed caddie requests (caddie master only)
}

/** Runs an action and keeps its error to show. */
function useAction() {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "That didn't work. Try again.");
    }
    setBusy(false);
  }
  return { error, busy, run };
}

/** Today's loops: roll call, who's up next, and the groups going out. */
export function LoopBoardPage(props: LoopBoardPageProps) {
  const { canEdit, ownKey, rollCall, groups, loadError, lastWeekPoints } = props;
  if (loadError) {
    return (
      <p className="card load-error" role="alert">
        {loadError}
      </p>
    );
  }
  if (rollCall === null || groups === null) {
    return (
      <p className="card" role="status">
        Loading today's board…
      </p>
    );
  }
  const queue = upNext(rollCall, lastWeekPoints);
  const ownEntry = ownKey ? rollCall.find((entry) => entry.caddieKey === ownKey) : undefined;
  const ownGroup =
    ownEntry?.status === "out"
      ? [...groups]
          .sort(byTeeTime)
          .reverse()
          .find((group) => group.assignments.some((a) => a.caddieKey === ownKey))
      : undefined;
  const ownPlace = ownKey ? queue.findIndex((entry) => entry.caddieKey === ownKey) : -1;

  return (
    <>
      {ownKey && (
        <p className="card own-loop" role="status">
          {ownGroup
            ? `You're out with ${ownGroup.memberName}, around ${formatRequestTime(ownGroup.time)}.`
            : ownPlace >= 0
              ? `You're checked in: number ${ownPlace + 1} in line.`
              : "You're not checked in today. See the caddie master."}
        </p>
      )}
      <div className="loop-board">
        <UpNext queue={queue} lastWeekPoints={lastWeekPoints} ownKey={ownKey} />
        <Groups {...props} rollCall={rollCall} groups={groups} queue={queue} />
        {canEdit && <RollCall {...props} rollCall={rollCall} />}
      </div>
    </>
  );
}

function UpNext({
  queue,
  lastWeekPoints,
  ownKey,
}: {
  queue: RollCallEntry[];
  lastWeekPoints: Map<string, number>;
  ownKey?: string;
}) {
  return (
    <section className="card" aria-labelledby="up-next-heading">
      <h2 id="up-next-heading">Up next</h2>
      <p className="hint">By last week's points. Caddies back from a loop go to the back of the line.</p>
      {queue.length === 0 ? (
        <p className="hint">Nobody is waiting. Check caddies in at roll call.</p>
      ) : (
        <ol className="up-next">
          {queue.map((entry, index) => (
            <li key={entry.caddieKey} className={entry.caddieKey === ownKey ? "own-row" : ""}>
              <span>
                {entry.caddieName} <span className="hint">({caddieLabel(entry.caddieKey)})</span>
                {entry.caddieKey === ownKey && <strong> · You</strong>}
              </span>
              <span className="hint">
                {entry.loops > 0
                  ? `back from loop ${entry.loops}`
                  : isRatKey(entry.caddieKey)
                    ? "Rat"
                    : `${lastWeekPoints.get(entry.caddieKey) ?? 0} pts last week`}
                {index === 0 && <span className="new-badge">Next up</span>}
              </span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

function Groups({
  canEdit,
  ownKey,
  today,
  rollCall,
  groups,
  queue,
  store,
  confirmedRequests,
}: LoopBoardPageProps & { rollCall: RollCallEntry[]; groups: LoopGroup[]; queue: RollCallEntry[] }) {
  const sorted = [...groups].sort(byTeeTime);
  const onBoard = new Set(groups.map((group) => `${group.memberName}|${group.time}`));
  // Confirmed requests not on the board yet, so the caddie master can add them with their caddie in one tap.
  const requested = confirmedRequests.filter((request) => !onBoard.has(`${request.memberName}|${request.time}`));
  return (
    <section className="card" aria-labelledby="groups-heading">
      <h2 id="groups-heading">Groups today</h2>
      {canEdit && <AddGroup today={today} store={store} />}
      {canEdit && requested.length > 0 && (
        <div className="requested-groups">
          <h3>Requested caddies</h3>
          <ul className="order-list">
            {requested.map((request) => (
              <RequestedGroup key={request.id} request={request} rollCall={rollCall} today={today} store={store} />
            ))}
          </ul>
        </div>
      )}
      {sorted.length === 0 ? (
        <p className="hint">No groups yet today.</p>
      ) : (
        <ul className="order-list loop-groups">
          {sorted.map((group) => (
            <GroupRow
              key={group.id}
              group={group}
              canEdit={canEdit}
              ownKey={ownKey}
              rollCall={rollCall}
              queue={queue}
              store={store}
            />
          ))}
        </ul>
      )}
    </section>
  );
}

function AddGroup({ today, store }: { today: string; store: LoopStore }) {
  const [memberName, setMemberName] = useState("");
  const [time, setTime] = useState("");
  const [needed, setNeeded] = useState(1);
  const [problem, setProblem] = useState<string | null>(null);
  const { error, busy, run } = useAction();

  async function add(event: FormEvent) {
    event.preventDefault();
    const parsed = parseTypedTime(time);
    if (!memberName.trim() || !parsed) {
      setProblem(!memberName.trim() ? "Type whose group it is." : "Type about what time, like 10:30.");
      return;
    }
    setProblem(null);
    await run(() =>
      store.addGroup({ date: today, time: parsed, memberName: memberName.trim(), caddiesNeeded: needed }),
    );
    setMemberName("");
    setTime("");
    setNeeded(1);
  }

  return (
    <form className="add-group" onSubmit={add} noValidate>
      <div>
        <label htmlFor="group-member">Whose group?</label>
        <input
          id="group-member"
          value={memberName}
          placeholder="Member's name"
          autoCapitalize="words"
          autoComplete="off"
          onChange={(event) => setMemberName(event.target.value)}
        />
      </div>
      <div>
        <label htmlFor="group-time">About what time?</label>
        <input
          id="group-time"
          value={time}
          placeholder="10:30"
          autoComplete="off"
          onChange={(e) => setTime(e.target.value)}
        />
      </div>
      <div className="chip-row" role="group" aria-label="Caddies needed">
        {Array.from({ length: MAX_CADDIES_PER_GROUP }, (_, index) => index + 1).map((count) => (
          <button
            key={count}
            type="button"
            className="chip"
            aria-pressed={count === needed}
            aria-label={`${count} ${count === 1 ? "caddie" : "caddies"}`}
            onClick={() => setNeeded(count)}
          >
            {count}
          </button>
        ))}
      </div>
      <button type="submit" className="save-account" disabled={busy}>
        Add group
      </button>
      {(problem ?? error) && (
        <p className="errors" role="alert">
          {problem ?? error}
        </p>
      )}
    </form>
  );
}

function RequestedGroup({
  request,
  rollCall,
  today,
  store,
}: {
  request: CaddieRequest;
  rollCall: RollCallEntry[];
  today: string;
  store: LoopStore;
}) {
  const { error, busy, run } = useAction();
  const entry = rollCall.find((candidate) => candidate.caddieKey === request.caddieKey);
  return (
    <li>
      <span>
        <strong>{formatRequestTime(request.time)}</strong> · {request.memberName} requested {request.caddieName} (
        {caddieLabel(request.caddieKey)})
      </span>
      {entry?.status === "available" ? (
        <button
          type="button"
          className="save-account"
          disabled={busy}
          onClick={() =>
            run(() =>
              store.addGroup({ date: today, time: request.time, memberName: request.memberName, caddiesNeeded: 1 }, [
                { caddieKey: request.caddieKey, caddieName: request.caddieName, double: false },
              ]),
            )
          }
        >
          Send out {request.caddieName}
        </button>
      ) : (
        <span className="hint">
          {entry ? `${request.caddieName} is out on a loop.` : `${request.caddieName} isn't checked in yet.`}
        </span>
      )}
      {error && (
        <span className="field-error" role="alert">
          {error}
        </span>
      )}
    </li>
  );
}

function GroupRow({
  group,
  canEdit,
  ownKey,
  rollCall,
  queue,
  store,
}: {
  group: LoopGroup;
  canEdit: boolean;
  ownKey?: string;
  rollCall: RollCallEntry[];
  queue: RollCallEntry[];
  store: LoopStore;
}) {
  const { error, busy, run } = useAction();
  const [pick, setPick] = useState("");
  const [double, setDouble] = useState(false);
  const stillNeeded = caddiesStillNeeded(group);
  const suggestion = queue[0];
  const chosen = queue.find((entry) => entry.caddieKey === pick) ?? suggestion;
  const statusOf = (caddieKey: string) => rollCall.find((entry) => entry.caddieKey === caddieKey);
  const groupLabel = `${group.memberName} at ${formatRequestTime(group.time)}`;

  return (
    <li className={group.assignments.some((a) => a.caddieKey === ownKey) ? "own-row" : ""}>
      <span>
        <strong>{formatRequestTime(group.time)}</strong> · {group.memberName}{" "}
        <span className="hint">
          ({group.assignments.length} of {group.caddiesNeeded} {group.caddiesNeeded === 1 ? "caddie" : "caddies"})
        </span>
      </span>
      {group.assignments.length > 0 && (
        <ul className="assigned">
          {group.assignments.map((assignment) => {
            const entry = statusOf(assignment.caddieKey);
            const stillOut = entry?.status === "out";
            return (
              <li key={assignment.caddieKey}>
                {assignment.caddieName} ({caddieLabel(assignment.caddieKey)}){assignment.double && " · double"}
                {assignment.caddieKey === ownKey && <strong> · You</strong>}
                {canEdit && stillOut && (
                  <>
                    {" "}
                    <button
                      type="button"
                      className="link-button"
                      disabled={busy}
                      aria-label={`${assignment.caddieName} is back`}
                      onClick={() => run(() => store.markBack(group.date, assignment.caddieKey))}
                    >
                      Back
                    </button>{" "}
                    <button
                      type="button"
                      className="link-button"
                      disabled={busy}
                      aria-label={`Take ${assignment.caddieName} off ${groupLabel}`}
                      onClick={() => run(() => store.unassign(group, assignment.caddieKey))}
                    >
                      Undo
                    </button>
                  </>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {canEdit && stillNeeded > 0 && (
        <div className="assign-row">
          {queue.length === 0 ? (
            <span className="hint">Nobody is available to send out.</span>
          ) : (
            <>
              <label className="visually-hidden" htmlFor={`pick-${group.id}`}>
                Caddie for {groupLabel}
              </label>
              <select id={`pick-${group.id}`} value={chosen?.caddieKey ?? ""} onChange={(e) => setPick(e.target.value)}>
                {queue.map((entry, index) => (
                  <option key={entry.caddieKey} value={entry.caddieKey}>
                    {entry.caddieName} ({caddieLabel(entry.caddieKey)}){index === 0 ? " · next up" : ""}
                  </option>
                ))}
              </select>
              <label className="checkbox double">
                <input type="checkbox" checked={double} onChange={(e) => setDouble(e.target.checked)} />
                Double
              </label>
              <button
                type="button"
                className="save-account"
                disabled={busy || !chosen}
                aria-label={`Send ${chosen?.caddieName ?? "a caddie"} out with ${groupLabel}`}
                onClick={() =>
                  chosen &&
                  run(async () => {
                    await store.assign(group, chosen, double);
                    setPick("");
                    setDouble(false);
                  })
                }
              >
                Send out
              </button>
            </>
          )}
        </div>
      )}
      {canEdit && group.assignments.length === 0 && (
        <button
          type="button"
          className="link-button"
          disabled={busy}
          aria-label={`Remove ${groupLabel}`}
          onClick={() => run(() => store.removeGroup(group))}
        >
          Remove group
        </button>
      )}
      {error && (
        <span className="field-error" role="alert">
          {error}
        </span>
      )}
    </li>
  );
}

function RollCall({ today, rollCall, store, rats }: LoopBoardPageProps & { rollCall: RollCallEntry[] }) {
  const roster = useRoster();
  // Numbered caddies and Rats with accounts can be checked in.
  const everyone = useMemo(
    () =>
      createRoster([
        ...roster.caddies,
        ...rats.filter((rat) => rat.hasAccount).map((rat) => ({ number: ratKey(rat.id), name: rat.name })),
      ]),
    [roster, rats],
  );
  const [typed, setTyped] = useState("");
  const { error, busy, run } = useAction();
  const found = everyone.find(typed);
  const alreadyIn = found && rollCall.some((entry) => entry.caddieKey === found.number);
  const sorted = [...rollCall].sort((a, b) => a.checkedInAt.localeCompare(b.checkedInAt));

  return (
    <section className="card" aria-labelledby="roll-call-heading">
      <h2 id="roll-call-heading">Roll call</h2>
      <div className="roll-call-add">
        <label htmlFor="roll-call-caddie">Check in a caddie</label>
        <input
          id="roll-call-caddie"
          value={typed}
          placeholder="Name or number"
          autoCapitalize="words"
          autoComplete="off"
          onChange={(event) => setTyped(event.target.value)}
        />
        <RosterContext.Provider value={everyone}>
          <CaddieLookup typedText={typed} favorites={[]} onPick={(caddie) => setTyped(caddie.name)} />
        </RosterContext.Provider>
        <button
          type="button"
          className="save-account"
          disabled={busy || !found || alreadyIn}
          onClick={() =>
            found &&
            run(async () => {
              await store.checkIn(today, { caddieKey: found.number, caddieName: found.name });
              setTyped("");
            })
          }
        >
          {alreadyIn ? "Already checked in" : found ? `Check in ${found.name}` : "Check in"}
        </button>
      </div>
      {error && (
        <p className="errors" role="alert">
          {error}
        </p>
      )}
      <h3>
        Checked in <span className="hint">({rollCall.length})</span>
      </h3>
      {sorted.length === 0 ? (
        <p className="hint">Nobody yet.</p>
      ) : (
        <ul className="order-list">
          {sorted.map((entry) => (
            <li key={entry.caddieKey}>
              <span>
                {entry.caddieName} <span className="hint">({caddieLabel(entry.caddieKey)})</span>
              </span>
              <span className="order-status">
                {entry.status === "out" ? "Out on a loop" : entry.loops > 0 ? `Back · ${entry.loops} today` : "Waiting"}
              </span>
              {entry.loops === 0 && entry.status === "available" && (
                <button
                  type="button"
                  className="link-button"
                  disabled={busy}
                  aria-label={`Undo check-in for ${entry.caddieName}`}
                  onClick={() => run(() => store.undoCheckIn(today, entry.caddieKey))}
                >
                  Undo
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
