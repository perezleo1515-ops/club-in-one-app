import { useEffect, useMemo, useRef, useState } from "react";
import { formatNight, formatSeating } from "./dining";
import { ErrorLine } from "./ErrorLine";
import { dateKey } from "./requests";
import type { DirectoryEntry, TeeTimeStore } from "./teeTimeStore";
import {
  bookableDays,
  describePlayers,
  groupFor,
  groupProblem,
  groupSize,
  isPast,
  MAX_NAME_LENGTH,
  MAX_PLAYERS,
  teeTimesOfDay,
  type Player,
  type TeeSheetSettings,
  type TeeSlot,
  type TeeTime,
} from "./teeTimes";
import { useSave } from "./useSave";

interface TeeTimesPageProps {
  member: { uid: string; name: string };
  store: TeeTimeStore;
  now: Date;
  /** Opens the caddie request form for this day and time. */
  onRequestCaddie: (date: string, time: string) => void;
}

const MAX_SUGGESTIONS = 5;

/** Members book an open time on the tee sheet, with partners, and see and cancel their own tee times. */
export function TeeTimesPage({ member, store, now, onRequestCaddie }: TeeTimesPageProps) {
  const [settings, setSettings] = useState<TeeSheetSettings | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [mine, setMine] = useState<TeeTime[] | null>(null);
  const [directory, setDirectory] = useState<DirectoryEntry[]>([]);
  const today = dateKey(now);

  useEffect(() => store.subscribeSettings(setSettings, setLoadError), [store]);
  useEffect(() => store.subscribeMine(member.uid, today, setMine, setLoadError), [store, member.uid, today]);
  // If the list of members can't load, members can still book with guests.
  useEffect(() => store.subscribeDirectory(setDirectory, () => setDirectory([])), [store]);

  if (loadError) {
    return (
      <p className="card load-error" role="alert">
        {loadError}
      </p>
    );
  }
  if (settings === null || mine === null) {
    return (
      <p className="card" role="status">
        Loading the tee sheet…
      </p>
    );
  }
  return (
    <>
      <BookTeeTime
        member={member}
        settings={settings}
        store={store}
        now={now}
        directory={directory}
        onRequestCaddie={onRequestCaddie}
      />
      <YourTeeTimes member={member} teeTimes={mine} store={store} now={now} />
    </>
  );
}

