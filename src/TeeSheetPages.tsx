import { useEffect, useState, type FormEvent } from "react";
import { formatNight, formatSeating } from "./dining";
import { ErrorLine } from "./ErrorLine";
import { dateKey, parseTypedTime } from "./requests";
import type { TeeTimeStore } from "./teeTimeStore";
import {
  bookableDays,
  describePlayers,
  groupSize,
  INTERVAL_CHOICES,
  MAX_BLOCK_LABEL_LENGTH,
  teeTimesOfDay,
  timesBetween,
  type TeeSheetSettings,
  type TeeSlot,
  type TeeTime,
} from "./teeTimes";
import { useSave } from "./useSave";

interface TeeSheetProps {
  store: TeeTimeStore;
  now: Date;
}

/** The pro's settings, kept up to date. */
function useTeeSettings(store: TeeTimeStore) {
  const [settings, setSettings] = useState<TeeSheetSettings | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => store.subscribeSettings(setSettings, setError), [store]);
  return { settings, error };
}

function LoadingOrError({ error }: { error: string | null }) {
  return error ? (
    <p className="card load-error" role="alert">
      {error}
    </p>
  ) : (
    <p className="card" role="status">
      Loading the tee sheet…
    </p>
  );
}

/** The golf pro's tee sheet: every time of a day, who's playing, and blocks for events. */
export function TeeSheetPage({ store, now }: TeeSheetProps) {
  const { settings, error } = useTeeSettings(store);
  if (!settings) {
    return <LoadingOrError error={error} />;
  }
  return <TeeSheet store={store} now={now} settings={settings} />;
}

