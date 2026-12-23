import { useState, type FormEvent } from "react";
import { CaddieLookup } from "./CaddieLookup";
import {
  contentsOf,
  describeEdit,
  IMPROVEMENT_AREAS,
  RATING_LEVELS,
  type ImprovementArea,
  type RatingCard,
  type RatingChange,
  type RatingContents,
  type RatingLevel,
} from "./ratings";
import { useRoster } from "./RosterContext";

/** What the caddie master can do to a rating. Each resolves to an error message, or null once it's saved. */
export interface RatingEditActions {
  onEdit: (card: RatingCard, after: RatingContents, reason: string) => Promise<string | null>;
  onDelete: (card: RatingCard, reason: string) => Promise<string | null>;
}

const MAX_REASON_LENGTH = 300;

function ReasonField({ id, value, onChange }: { id: string; value: string; onChange: (reason: string) => void }) {
  return (
    <div className="field">
      <label htmlFor={id}>Reason (kept in the change history)</label>
      <input
        id={id}
        value={value}
        maxLength={MAX_REASON_LENGTH}
        onChange={(event) => onChange(event.target.value)}
        placeholder="e.g. Golfer tapped the wrong rating"
      />
    </div>
  );
}

function Problems({ problems }: { problems: string[] }) {
  if (problems.length === 0) {
    return null;
  }
  return (
    <ul className="errors" role="alert">
      {problems.map((problem) => (
        <li key={problem}>{problem}</li>
      ))}
    </ul>
  );
}