function BookTeeTime({
  member,
  settings,
  store,
  now,
  directory,
  onRequestCaddie,
}: Omit<TeeTimesPageProps, "now"> & { settings: TeeSheetSettings; now: Date; directory: DirectoryEntry[] }) {
  const days = bookableDays(settings, now);
  const [day, setDay] = useState(days[0]);
  const [slots, setSlots] = useState<Record<string, TeeSlot> | null>(null);
  const [slotsError, setSlotsError] = useState<string | null>(null);
  const [time, setTime] = useState<string | null>(null);
  const [partners, setPartners] = useState<Player[]>([]);
  const [wantsCaddie, setWantsCaddie] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [booked, setBooked] = useState<{ date: string; time: string } | null>(null);
  const { error, saving, run } = useSave();

  useEffect(() => {
    setSlots(null);
    return store.subscribeSlots(day, setSlots, setSlotsError);
  }, [store, day]);
  // The day's times fill a phone screen, so picking one scrolls down to who's playing.
  const groupRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (time !== null) {
      groupRef.current?.scrollIntoView?.({ behavior: "smooth", block: "start" });
    }
  }, [time]);

  const times = teeTimesOfDay(settings).filter((teeTime) => !isPast(day, teeTime, now));
  // Someone else took the picked time while this member was choosing partners.
  const pickedTaken = time !== null && slots?.[time] !== undefined;

  async function book() {
    if (time === null) {
      return;
    }
    const groupError = groupProblem(partners);
    setProblem(groupError);
    if (groupError) {
      return;
    }
    const players = groupFor(
      member,
      partners.map((partner) => ({ ...partner, name: partner.name.trim() })),
    );
    const worked = await run(() =>
      store.book({ date: day, time, bookedByUid: member.uid, bookedByName: member.name, players }),
    );
    if (!worked) {
      return;
    }
    if (wantsCaddie) {
      onRequestCaddie(day, time);
      return;
    }
    setBooked({ date: day, time });
    setTime(null);
    setPartners([]);
  }

  if (booked) {
    return (
      <section className="card tee-booked" role="status">
        <h2>You're booked</h2>
        <p className="tee-booked-when">
          {formatNight(booked.date, now)} at {formatSeating(booked.time)}
        </p>
        <p className="hint">It's under Your tee times below. Your partners see it on their accounts too.</p>
        <button type="button" className="link-button" onClick={() => setBooked(null)}>
          Book another tee time
        </button>
      </section>
    );
  }

  return (
    <section className="card tee-book" aria-labelledby="tee-book-heading">
      <h2 id="tee-book-heading">Book a tee time</h2>
      <h3 className="tee-label">Day</h3>
      <div className="tee-days" role="group" aria-label="Day">
        {days.map((date) => (
          <button
            key={date}
            type="button"
            aria-pressed={date === day}
            className={date === day ? "active" : undefined}
            onClick={() => {
              setDay(date);
              setTime(null);
            }}
          >
            {formatNight(date, now)}
          </button>
        ))}
      </div>

      <h3 className="tee-label">Time</h3>
      {slotsError ? (
        <p className="load-error" role="alert">
          {slotsError}
        </p>
      ) : slots === null ? (
        <p className="hint" role="status">
          Loading open times…
        </p>
      ) : times.length === 0 ? (
        <p className="hint">No more tee times today. Pick another day.</p>
      ) : (
        <div className="tee-times" role="group" aria-label="Time">
          {times.map((teeTime) => {
            const slot = slots[teeTime];
            const label = slot?.blocked ?? (slot ? "Taken" : null);
            return (
              <button
                key={teeTime}
                type="button"
                className={teeTime === time ? "active" : undefined}
                aria-pressed={teeTime === time}
                disabled={slot !== undefined}
                aria-label={label ? `${formatSeating(teeTime)}, ${label}` : formatSeating(teeTime)}
                onClick={() => {
                  setTime(teeTime);
                  setProblem(null);
                }}
              >
                <span>{formatSeating(teeTime)}</span>
                {label && <span className="tee-time-note">{label}</span>}
              </button>
            );
          })}
        </div>
      )}

      {time !== null && (
        <div className="tee-group" ref={groupRef}>
          <h3 className="tee-label">
            {formatNight(day, now)} at {formatSeating(time)}
          </h3>
          {pickedTaken ? (
            <p className="errors" role="alert">
              Someone just booked {formatSeating(time)}. Please pick another time.
            </p>
          ) : (
            <>
              <PartnerPicker member={member} directory={directory} partners={partners} onChange={setPartners} />
              <label className="tee-caddie-choice">
                <input type="checkbox" checked={wantsCaddie} onChange={() => setWantsCaddie(!wantsCaddie)} />
                Request a caddie
              </label>
              {wantsCaddie && (
                <p className="hint">After booking, you'll pick your caddie, with this day and time filled in.</p>
              )}
              {problem && (
                <p className="errors" role="alert">
                  {problem}
                </p>
              )}
              <ErrorLine error={error} />
              <button type="button" className="primary" disabled={saving} onClick={book}>
                {saving ? "Booking…" : `Book ${formatSeating(time)} · ${groupSize(partners.length + 1).toLowerCase()}`}
              </button>
            </>
          )}
        </div>
      )}
    </section>
  );
}