function TeeSheet({ store, now, settings }: TeeSheetProps & { settings: TeeSheetSettings }) {
  // The pro can look a little further ahead than members, to block times for events early.
  const days = bookableDays({ ...settings, daysAhead: Math.max(settings.daysAhead, 14) }, now);
  const [day, setDay] = useState(dateKey(now));
  const [slots, setSlots] = useState<Record<string, TeeSlot> | null>(null);
  const [groups, setGroups] = useState<TeeTime[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const { error, run } = useSave();

  useEffect(() => {
    setSlots(null);
    return store.subscribeSlots(day, setSlots, setLoadError);
  }, [store, day]);
  useEffect(() => {
    setGroups(null);
    return store.subscribeDay(day, setGroups, setLoadError);
  }, [store, day]);

  const groupById = new Map((groups ?? []).map((group) => [group.id, group]));
  const booked = (groups ?? []).length;

  return (
    <>
      <section className="card tee-form">
        <h2>Tee sheet</h2>
        <label htmlFor="tee-sheet-day">Day</label>
        <select id="tee-sheet-day" value={day} onChange={(event) => setDay(event.target.value)}>
          {days.map((date) => (
            <option key={date} value={date}>
              {formatNight(date, now)}
            </option>
          ))}
        </select>
      </section>
      <BlockTimes store={store} settings={settings} day={day} now={now} />
      <section className="card tee-sheet" aria-labelledby="tee-sheet-heading">
        <h2 id="tee-sheet-heading">Times on {formatNight(day, now)}</h2>
        {loadError ? (
          <p className="load-error" role="alert">
            {loadError}
          </p>
        ) : slots === null || groups === null ? (
          <p className="hint" role="status">
            Loading…
          </p>
        ) : (
          <>
            <p className="hint">
              {booked === 0 ? "No groups booked yet." : `${booked} ${booked === 1 ? "group" : "groups"} booked.`}
            </p>
            <ul className="order-list tee-sheet-rows">
              {/* Groups booked before the pro changed the spacing stay on the sheet at their own times. */}
              {[...new Set([...teeTimesOfDay(settings), ...Object.keys(slots)])].sort().map((time) => {
                const slot = slots[time];
                const group = slot?.teeTimeId ? groupById.get(slot.teeTimeId) : undefined;
                return (
                  <li key={time} className={slot ? "taken" : undefined}>
                    <strong className="tee-sheet-time">{formatSeating(time)}</strong>
                    <span className="tee-sheet-who">
                      {slot?.blocked !== undefined ? (
                        <em>Blocked: {slot.blocked}</em>
                      ) : group ? (
                        <>
                          {describePlayers(group.players)}{" "}
                          <span className="hint">· {groupSize(group.players.length).toLowerCase()}</span>
                        </>
                      ) : slot ? (
                        "Booked"
                      ) : (
                        <span className="hint">Open</span>
                      )}
                    </span>
                    {slot?.blocked !== undefined && (
                      <button
                        type="button"
                        className="link-button"
                        aria-label={`Unblock ${formatSeating(time)}`}
                        onClick={() => void run(() => store.unblock(day, time))}
                      >
                        Unblock
                      </button>
                    )}
                    {group &&
                      (confirming === group.id ? (
                        <span className="confirm-cancel">
                          <button
                            type="button"
                            className="link-button danger"
                            onClick={() => void run(() => store.cancel(group))}
                          >
                            Yes, cancel
                          </button>{" "}
                          <button type="button" className="link-button" onClick={() => setConfirming(null)}>
                            Keep it
                          </button>
                        </span>
                      ) : (
                        <button
                          type="button"
                          className="link-button"
                          aria-label={`Cancel ${group.bookedByName}'s ${formatSeating(time)} tee time`}
                          onClick={() => setConfirming(group.id)}
                        >
                          Cancel
                        </button>
                      ))}
                  </li>
                );
              })}
            </ul>
          </>
        )}
        <ErrorLine error={error} />
      </section>
    </>
  );
}

/** Blocks a run of open times on the shown day, like 8:00 to 8:30 for a member-guest. */
function BlockTimes({
  store,
  settings,
  day,
  now,
}: {
  store: TeeTimeStore;
  settings: TeeSheetSettings;
  day: string;
  now: Date;
}) {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [label, setLabel] = useState("");
  const [result, setResult] = useState<string | null>(null);
  const { error, saving, run } = useSave();
  const [problem, setProblem] = useState<string | null>(null);

  async function block(event: FormEvent) {
    event.preventDefault();
    setResult(null);
    const start = parseTypedTime(from);
    const end = parseTypedTime(to || from);
    const times = start && end ? timesBetween(settings, start, end) : [];
    const why =
      !start || !end
        ? "Type the first and last times to block, like 8:00 and 8:30."
        : !label.trim()
          ? "Say what it's for, like Member-guest."
          : times.length === 0
            ? "No tee times fall in that range."
            : null;
    setProblem(why);
    if (why) {
      return;
    }
    let blocked = 0;
    const worked = await run(async () => {
      blocked = await store.block(day, times, label.trim());
    });
    if (worked) {
      const skipped = times.length - blocked;
      setResult(
        `Blocked ${blocked} ${blocked === 1 ? "time" : "times"} on ${formatNight(day, now)}` +
          (skipped > 0 ? `. ${skipped} already booked or blocked ${skipped === 1 ? "was" : "were"} left alone.` : "."),
      );
      setFrom("");
      setTo("");
      setLabel("");
    }
  }

  return (
    <form className="card tee-block tee-form" onSubmit={block} noValidate>
      <h2>Block times for {formatNight(day, now)}</h2>
      <p className="hint">Members can't book blocked times. They see what it's for, like "Member-guest".</p>
      <div className="settings-grid">
        <div>
          <label htmlFor="block-from">From</label>
          <input
            id="block-from"
            value={from}
            placeholder="8:00"
            autoComplete="off"
            onChange={(e) => setFrom(e.target.value)}
          />
        </div>
        <div>
          <label htmlFor="block-to">To</label>
          <input
            id="block-to"
            value={to}
            placeholder="8:30"
            autoComplete="off"
            onChange={(e) => setTo(e.target.value)}
          />
        </div>
        <div>
          <label htmlFor="block-label">What it's for</label>
          <input
            id="block-label"
            value={label}
            maxLength={MAX_BLOCK_LABEL_LENGTH}
            placeholder="Member-guest"
            autoComplete="off"
            onChange={(e) => setLabel(e.target.value)}
          />
        </div>
      </div>
      {problem && (
        <p className="errors" role="alert">
          {problem}
        </p>
      )}
      <ErrorLine error={error} />
      {result && (
        <p className="confirmation" role="status">
          {result}
        </p>
      )}
      <button type="submit" className="primary" disabled={saving}>
        {saving ? "Blocking…" : "Block these times"}
      </button>
    </form>
  );
}

/** The pro sets the first and last tee times, the spacing, and how far ahead members can book. */
export function TeeSheetSettingsPage({ store }: { store: TeeTimeStore }) {
  const { settings, error } = useTeeSettings(store);
  if (!settings) {
    return <LoadingOrError error={error} />;
  }
  // Starts from the settings as they were when the page opened, so saving doesn't reset the form.
  return <TeeSettingsForm settings={settings} store={store} />;
}

function TeeSettingsForm({ settings, store }: { settings: TeeSheetSettings; store: TeeTimeStore }) {
  const [first, setFirst] = useState(formatSeating(settings.firstTime));
  const [last, setLast] = useState(formatSeating(settings.lastTime));
  const [spacing, setSpacing] = useState(String(settings.intervalMinutes));
  const [daysAhead, setDaysAhead] = useState(String(settings.daysAhead));
  const [status, setStatus] = useState<{ text: string; ok: boolean } | null>(null);

  async function save(event: FormEvent) {
    event.preventDefault();
    const firstTime = parseTypedTime(first);
    const lastTime = parseTypedTime(last);
    const days = Number(daysAhead);
    const problems = [
      ...(firstTime && lastTime ? [] : ["Type the first and last tee times, like 7:00 am and 4:00 pm."]),
      ...(firstTime && lastTime && firstTime > lastTime ? ["The last tee time has to be after the first."] : []),
      ...(Number.isInteger(days) && days >= 1 && days <= 30 ? [] : ["Members can book 1 to 30 days ahead."]),
    ];
    if (problems.length > 0) {
      setStatus({ text: problems.join(" "), ok: false });
      return;
    }
    try {
      await store.saveSettings({
        firstTime: firstTime!,
        lastTime: lastTime!,
        intervalMinutes: Number(spacing),
        daysAhead: days,
      });
      setStatus({ text: "Saved. Members see the new tee times right away.", ok: true });
    } catch (caught) {
      setStatus({ text: caught instanceof Error ? caught.message : "Couldn't save.", ok: false });
    }
  }

  return (
    <form className="card tee-form" onSubmit={save} noValidate>
      <h2>Tee sheet settings</h2>
      <div className="settings-grid">
        <div>
          <label htmlFor="tee-first">First tee time</label>
          <input id="tee-first" value={first} autoComplete="off" onChange={(e) => setFirst(e.target.value)} />
        </div>
        <div>
          <label htmlFor="tee-last">Last tee time</label>
          <input id="tee-last" value={last} autoComplete="off" onChange={(e) => setLast(e.target.value)} />
        </div>
        <div>
          <label htmlFor="tee-interval">Time between tee times</label>
          <select id="tee-interval" value={spacing} onChange={(e) => setSpacing(e.target.value)}>
            {INTERVAL_CHOICES.map((minutes) => (
              <option key={minutes} value={minutes}>
                {minutes} minutes
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="tee-days-ahead">Days ahead members can book</label>
          <input
            id="tee-days-ahead"
            value={daysAhead}
            inputMode="numeric"
            autoComplete="off"
            onChange={(e) => setDaysAhead(e.target.value)}
          />
        </div>
      </div>
      <p className="hint">Groups already booked keep their times, even if they no longer fit the new spacing.</p>
      {status && (
        <p className={status.ok ? "confirmation" : "errors"} role={status.ok ? "status" : "alert"}>
          {status.text}
        </p>
      )}
      <button type="submit" className="primary">
        Save settings
      </button>
    </form>
  );
}
