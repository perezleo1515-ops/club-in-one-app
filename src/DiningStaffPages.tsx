import { useState, type FormEvent } from "react";
import {
  bookableDates,
  type DiningSettings,
  formatNight,
  formatParty,
  formatSeating,
  MAX_DRESS_CODE_LENGTH,
  type Reservation,
  seatingTimes,
} from "./dining";
import type { DiningStore } from "./diningStore";
import { parseTypedTime } from "./requests";

interface ReservationsProps {
  settings: DiningSettings | null;
  reservations: Reservation[] | null;
  loadError: string | null;
  store: DiningStore;
}

/** Clubhouse staff see a night's reservations by seating, and can cancel one (the member is told). */
export function DiningReservationsPage({ settings, reservations, loadError, store }: ReservationsProps) {
  const now = new Date();
  const nights = settings ? bookableDates(settings, now) : [];
  const [date, setDate] = useState(nights[0] ?? "");
  const [confirming, setConfirming] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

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
        Loading reservations…
      </p>
    );
  }

  const booked = reservations.filter((reservation) => reservation.date === date && reservation.status === "booked");
  const totalGuests = booked.reduce((sum, reservation) => sum + reservation.partySize, 0);
  const bookedTimes = new Set(booked.map((reservation) => reservation.time));
  // Every seating that has a table, in order, including any outside today's hours (booked before a change).
  const times = [...new Set([...seatingTimes(settings), ...bookedTimes])]
    .filter((time) => bookedTimes.has(time))
    .sort();

  return (
    <section className="card" aria-labelledby="dining-staff-heading">
      <h2 id="dining-staff-heading">Reservations</h2>
      <div className="chip-row scroll" role="group" aria-label="Night">
        {nights.map((night) => (
          <button
            key={night}
            type="button"
            className="chip"
            aria-pressed={night === date}
            onClick={() => setDate(night)}
          >
            {formatNight(night, now)}
          </button>
        ))}
      </div>
      <p className="hint">
        {settings.closedDates.includes(date)
          ? "Closed to member bookings this night."
          : `${booked.length} ${booked.length === 1 ? "table" : "tables"}, ${totalGuests} ${totalGuests === 1 ? "guest" : "guests"}.`}
      </p>
      {error && (
        <p className="errors" role="alert">
          {error}
        </p>
      )}
      {times.length === 0 ? (
        <p className="hint">No reservations this night.</p>
      ) : (
        times.map((time) => {
          const atTime = booked.filter((reservation) => reservation.time === time);
          const guests = atTime.reduce((sum, reservation) => sum + reservation.partySize, 0);
          return (
            <section key={time} className="seating" aria-label={`${formatSeating(time)} seating`}>
              <h3>
                {formatSeating(time)}{" "}
                <span className="hint">
                  {guests} of {settings.maxGuestsPerSeating} guests
                </span>
              </h3>
              <ul className="order-list">
                {atTime.map((reservation) => (
                  <li key={reservation.id}>
                    <strong>{reservation.memberName}</strong>
                    <span>
                      {formatParty(reservation.partySize)}
                      {reservation.notes && ` · ${reservation.notes}`}
                    </span>
                    {confirming === reservation.id ? (
                      <span>
                        Cancel and let {reservation.memberName} know?{" "}
                        <button
                          type="button"
                          className="link-button danger"
                          onClick={async () => {
                            setError(null);
                            try {
                              await store.cancel(reservation, "clubhouse");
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
                      <button
                        type="button"
                        className="link-button"
                        aria-label={`Cancel ${reservation.memberName}'s reservation`}
                        onClick={() => setConfirming(reservation.id)}
                      >
                        Cancel
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          );
        })
      )}
    </section>
  );
}

interface SettingsProps {
  settings: DiningSettings | null;
  store: DiningStore;
}

/** Clubhouse staff set the hours, how many guests each seating holds, and nights the dining room is closed. */
export function DiningSettingsPage({ settings, store }: SettingsProps) {
  if (settings === null) {
    return (
      <p className="card" role="status">
        Loading settings…
      </p>
    );
  }
  // Starts from the settings as they were when the page opened, so saving doesn't reset the form (or its "Saved").
  return <SettingsForm settings={settings} store={store} />;
}

function SettingsForm({ settings, store }: { settings: DiningSettings; store: DiningStore }) {
  const [first, setFirst] = useState(settings.firstSeating);
  const [last, setLast] = useState(settings.lastSeating);
  const [seatingInterval, setSeatingInterval] = useState(String(settings.intervalMinutes));
  const [maxGuests, setMaxGuests] = useState(String(settings.maxGuestsPerSeating));
  const [maxParty, setMaxParty] = useState(String(settings.maxPartySize));
  const [daysAhead, setDaysAhead] = useState(String(settings.daysAhead));
  const [closedDates, setClosedDates] = useState(settings.closedDates);
  const [dressCode, setDressCode] = useState(settings.dressCode ?? "");
  const [newClosed, setNewClosed] = useState("");
  const [status, setStatus] = useState<{ text: string; ok: boolean } | null>(null);
  const now = new Date();

  async function save(event: FormEvent) {
    event.preventDefault();
    const firstSeating = parseTypedTime(first);
    const lastSeating = parseTypedTime(last);
    const numbers = [maxGuests, maxParty, daysAhead].map(Number);
    const problems = [
      ...(firstSeating && lastSeating ? [] : ["Type the first and last seating times, like 5 pm and 8:30 pm."]),
      ...(firstSeating && lastSeating && firstSeating > lastSeating
        ? ["The last seating has to be after the first."]
        : []),
      ...(numbers.every((n) => Number.isInteger(n) && n >= 1 && n <= 200) ? [] : ["Use whole numbers from 1 to 200."]),
      ...(Number(maxParty) <= Number(maxGuests) ? [] : ["The largest party can't be bigger than a seating."]),
    ];
    if (problems.length > 0) {
      setStatus({ text: problems.join(" "), ok: false });
      return;
    }
    try {
      await store.saveSettings({
        firstSeating: firstSeating!,
        lastSeating: lastSeating!,
        intervalMinutes: Number(seatingInterval),
        maxGuestsPerSeating: Number(maxGuests),
        maxPartySize: Number(maxParty),
        daysAhead: Number(daysAhead),
        closedDates: [...closedDates].sort(),
        dressCode: dressCode.trim(),
      });
      setStatus({ text: "Saved. Members see the new times right away.", ok: true });
    } catch (error) {
      setStatus({ text: error instanceof Error ? error.message : "Couldn't save.", ok: false });
    }
  }

  const field = (id: string, label: string, value: string, onChange: (value: string) => void, mode?: "numeric") => (
    <div>
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        value={value}
        inputMode={mode}
        autoComplete="off"
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  );

  return (
    <form className="card dining-settings" onSubmit={save} noValidate>
      <h2>Dining room settings</h2>
      <div className="settings-grid">
        {field("first-seating", "First seating", first, setFirst)}
        {field("last-seating", "Last seating", last, setLast)}
        <div>
          <label htmlFor="seating-interval">Time between seatings</label>
          <select
            id="seating-interval"
            value={seatingInterval}
            onChange={(event) => setSeatingInterval(event.target.value)}
          >
            <option value="15">15 minutes</option>
            <option value="30">30 minutes</option>
            <option value="60">1 hour</option>
          </select>
        </div>
        {field("max-guests", "Guests per seating", maxGuests, setMaxGuests, "numeric")}
        {field("max-party", "Largest party members can book", maxParty, setMaxParty, "numeric")}
        {field("days-ahead", "Days ahead members can book", daysAhead, setDaysAhead, "numeric")}
      </div>
      <div className="dress-code">
        <label htmlFor="dress-code">Dress code (optional)</label>
        <input
          id="dress-code"
          value={dressCode}
          maxLength={MAX_DRESS_CODE_LENGTH}
          placeholder="Jackets preferred"
          autoComplete="off"
          onChange={(event) => setDressCode(event.target.value)}
        />
        <p className="hint">Members see it under the dining room's hours.</p>
      </div>

      <h3>Closed nights</h3>
      <p className="hint">Members can't book these nights, like for a private event. Save settings to apply changes.</p>
      <div className="closed-add">
        <label htmlFor="closed-date" className="visually-hidden">
          Night to close
        </label>
        <input id="closed-date" type="date" value={newClosed} onChange={(event) => setNewClosed(event.target.value)} />
        <button
          type="button"
          className="save-account"
          onClick={() => {
            if (newClosed && !closedDates.includes(newClosed)) {
              setClosedDates([...closedDates, newClosed].sort());
            }
            setNewClosed("");
          }}
        >
          Close this night
        </button>
      </div>
      {closedDates.length > 0 && (
        <ul className="order-list">
          {closedDates.map((date) => (
            <li key={date}>
              <span>{formatNight(date, now)}</span>
              <button
                type="button"
                className="link-button"
                aria-label={`Reopen ${formatNight(date, now)}`}
                onClick={() => setClosedDates(closedDates.filter((other) => other !== date))}
              >
                Reopen
              </button>
            </li>
          ))}
        </ul>
      )}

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
