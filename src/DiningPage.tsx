import { useEffect, useState } from "react";
import {
  bookableDates,
  formatNight,
  formatParty,
  formatSeating,
  MAX_NOTES_LENGTH,
  seatingState,
  seatingTimes,
  type DiningSettings,
  type Reservation,
} from "./dining";
import type { DiningStore } from "./diningStore";
import { dateKey } from "./requests";

interface DiningPageProps {
  member: { uid: string; name: string };
  settings: DiningSettings | null; // null while loading
  reservations: Reservation[] | null;
  loadError: string | null;
  store: DiningStore;
  onSeen: (reservation: Reservation) => void;
}

/**
 * Dinner at the clubhouse: party size, then the night, then an open time, confirmed on the spot. Laid out like fine
 * dining (Leo, 2026-12-06: "look more elegant, like fine dining"): an evening palette, a printed-menu feel, and a
 * reservation card that builds as you choose.
 */
export function DiningPage({ member, settings, reservations, loadError, store, onSeen }: DiningPageProps) {
  // Seeing a reservation the clubhouse cancelled counts as being told.
  useEffect(() => {
    (reservations ?? []).filter((reservation) => reservation.memberUnseen).forEach(onSeen);
  }, [reservations, onSeen]);

  if (loadError) {
    return (
      <p className="card load-error" role="alert">
        {loadError}
      </p>
    );
  }
  if (settings === null || reservations === null) {
    return (
      <p className="card" role="status">
        Loading the clubhouse…
      </p>
    );
  }
  return (
    <div className="fine-dining">
      <BookTable member={member} settings={settings} reservations={reservations} store={store} />
      <YourReservations reservations={reservations} store={store} />
    </div>
  );
}