/** You, plus up to three partners: members from the club's list, or guests by name. */
function PartnerPicker({
  member,
  directory,
  partners,
  onChange,
}: {
  member: { uid: string; name: string };
  directory: DirectoryEntry[];
  partners: Player[];
  onChange: (partners: Player[]) => void;
}) {
  const [memberText, setMemberText] = useState("");
  const [guestName, setGuestName] = useState("");
  const full = partners.length >= MAX_PLAYERS - 1;
  const suggestions = useMemo(() => {
    const typed = memberText.trim().toLowerCase();
    if (!typed) {
      return [];
    }
    const inGroup = new Set([member.uid, ...partners.map((partner) => partner.uid)]);
    return directory
      .filter((entry) => !inGroup.has(entry.uid) && entry.name.toLowerCase().includes(typed))
      .sort((a, b) => a.name.localeCompare(b.name))
      .slice(0, MAX_SUGGESTIONS);
  }, [memberText, directory, member.uid, partners]);

  function addGuest() {
    const name = guestName.trim();
    if (!name) {
      return;
    }
    onChange([...partners, { name, uid: null }]);
    setGuestName("");
  }

  return (
    <div className="tee-partners">
      <h4>Who's playing</h4>
      <ul className="tee-players">
        <li>
          <span>{member.name} (you)</span>
        </li>
        {partners.map((partner) => (
          <li key={`${partner.uid ?? "guest"}-${partner.name}`}>
            <span>
              {partner.name}
              {partner.uid === null && <span className="hint"> · guest</span>}
            </span>
            <button
              type="button"
              className="link-button danger"
              aria-label={`Remove ${partner.name}`}
              onClick={() => onChange(partners.filter((other) => other !== partner))}
            >
              Remove
            </button>
          </li>
        ))}
      </ul>
      {full ? (
        <p className="hint">That's a foursome.</p>
      ) : (
        <>
          <label htmlFor="tee-member">Add a member</label>
          <input
            id="tee-member"
            value={memberText}
            placeholder="Start typing a name"
            autoComplete="off"
            autoCapitalize="words"
            onChange={(event) => setMemberText(event.target.value)}
          />
          {memberText.trim() && (
            <div className="caddie-suggestions">
              {suggestions.length === 0 ? (
                <span className="hint">No member by that name. Members appear here once they've opened the app.</span>
              ) : (
                suggestions.map((entry) => (
                  <button
                    key={entry.uid}
                    type="button"
                    onClick={() => {
                      onChange([...partners, { name: entry.name, uid: entry.uid }]);
                      setMemberText("");
                    }}
                  >
                    <span className="suggestion-name">{entry.name}</span>
                  </button>
                ))
              )}
            </div>
          )}
          <label htmlFor="tee-guest">Add a guest</label>
          <div className="tee-guest-row">
            <input
              id="tee-guest"
              value={guestName}
              maxLength={MAX_NAME_LENGTH}
              placeholder="Guest's name"
              autoComplete="off"
              autoCapitalize="words"
              onChange={(event) => setGuestName(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  addGuest();
                }
              }}
            />
            <button type="button" className="save-account" onClick={addGuest} disabled={!guestName.trim()}>
              Add guest
            </button>
          </div>
        </>
      )}
    </div>
  );
}

function YourTeeTimes({
  member,
  teeTimes,
  store,
  now,
}: {
  member: { uid: string };
  teeTimes: TeeTime[];
  store: TeeTimeStore;
  now: Date;
}) {
  const [confirming, setConfirming] = useState<string | null>(null);
  const { error, run } = useSave();
  const upcoming = teeTimes
    .filter((teeTime) => !isPast(teeTime.date, teeTime.time, now))
    .sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time));

  return (
    <section className="card" aria-labelledby="your-tee-times-heading">
      <h2 id="your-tee-times-heading">Your tee times</h2>
      {upcoming.length === 0 ? (
        <p className="hint">No upcoming tee times.</p>
      ) : (
        <ul className="order-list tee-mine">
          {upcoming.map((teeTime) => {
            const when = `${formatNight(teeTime.date, now)} at ${formatSeating(teeTime.time)}`;
            const yours = teeTime.bookedByUid === member.uid;
            return (
              <li key={teeTime.id}>
                <div>
                  <strong>{when}</strong>
                  <p className="hint">{describePlayers(teeTime.players)}</p>
                  {!yours && <p className="hint">Booked by {teeTime.bookedByName}</p>}
                </div>
                {yours &&
                  (confirming === teeTime.id ? (
                    <span className="confirm-cancel">
                      <button
                        type="button"
                        className="link-button danger"
                        onClick={() => void run(() => store.cancel(teeTime))}
                      >
                        Yes, cancel {formatSeating(teeTime.time)}
                      </button>
                      <button type="button" className="link-button" onClick={() => setConfirming(null)}>
                        Keep it
                      </button>
                    </span>
                  ) : (
                    <button
                      type="button"
                      className="link-button"
                      aria-label={`Cancel tee time ${when}`}
                      onClick={() => setConfirming(teeTime.id)}
                    >
                      Cancel
                    </button>
                  ))}
              </li>
            );
          })}
        </ul>
      )}
      <ErrorLine error={error} />
    </section>
  );
}
