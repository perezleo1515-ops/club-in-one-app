import { useState } from "react";
import { CaddieAvatar } from "./CaddieAvatar";
import { CaddieLookup } from "./CaddieLookup";
import { projectedNumbers } from "./promotions";
import { ChangeHistory, DeleteRatingForm, EditRatingForm, type RatingEditActions } from "./RatingEditor";
import {
  IMPROVEMENT_AREAS,
  RATING_LEVELS,
  RATING_POINTS,
  type LeaderboardRow,
  type RatingCard,
  type RatingChange,
} from "./ratings";
import { useRoster } from "./RosterContext";

interface ReviewsPageProps {
  cards: RatingCard[];
  leaderboard: LeaderboardRow[];
  /** A caddie's own number: they see only their reviews. Leave it out for the caddie master, who picks a caddie. */
  ownCaddieNumber?: string;
  /** The caddie master's tools: edit and delete reviews, and the change history. Left out for caddies. */
  editing?: RatingEditActions & { changes: RatingChange[] | null; changesError: string | null };
}

function formatPoints(points: number): string {
  return points > 0 ? `+${points}` : String(points);
}

function formatDate(isoDate: string): string {
  return new Date(isoDate).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
}

/** A caddie's reviews, newest first, with the patterns in them and where they're headed next year. */
export function ReviewsPage({ cards, leaderboard, ownCaddieNumber, editing }: ReviewsPageProps) {
  const [typedCaddie, setTypedCaddie] = useState("");
  const roster = useRoster();
  const caddieNumber = ownCaddieNumber ?? roster.find(typedCaddie)?.number;
  const caddie = caddieNumber ? roster.find(caddieNumber) : undefined;

  return (
    <section className="card">
      <h2>{ownCaddieNumber ? "My reviews" : "Caddie reviews"}</h2>
      {!ownCaddieNumber && (
        <div className="field">
          <label htmlFor="review-caddie">Caddie name or number</label>
          <input
            id="review-caddie"
            value={typedCaddie}
            onChange={(event) => setTypedCaddie(event.target.value)}
            placeholder="e.g. Ella Hilton or B-38"
            autoCapitalize="words"
            autoComplete="off"
          />
          <CaddieLookup typedText={typedCaddie} favorites={[]} onPick={(picked) => setTypedCaddie(picked.name)} />
        </div>
      )}
      {caddie ? (
        <CaddieReviews caddieNumber={caddie.number} cards={cards} leaderboard={leaderboard} editing={editing} />
      ) : ownCaddieNumber ? (
        <p className="empty">Your account isn't linked to a caddie number yet. Ask the caddie master.</p>
      ) : (
        <p className="empty">Type a caddie's name or number to see their reviews. Each review has Edit and Delete.</p>
      )}
      {editing && <ChangeHistory changes={editing.changes} error={editing.changesError} />}
    </section>
  );
}

function CaddieReviews({
  caddieNumber,
  cards,
  leaderboard,
  editing,
}: {
  caddieNumber: string;
  cards: RatingCard[];
  leaderboard: LeaderboardRow[];
  editing?: RatingEditActions;
}) {
  const roster = useRoster();
  const caddie = roster.find(caddieNumber)!;
  const reviews = cards
    .filter((card) => card.caddieNumber === caddieNumber)
    .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
  const row = leaderboard.find((entry) => entry.caddieNumber === caddieNumber);
  const nextYearNumber = projectedNumbers(leaderboard, roster.caddies).get(caddieNumber);
  const improvementCounts = IMPROVEMENT_AREAS.map((area) => ({
    area,
    count: reviews.filter((review) => review.improvements.includes(area)).length,
  }))
    .filter(({ count }) => count > 0)
    .sort((a, b) => b.count - a.count);

  return (
    <>
      <div className="reviews-caddie">
        <CaddieAvatar caddie={caddie} />
        <div>
          <strong>{caddie.name}</strong> <span className="hint">{caddie.number}</span>
          <div className="hint">
            {formatPoints(row?.yearToDatePoints ?? 0)} points this season · Next year:{" "}
            <strong>{nextYearNumber ?? "Not returning"}</strong>
          </div>
        </div>
      </div>

      <section className="reviews-summary" aria-labelledby="ratings-summary">
        <h3 id="ratings-summary">Ratings</h3>
        <ul className="rating-counts">
          {RATING_LEVELS.map((level) => (
            <li key={level}>
              <span className="rating-count">{reviews.filter((review) => review.rating === level).length}</span>
              {level}
            </li>
          ))}
        </ul>
      </section>

      <section className="reviews-summary" aria-labelledby="needs-summary">
        <h3 id="needs-summary">Needs instruction in</h3>
        {improvementCounts.length === 0 ? (
          <p className="empty">No boxes checked yet.</p>
        ) : (
          <ul className="improvement-counts">
            {improvementCounts.map(({ area, count }) => (
              <li key={area}>
                {area}: {count} {count === 1 ? "time" : "times"}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="all-reviews">
        <h3 id="all-reviews">
          All reviews <span className="hint">({reviews.length})</span>
        </h3>
        {reviews.length === 0 ? (
          <p className="empty">No reviews yet this season.</p>
        ) : (
          <ul className="review-list">
            {reviews.map((review) => (
              <Review key={review.id} review={review} editing={editing} />
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

/** One review. The caddie master can edit or delete it; caddies only ever see the current version. */
function Review({ review, editing }: { review: RatingCard; editing?: RatingEditActions }) {
  const [mode, setMode] = useState<"view" | "edit" | "delete">("view");

  if (editing && mode === "edit") {
    return (
      <li>
        <EditRatingForm
          card={review}
          onSave={async (after, reason) => {
            const error = await editing.onEdit(review, after, reason);
            if (!error) {
              setMode("view");
            }
            return error;
          }}
          onCancel={() => setMode("view")}
        />
      </li>
    );
  }
  return (
    <li>
      <div className="review-top">
        <strong>
          {review.rating} ({formatPoints(RATING_POINTS[review.rating])})
          {editing && review.edited && <span className="edited-badge">Edited</span>}
        </strong>
        <span className="hint">{formatDate(review.submittedAt)}</span>
      </div>
      <div>From {review.golferName}</div>
      {review.improvements.length > 0 && (
        <div className="hint">Needs instruction in: {review.improvements.join(", ")}</div>
      )}
      {editing && mode === "view" && (
        <div className="editor-buttons">
          <button type="button" className="link-button" onClick={() => setMode("edit")}>
            Edit
          </button>
          <button type="button" className="link-button danger" onClick={() => setMode("delete")}>
            Delete
          </button>
        </div>
      )}
      {editing && mode === "delete" && (
        <DeleteRatingForm
          card={review}
          onDelete={(reason) => editing.onDelete(review, reason)}
          onCancel={() => setMode("view")}
        />
      )}
    </li>
  );
}