/** Change any part of a rating, with a reason. Moving it to another caddie moves its points too. */
export function EditRatingForm({
  card,
  onSave,
  onCancel,
}: {
  card: RatingCard;
  onSave: (after: RatingContents, reason: string) => Promise<string | null>;
  onCancel: () => void;
}) {
  const roster = useRoster();
  const [caddieText, setCaddieText] = useState(card.caddieNumber);
  const [rating, setRating] = useState<RatingLevel>(card.rating);
  const [improvements, setImprovements] = useState<ImprovementArea[]>(card.improvements);
  const [golferName, setGolferName] = useState(card.golferName);
  const [reason, setReason] = useState("");
  const [problems, setProblems] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const idFor = (part: string) => `edit-${card.id}-${part}`;

  function toggle(area: ImprovementArea) {
    setImprovements((current) => (current.includes(area) ? current.filter((a) => a !== area) : [...current, area]));
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    const caddie = roster.find(caddieText);
    const after: RatingContents | null = caddie
      ? {
          caddieNumber: caddie.number,
          rating,
          // Keep the card's order, so the history doesn't list a reordering as a change.
          improvements: IMPROVEMENT_AREAS.filter((area) => improvements.includes(area)),
          golferName: golferName.trim(),
        }
      : null;
    const found: string[] = [];
    if (!caddie) {
      found.push("Pick the caddie this rating is for.");
    }
    if (!golferName.trim()) {
      found.push("Enter the member's name.");
    }
    if (!reason.trim()) {
      found.push("Say why you're changing it. The reason is kept in the change history.");
    }
    if (after && describeEdit(contentsOf(card), after, (number) => number).length === 0) {
      found.push("Nothing has changed yet.");
    }
    setProblems(found);
    if (found.length > 0 || !after) {
      return;
    }
    setSaving(true);
    const error = await onSave(after, reason.trim());
    setSaving(false);
    if (error) {
      setProblems([error]);
    }
  }

  return (
    <form className="rating-editor" onSubmit={save} noValidate>
      <div className="field">
        <label htmlFor={idFor("caddie")}>Caddie</label>
        <input
          id={idFor("caddie")}
          value={caddieText}
          onChange={(event) => setCaddieText(event.target.value)}
          autoComplete="off"
        />
        <CaddieLookup typedText={caddieText} favorites={[]} onPick={(caddie) => setCaddieText(caddie.number)} />
      </div>
      <fieldset className="field">
        <legend>Rating</legend>
        <div className="choice-row">
          {RATING_LEVELS.map((level) => (
            <label key={level} className="checkbox">
              <input type="radio" name={idFor("rating")} checked={rating === level} onChange={() => setRating(level)} />
              {level}
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset className="field">
        <legend>Needs instruction in</legend>
        <div className="editor-boxes">
          {IMPROVEMENT_AREAS.map((area) => (
            <label key={area} className="checkbox">
              <input type="checkbox" checked={improvements.includes(area)} onChange={() => toggle(area)} />
              {area}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="field">
        <label htmlFor={idFor("member")}>Member's name</label>
        <input id={idFor("member")} value={golferName} onChange={(event) => setGolferName(event.target.value)} />
      </div>
      <ReasonField id={idFor("reason")} value={reason} onChange={setReason} />
      <Problems problems={problems} />
      <div className="editor-buttons">
        <button type="submit" className="save-account" disabled={saving}>
          {saving ? "Saving…" : "Save changes"}
        </button>
        <button type="button" className="link-button" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}

/** Delete a rating, with a reason. It stops counting, but the history keeps what it said. */
export function DeleteRatingForm({
  card,
  onDelete,
  onCancel,
}: {
  card: RatingCard;
  onDelete: (reason: string) => Promise<string | null>;
  onCancel: () => void;
}) {
  const [reason, setReason] = useState("");
  const [problems, setProblems] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  async function confirm(event: FormEvent) {
    event.preventDefault();
    if (!reason.trim()) {
      setProblems(["Say why you're deleting it. The reason is kept in the change history."]);
      return;
    }
    setSaving(true);
    const error = await onDelete(reason.trim());
    setSaving(false);
    setProblems(error ? [error] : []);
  }

  return (
    <form className="rating-editor" onSubmit={confirm} noValidate>
      <p>Delete this rating? It will stop counting toward points. The change history keeps a record of it.</p>
      <ReasonField id={`delete-${card.id}-reason`} value={reason} onChange={setReason} />
      <Problems problems={problems} />
      <div className="editor-buttons">
        <button type="submit" className="decline-account" disabled={saving}>
          {saving ? "Deleting…" : "Delete rating"}
        </button>
        <button type="button" className="link-button" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}

const CHANGE_TITLES: Record<RatingChange["kind"], string> = {
  added: "Paper card entered",
  edited: "Rating edited",
  deleted: "Rating deleted",
};

function formatWhen(isoDate: string): string {
  return new Date(isoDate).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

/** Every paper card entered, rating edited, and rating deleted, newest first, with who did it and why. */
export function ChangeHistory({ changes, error }: { changes: RatingChange[] | null; error: string | null }) {
  const roster = useRoster();
  const caddieLabel = (number: string) => {
    const caddie = roster.find(number);
    return caddie ? `${caddie.number} ${caddie.name}` : number;
  };
  const summary = (contents: RatingContents) =>
    `${caddieLabel(contents.caddieNumber)}: ${contents.rating} from ${contents.golferName}`;

  return (
    <section className="change-history" aria-labelledby="change-history-heading">
      <h3 id="change-history-heading">
        Change history <span className="hint">({changes?.length ?? 0})</span>
      </h3>
      {error ? (
        <p className="load-error" role="alert">
          {error}
        </p>
      ) : changes === null ? (
        <p role="status">Loading the change history…</p>
      ) : changes.length === 0 ? (
        <p className="empty">No changes yet. Paper cards you enter, and ratings you edit or delete, are listed here.</p>
      ) : (
        <ul className="review-list">
          {[...changes]
            .sort((a, b) => b.at.localeCompare(a.at))
            .map((change) => (
              <li key={change.id}>
                <div className="review-top">
                  <strong>{CHANGE_TITLES[change.kind]}</strong>
                  <span className="hint">{formatWhen(change.at)}</span>
                </div>
                {change.kind === "edited" && change.before && change.after ? (
                  <>
                    <div>{summary(change.before)}</div>
                    <ul className="change-details">
                      {describeEdit(change.before, change.after, caddieLabel).map((difference) => (
                        <li key={difference}>{difference}</li>
                      ))}
                    </ul>
                  </>
                ) : (
                  <div>{summary((change.after ?? change.before)!)}</div>
                )}
                <div className="hint">
                  By {change.byName} · Reason: {change.reason}
                </div>
              </li>
            ))}
        </ul>
      )}
    </section>
  );
}
