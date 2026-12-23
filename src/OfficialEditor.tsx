import { useEffect, useState, type FormEvent } from "react";
import type { Nine } from "./course";
import { formatOfficial, type Official, type OfficialStore } from "./officials";
import { addDays, dateKey, formatRequestDate } from "./requests";

interface OfficialEditorProps {
  nines: Nine[];
  store: OfficialStore;
  by: { uid: string; name: string };
}

// The pro can set the official up to two weeks ahead.
const MAX_DAYS_AHEAD = 14;

/** The golf pro's control: pick a day, then which nine is played first and which second. */
export function OfficialEditor({ nines, store, by }: OfficialEditorProps) {
  const today = dateKey(new Date());
  const [date, setDate] = useState(today);
  const [current, setCurrent] = useState<Official | null | undefined>(undefined); // undefined while loading
  const [loadError, setLoadError] = useState<string | null>(null);
  const [first, setFirst] = useState("");
  const [second, setSecond] = useState("");
  const [status, setStatus] = useState<{ text: string; saved: boolean } | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setCurrent(undefined);
    return store.subscribe(
      date,
      (official) => {
        setCurrent(official);
        setLoadError(null);
        setFirst(official?.first ?? "");
        setSecond(official?.second ?? "");
      },
      setLoadError,
    );
  }, [store, date]);

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!first || !second) {
      setStatus({ text: "Pick the first nine and the second nine.", saved: false });
      return;
    }
    if (first === second) {
      setStatus({ text: "The first and second nines have to be different.", saved: false });
      return;
    }
    setSaving(true);
    setStatus(null);
    try {
      await store.set(date, { first, second }, by);
      setStatus({
        text: `Saved: ${formatRequestDate(date)} is ${formatOfficial({ first, second })}. Everyone's app shows it now.`,
        saved: true,
      });
    } catch (error) {
      setStatus({ text: error instanceof Error ? error.message : "Couldn't save. Try again.", saved: false });
    }
    setSaving(false);
  }

  const nineChoice = (id: string, label: string, value: string, onChange: (value: string) => void) => (
    <div>
      <label htmlFor={id}>{label}</label>
      <select
        id={id}
        value={value}
        onChange={(event) => {
          onChange(event.target.value);
          setStatus(null);
        }}
      >
        <option value="">Pick a nine…</option>
        {nines.map((nine) => (
          <option key={nine.name} value={nine.name}>
            {nine.name}
          </option>
        ))}
      </select>
    </div>
  );

  return (
    <form className="card official-editor" onSubmit={save} noValidate>
      <h2>Set the official</h2>
      <label htmlFor="official-date">Day</label>
      <input
        id="official-date"
        type="date"
        value={date}
        min={today}
        max={dateKey(addDays(new Date(), MAX_DAYS_AHEAD))}
        onChange={(event) => {
          if (event.target.value) {
            setDate(event.target.value);
            setStatus(null);
          }
        }}
      />
      <p className="hint">
        {loadError ??
          (current === undefined
            ? "Loading…"
            : current
              ? `${formatRequestDate(date)}: ${formatOfficial(current)}, set by ${current.setByName} at ${new Date(
                  current.setAt,
                ).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}.`
              : `${formatRequestDate(date)}: not set yet.`)}
      </p>
      <div className="official-nines">
        {nineChoice("official-first", "First nine", first, setFirst)}
        {nineChoice("official-second", "Second nine", second, setSecond)}
      </div>
      {status &&
        (status.saved ? (
          <p className="confirmation" role="status">
            {status.text}
          </p>
        ) : (
          <p className="errors" role="alert">
            {status.text}
          </p>
        ))}
      <button type="submit" className="primary" disabled={saving}>
        {saving ? "Saving…" : "Save official"}
      </button>
    </form>
  );
}
