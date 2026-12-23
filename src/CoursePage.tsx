import { useState, type FormEvent } from "react";
import { LOCAL_RULES, SINGLE_TEES, type Hole, type HandicapPair, type Nine } from "./course";
import { MAX_HOLE_DESCRIPTION } from "./holeNotes";
import { formatOfficial, type Official } from "./officials";

interface CoursePageProps {
  nines: Nine[];
  official: Official | null; // today's, or null if the pro hasn't set it
  /** The golf pro only: saves a hole's description. Without it, the page is read-only. */
  onSaveDescription?: (nineName: string, holeNumber: number, description: string) => Promise<void>;
}

/** Pick a nine, then read one hole at a time, so a member can read up on the next hole before teeing off. */
export function CoursePage({ nines, official, onSaveDescription }: CoursePageProps) {
  // Opens on the first nine of today's official.
  const [nineIndex, setNineIndex] = useState(() =>
    Math.max(
      0,
      nines.findIndex((nine) => nine.name === official?.first),
    ),
  );
  const [holeIndex, setHoleIndex] = useState(0);
  const nine = nines[nineIndex];
  const hole = nine.holes[holeIndex];
  const facts = (par: number | undefined, handicap: HandicapPair | undefined) =>
    [par !== undefined && `Par ${par}`, handicap && `Handicap ${handicap.join("/")}`].filter(Boolean).join(" · ");
  const mensFacts = facts(hole.par, hole.handicap);
  const ladiesFacts = facts(hole.ladiesPar, hole.ladiesHandicap);

  function pickNine(index: number) {
    setNineIndex(index);
    setHoleIndex(0); // a different nine starts at its first hole
  }

  return (
    <section className="card course-page" aria-labelledby="hole-heading">
      <p className="official-line">
        Today's official: <strong>{official ? formatOfficial(official) : "not set yet"}</strong>
      </p>
      <div className="nine-picker" role="group" aria-label="Pick a nine">
        {nines.map((other, index) => (
          <button
            key={other.name}
            type="button"
            className={index === nineIndex ? "active" : ""}
            aria-pressed={index === nineIndex}
            onClick={() => pickNine(index)}
          >
            <span className="nine-swatch" style={{ background: other.color }} aria-hidden="true" />
            {other.name}
          </button>
        ))}
      </div>

      <h2 id="hole-heading">
        {nine.name} · Hole {hole.number}
      </h2>
      {mensFacts && (
        <p className="hole-facts">
          {mensFacts}
          {ladiesFacts && ladiesFacts !== mensFacts && <span className="hint"> (ladies: {ladiesFacts})</span>}
        </p>
      )}
      {hole.yards && (
        <ul className="hole-yards" aria-label="Yards from each tee">
          {SINGLE_TEES.map((tee) => (
            <li key={tee}>
              <span className={`tee-swatch tee-${tee.toLowerCase()}`} aria-hidden="true" />
              {tee} <strong>{hole.yards![tee]}</strong>
            </li>
          ))}
        </ul>
      )}
      {onSaveDescription ? (
        // Keyed by hole, so moving to another hole starts with that hole's description and no leftover message.
        <DescriptionEditor
          key={`${nine.name}-${hole.number}`}
          nineName={nine.name}
          hole={hole}
          onSave={onSaveDescription}
        />
      ) : (
        <p className={hole.description ? "hole-description" : "hint"}>{hole.description ?? "No description yet."}</p>
      )}

      <div className="hole-steps">
        <button type="button" onClick={() => setHoleIndex(holeIndex - 1)} disabled={holeIndex === 0}>
          ‹ Previous hole
        </button>
        <button
          type="button"
          onClick={() => setHoleIndex(holeIndex + 1)}
          disabled={holeIndex === nine.holes.length - 1}
        >
          Next hole ›
        </button>
      </div>

      <div className="hole-picker" role="group" aria-label={`Pick a hole on the ${nine.name} nine`}>
        {nine.holes.map((other, index) => (
          <button
            key={other.number}
            type="button"
            className={index === holeIndex ? "active" : ""}
            aria-current={index === holeIndex ? "true" : undefined}
            aria-label={`Hole ${other.number}`}
            onClick={() => setHoleIndex(index)}
          >
            {other.number}
          </button>
        ))}
      </div>

      <details className="local-rules">
        <summary>Local rules</summary>
        <p className="hint">USGA rules govern all play, with these exceptions:</p>
        <ul>
          {LOCAL_RULES.map((rule) => (
            <li key={rule}>{rule}</li>
          ))}
        </ul>
      </details>
    </section>
  );
}

interface DescriptionEditorProps {
  nineName: string;
  hole: Hole;
  onSave: (nineName: string, holeNumber: number, description: string) => Promise<void>;
}

/** The pro's view of a hole: its description, and a button to change it. */
function DescriptionEditor({ nineName, hole, onSave }: DescriptionEditorProps) {
  const [draft, setDraft] = useState<string | null>(null); // null while not editing
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<{ saved: boolean; text: string } | null>(null);
  const label = `${nineName} hole ${hole.number}`;

  async function save(event: FormEvent) {
    event.preventDefault();
    if (draft === null) {
      return;
    }
    if (draft.trim().length > MAX_HOLE_DESCRIPTION) {
      setStatus({ saved: false, text: `Keep it to ${MAX_HOLE_DESCRIPTION} characters or fewer.` });
      return;
    }
    setSaving(true);
    try {
      await onSave(nineName, hole.number, draft);
      setDraft(null);
      setStatus({ saved: true, text: draft.trim() ? "Saved. Members see it now." : "Description removed." });
    } catch (error) {
      setStatus({ saved: false, text: error instanceof Error ? error.message : "Couldn't save. Try again." });
    }
    setSaving(false);
  }

  const message =
    status &&
    (status.saved ? (
      <p className="confirmation" role="status">
        {status.text}
      </p>
    ) : (
      <p className="errors" role="alert">
        {status.text}
      </p>
    ));

  if (draft === null) {
    return (
      <>
        <p className={hole.description ? "hole-description" : "hint"}>
          {hole.description ?? "No description yet. Members see this hole's number only."}
        </p>
        {message}
        <button
          type="button"
          className="secondary"
          onClick={() => {
            setDraft(hole.description ?? "");
            setStatus(null);
          }}
        >
          {hole.description ? `Edit description for ${label}` : `Write a description for ${label}`}
        </button>
      </>
    );
  }

  return (
    <form className="hole-description-editor" onSubmit={save} noValidate>
      <label htmlFor="hole-description">How to play {label}</label>
      <textarea
        id="hole-description"
        // The pro just tapped "Write" or "Edit", so the box is ready to type in.
        autoFocus
        rows={5}
        value={draft}
        placeholder="Where to aim, what to avoid, how the green breaks."
        onChange={(event) => {
          setDraft(event.target.value);
          setStatus(null);
        }}
      />
      <p className="hint">
        {draft.trim().length} / {MAX_HOLE_DESCRIPTION} characters. Leave it empty to remove the description.
      </p>
      {message}
      <div className="editor-actions">
        <button type="submit" className="primary" disabled={saving}>
          {saving ? "Saving…" : "Save description"}
        </button>
        <button type="button" className="secondary" onClick={() => setDraft(null)} disabled={saving}>
          Cancel
        </button>
      </div>
    </form>
  );
}