function BookTable({
  member,
  settings,
  reservations,
  store,
}: {
  member: { uid: string; name: string };
  settings: DiningSettings;
  reservations: Reservation[];
  store: DiningStore;
}) {
  const now = new Date();
  const nights = bookableDates(settings, now);
  const [partySize, setPartySize] = useState(2);
  const [pickedDate, setDate] = useState(nights[0]);
  // A page left open past midnight moves on to today rather than offering a night that's gone.
  const date = pickedDate < nights[0] ? nights[0] : pickedDate;
  const [time, setTime] = useState<string | null>(null);
  const [notes, setNotes] = useState("");
  const [guestsByTime, setGuestsByTime] = useState<Record<string, number> | null>(null);
  const [seatingsError, setSeatingsError] = useState<string | null>(null);
  const [status, setStatus] = useState<{ text: string; ok: boolean } | null>(null);
  const [confirmed, setConfirmed] = useState<{ partySize: number; date: string; time: string } | null>(null);
  const [booking, setBooking] = useState(false);

  useEffect(() => {
    setGuestsByTime(null);
    return store.subscribeSeatings(
      date,
      (loaded) => {
        setGuestsByTime(loaded);
        setSeatingsError(null);
      },
      setSeatingsError,
    );
  }, [store, date]);

  const closed = settings.closedDates.includes(date);
  const alreadyBooked = reservations.find(
    (reservation) => reservation.status === "booked" && reservation.date === date,
  );
  const times = seatingTimes(settings);
  const state = (seating: string) =>
    seatingState(settings, date, seating, guestsByTime?.[seating] ?? 0, partySize, now);
  // A time that stopped being open (the party grew, or someone booked it) is let go.
  const chosen = time && guestsByTime && state(time) === "open" ? time : null;

  function change(update: () => void) {
    setStatus(null);
    setConfirmed(null);
    update();
  }

  async function reserve() {
    if (!chosen || booking) {
      return;
    }
    setBooking(true);
    setStatus(null);
    try {
      await store.book(
        { memberUid: member.uid, memberName: member.name, date, time: chosen, partySize, notes: notes.trim() },
        settings.maxGuestsPerSeating,
      );
      setConfirmed({ partySize, date, time: chosen });
      setTime(null);
      setNotes("");
    } catch (error) {
      setStatus({ text: error instanceof Error ? error.message : "That didn't work. Try again.", ok: false });
    }
    setBooking(false);
  }

  return (
    <section className="dining" aria-labelledby="dining-heading">
      <div className="fd-header">
        <PlaceSetting />
        <h2 id="dining-heading">
          Dinner at the <em>Clubhouse</em>
        </h2>
        <p className="fd-subtitle">
          Seatings {formatSeating(settings.firstSeating)} to {formatSeating(settings.lastSeating)}
          {settings.dressCode?.trim() && ` · ${settings.dressCode.trim()}`}
        </p>
      </div>

      {confirmed ? (
        <Confirmation name={member.name} {...confirmed} now={now} onAnother={() => setConfirmed(null)} />
      ) : (
        <>
          <h3 className="fd-label">Party of</h3>
          <div className="fd-party" role="group" aria-label="Party size">
            <button
              type="button"
              aria-label="Fewer guests"
              disabled={partySize <= 1}
              onClick={() => change(() => setPartySize(partySize - 1))}
            >
              −
            </button>
            <span className="fd-party-size" aria-live="polite">
              {partySize}
            </span>
            <button
              type="button"
              aria-label="More guests"
              disabled={partySize >= settings.maxPartySize}
              onClick={() => change(() => setPartySize(partySize + 1))}
            >
              +
            </button>
          </div>
          {partySize >= settings.maxPartySize && <p className="fd-hint">Larger party? Call the clubhouse.</p>}

          <h3 className="fd-label">Evening</h3>
          <div className="fd-nights" role="group" aria-label="Night">
            {nights.map((night) => {
              const nightClosed = settings.closedDates.includes(night);
              const { top, middle } = nightCard(night, now);
              return (
                <button
                  key={night}
                  type="button"
                  className="fd-night"
                  aria-pressed={night === date}
                  aria-label={`${formatNight(night, now)}${nightClosed ? ", closed" : ""}`}
                  onClick={() => change(() => setDate(night))}
                >
                  <span className="fd-night-top">{nightClosed ? "Closed" : top}</span>
                  <span className="fd-night-day">{middle}</span>
                </button>
              );
            })}
          </div>

          <h3 className="fd-label">Seating</h3>
          {seatingsError ? (
            <p className="load-error" role="alert">
              {seatingsError}
            </p>
          ) : closed ? (
            <p className="fd-hint">
              The dining room is closed {formatNight(date, now).toLowerCase()}. Pick another evening.
            </p>
          ) : alreadyBooked ? (
            <p className="fd-hint">
              You already have a table {formatNight(date, now).toLowerCase()} at {formatSeating(alreadyBooked.time)}.
              Cancel it below to pick a different time.
            </p>
          ) : guestsByTime === null ? (
            <p className="fd-hint" role="status">
              Finding open tables…
            </p>
          ) : (
            <div className="fd-times" role="group" aria-label="Time">
              {times.map((seating) => {
                const seatingNow = state(seating);
                return (
                  <button
                    key={seating}
                    type="button"
                    className="fd-time"
                    aria-pressed={seating === chosen}
                    disabled={seatingNow !== "open"}
                    aria-label={`${formatSeating(seating)}${seatingNow === "full" ? ", full" : ""}`}
                    onClick={() => change(() => setTime(seating))}
                  >
                    {formatSeating(seating).replace(" PM", "").replace(" AM", " am")}
                    {seatingNow === "full" && <span className="fd-full">Full</span>}
                  </button>
                );
              })}
            </div>
          )}

          {chosen && !closed && !alreadyBooked && (
            <div className="fd-ticket">
              <p className="fd-ticket-party">{partyInWords(partySize)}</p>
              <p className="fd-ticket-when">
                {longNight(date)} · {formatSeating(chosen)}
              </p>
              <label htmlFor="dining-notes" className="fd-notes-label">
                Occasion or requests (optional)
              </label>
              <input
                id="dining-notes"
                value={notes}
                maxLength={MAX_NOTES_LENGTH}
                placeholder="An anniversary, a booth, a high chair…"
                autoComplete="off"
                onChange={(event) => setNotes(event.target.value)}
              />
              <button
                type="button"
                className="fd-reserve"
                disabled={booking}
                aria-label={`Reserve · ${formatParty(partySize)} · ${formatNight(date, now)} at ${formatSeating(chosen)}`}
                onClick={reserve}
              >
                {booking ? "Reserving…" : "Reserve"}
              </button>
            </div>
          )}
        </>
      )}
      {status && !status.ok && (
        <p className="errors" role="alert">
          {status.text}
        </p>
      )}
    </section>
  );
}

