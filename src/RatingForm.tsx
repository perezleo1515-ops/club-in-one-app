import { useState, type FormEvent } from "react";
import { IMPROVEMENT_AREAS, RATING_LEVELS, RATING_POINTS, type ImprovementArea, type RatingLevel } from "./ratings";
import { CaddieLookup } from "./CaddieLookup";
import { FavoriteButton } from "./FavoriteButton";
import type { NewRatingCard } from "./ratingStore";
import type { Caddie, Roster } from "./roster";
import { useRoster } from "./RosterContext";

interface RatingFormProps {
  /** Saves the card. Resolves to an error message for the golfer, or null if it was saved. */
  onSubmit: (card: NewRatingCard) => Promise<string | null>;
  favorites: string[]; // caddie numbers the member has starred
  onToggleFavorite: (caddieNumber: string) => void;
  /** The signed-in member's name. When set, the card is submitted under it and there's no name box to fill in. */
  golferName?: string;
}

/** Explains why the caddie field doesn't name one caddie yet, based on what was typed. */
function caddieProblem(typedText: string, roster: Roster): string {
  if (!typedText.trim()) {
    return "Enter your caddie's name or number, like Ella Hilton or B-38.";
  }
  if (roster.search(typedText).length > 0) {
    return "Tap your caddie in the list under the name box, so we know which one you mean.";
  }
  return `No caddie matches "${typedText.trim()}". Check the spelling, or use their number, like B-38.`;
}

function formatPoints(points: number): string {
  return points > 0 ? `+${points}` : String(points);
}

export function RatingForm({ onSubmit, favorites, onToggleFavorite, golferName: accountName }: RatingFormProps) {
  const roster = useRoster();
  const [caddieInput, setCaddieInput] = useState("");
  const [rating, setRating] = useState<RatingLevel | null>(null);
  const [improvements, setImprovements] = useState<ImprovementArea[]>([]);
  const [golferName, setGolferName] = useState("");
  const [errors, setErrors] = useState<string[]>([]);
  const [confirmation, setConfirmation] = useState("");
  const [ratedCaddie, setRatedCaddie] = useState<Caddie | null>(null);
  const [saving, setSaving] = useState(false);

  /** Once the golfer edits the card, old errors and the last thank-you no longer apply. */
  function edited<T>(setValue: (value: T) => void) {
    return (value: T) => {
      setErrors([]);
      setConfirmation("");
      setValue(value);
    };
  }
  const editCaddie = edited(setCaddieInput);
  const editRating = edited(setRating);
  const editGolferName = edited(setGolferName);

  function toggleImprovement(area: ImprovementArea) {
    setErrors([]);
    setConfirmation("");
    setImprovements((current) => (current.includes(area) ? current.filter((a) => a !== area) : [...current, area]));
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (saving) {
      return;
    }
    setConfirmation("");

    const caddie = roster.find(caddieInput);
    const trimmedName = (accountName ?? golferName).trim();
    const problems: string[] = [];
    if (!caddie) {
      problems.push(caddieProblem(caddieInput, roster));
    }
    if (!rating) {
      problems.push("Choose a rating.");
    }
    if (!trimmedName) {
      problems.push("Enter your name.");
    }
    setErrors(problems);
    if (!caddie || !rating || !trimmedName) {
      return;
    }

    setSaving(true);
    const saveError = await onSubmit({
      caddieNumber: caddie.number,
      rating,
      improvements,
      golferName: trimmedName,
    });
    setSaving(false);
    if (saveError) {
      setErrors([saveError]);
      return;
    }

    setRatedCaddie(caddie);
    setConfirmation(
      `Thanks! ${caddie.name} (${caddie.number}) was rated ${rating} (${formatPoints(RATING_POINTS[rating])}).`,
    );
    setCaddieInput("");
    setRating(null);
    setImprovements([]);
    setGolferName("");
  }

  const today = new Date();
  // Split the instruction boxes into the card's two columns.
  const halfway = Math.ceil(IMPROVEMENT_AREAS.length / 2);
  const improvementColumns = [IMPROVEMENT_AREAS.slice(0, halfway), IMPROVEMENT_AREAS.slice(halfway)];

  // Laid out like the club's paper rating card, so members who know the card know where everything is.
  return (
    <form className="paper-card" onSubmit={handleSubmit} noValidate>
      <h2 className="paper-title">Confidential Caddy Rating</h2>

      <div className="paper-boxes">
        <div className="paper-box paper-date">
          <span className="paper-box-label">Date</span>
          <span className="paper-box-value">
            {today.getMonth() + 1} / {today.getDate()}
          </span>
        </div>
        <div className="paper-box paper-number">
          <label htmlFor="caddie" className="paper-box-label">
            Caddy number
          </label>
          <input
            id="caddie"
            value={caddieInput}
            onChange={(e) => editCaddie(e.target.value)}
            placeholder="B-38 or name"
            autoCapitalize="words"
            autoComplete="off"
          />
        </div>
      </div>
      <CaddieLookup typedText={caddieInput} favorites={favorites} onPick={(caddie) => editCaddie(caddie.name)} />

      <fieldset className="paper-section">
        <legend className="paper-instructions">
          Important that members carefully grade this part of the card, in order that good caddies may be rewarded and
          poor ones given instruction or eliminated
        </legend>
        <div className="paper-ratings">
          {RATING_LEVELS.map((level) => (
            <label key={level} className="paper-check">
              <input
                type="radio"
                name="rating"
                value={level}
                checked={rating === level}
                onChange={() => editRating(level)}
              />
              <span className="paper-box-mark" aria-hidden="true" />
              {level}
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="paper-section">
        <legend className="paper-heading">Caddy needs instruction in:</legend>
        <div className="paper-columns">
          {improvementColumns.map((column) => (
            <div key={column[0]} className="paper-column">
              {column.map((area) => (
                <label key={area} className="paper-check">
                  <input
                    type="checkbox"
                    checked={improvements.includes(area)}
                    onChange={() => toggleImprovement(area)}
                  />
                  <span className="paper-box-mark" aria-hidden="true" />
                  {area}
                </label>
              ))}
            </div>
          ))}
        </div>
      </fieldset>

      <hr className="paper-fold" />

      <div className="paper-member">
        <span className="paper-box-label">Caddie assigned to:</span>
        {accountName ? (
          <>
            <span className="paper-signature">{accountName}</span>
            <span className="paper-caption">Member's name</span>
          </>
        ) : (
          <>
            <input
              id="member-name"
              className="paper-line-input"
              value={golferName}
              onChange={(e) => editGolferName(e.target.value)}
              placeholder="First and last name"
              autoComplete="name"
            />
            <label htmlFor="member-name" className="paper-caption">
              Member's name
            </label>
          </>
        )}
      </div>

      {errors.length > 0 && (
        <ul className="errors" role="alert">
          {errors.map((error) => (
            <li key={error}>{error}</li>
          ))}
        </ul>
      )}
      {confirmation && (
        <div className="confirmation">
          <p role="status">{confirmation}</p>
          {ratedCaddie && (
            <FavoriteButton
              caddie={ratedCaddie}
              isFavorite={favorites.includes(ratedCaddie.number)}
              onToggle={onToggleFavorite}
            />
          )}
        </div>
      )}

      <button type="submit" className="paper-deposit" disabled={saving}>
        {saving ? "Saving…" : "Deposit card"}
      </button>
    </form>
  );
}