/** The card a member sees once their table is booked, like a confirmation from a fine restaurant. */
function Confirmation({
  name,
  partySize,
  date,
  time,
  now,
  onAnother,
}: {
  name: string;
  partySize: number;
  date: string;
  time: string;
  now: Date;
  onAnother: () => void;
}) {
  return (
    <div className="fd-confirmed" role="status">
      <span className="visually-hidden">
        You're all set: {formatParty(partySize).toLowerCase()}, {formatNight(date, now)} at {formatSeating(time)}.
      </span>
      <p className="fd-label" aria-hidden="true">
        Reservation confirmed
      </p>
      <p className="fd-confirmed-name">{name}</p>
      <p className="fd-ticket-party">{partyInWords(partySize)}</p>
      <p className="fd-confirmed-date">{longNight(date)}</p>
      <p className="fd-confirmed-time">{formatSeating(time)}</p>
      <p className="fd-welcome">We look forward to welcoming you.</p>
      <button type="button" className="link-button" onClick={onAnother}>
        Reserve another table
      </button>
    </div>
  );
}

/** A small gold place setting, standing in for a photo of the dining room. */
function PlaceSetting() {
  return (
    <svg className="fd-emblem" width="58" height="42" viewBox="0 0 46 34" aria-hidden="true" focusable="false">
      <ellipse cx="23" cy="20" rx="13" ry="9" fill="none" stroke="currentColor" strokeWidth="1.2" />
      <ellipse cx="23" cy="20" rx="7" ry="4.5" fill="none" stroke="currentColor" strokeWidth="0.9" />
      <path
        d="M5 9v20M3 9v6a2 2 0 0 0 4 0V9M41 8c-2 3-2 7 0 9v12"
        stroke="currentColor"
        strokeWidth="1.2"
        fill="none"
      />
    </svg>
  );
}

const NUMBER_WORDS = [
  "",
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
  "nine",
  "ten",
  "eleven",
  "twelve",
];

/** "Party of two", or "A table for one". */
function partyInWords(size: number): string {
  return size === 1 ? "A table for one" : `Party of ${NUMBER_WORDS[size] ?? size}`;
}

/** "Wednesday, December 9" */
function longNight(date: string): string {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(year, month - 1, day).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
}

/** A night's card: "Tonight" over "Dec 8", or "Wed" over "Dec 9". */
function nightCard(date: string, now: Date): { top: string; middle: string } {
  const [year, month, day] = date.split("-").map(Number);
  const night = new Date(year, month - 1, day);
  const relative = formatNight(date, now);
  return {
    top:
      relative === "Today"
        ? "Tonight"
        : relative === "Tomorrow"
          ? "Tomorrow"
          : night.toLocaleDateString("en-US", { weekday: "short" }),
    middle: night.toLocaleDateString("en-US", { month: "short", day: "numeric" }),
  };
}

function YourReservations({ reservations, store }: { reservations: Reservation[]; store: DiningStore }) {
  const now = new Date();
  const today = dateKey(now);
  const upcoming = reservations
    .filter((reservation) => reservation.date >= today)
    .sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time));
  const [confirming, setConfirming] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  return (
    <section className="fd-yours" aria-labelledby="your-reservations-heading">
      <h2 id="your-reservations-heading" className="fd-label">
        Your reservations
      </h2>
      {error && (
        <p className="errors" role="alert">
          {error}
        </p>
      )}
      {upcoming.length === 0 ? (
        <p className="fd-hint">No upcoming reservations.</p>
      ) : (
        <ul className="fd-list">
          {upcoming.map((reservation) => (
            <li key={reservation.id} className={`reservation-${reservation.status}`}>
              <strong>
                {formatNight(reservation.date, now)} at {formatSeating(reservation.time)}
              </strong>
              <span>
                {formatParty(reservation.partySize)}
                {reservation.notes && ` · ${reservation.notes}`}
              </span>
              {reservation.status === "cancelled" ? (
                <span className="order-status">
                  {reservation.cancelledBy === "clubhouse"
                    ? "Cancelled by the clubhouse. Please call them with any questions."
                    : "Cancelled"}
                </span>
              ) : confirming === reservation.id ? (
                <span>
                  Cancel this reservation?{" "}
                  <button
                    type="button"
                    className="link-button danger"
                    onClick={async () => {
                      setError(null);
                      try {
                        await store.cancel(reservation, "member");
                      } catch (caught) {
                        setError(caught instanceof Error ? caught.message : "Couldn't cancel.");
                      }
                      setConfirming(null);
                    }}
                  >
                    Yes, cancel
                  </button>{" "}
                  <button type="button" className="link-button" onClick={() => setConfirming(null)}>
                    Keep it
                  </button>
                </span>
              ) : (
                <button type="button" className="link-button" onClick={() => setConfirming(reservation.id)}>
                  Cancel reservation
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
