import type { Caddie } from "./roster";

interface FavoriteButtonProps {
  caddie: Caddie;
  isFavorite: boolean;
  onToggle: (caddieNumber: string) => void;
}

/** Stars or unstars a caddie. The label says what the button does now, so it reads clearly to screen readers. */
export function FavoriteButton({ caddie, isFavorite, onToggle }: FavoriteButtonProps) {
  return (
    <button
      type="button"
      className={`favorite-button ${isFavorite ? "on" : ""}`}
      aria-label={isFavorite ? `Remove ${caddie.name} from favorites` : `Add ${caddie.name} to favorites`}
      onClick={() => onToggle(caddie.number)}
    >
      {isFavorite ? "★ Favorite" : "☆ Add to favorites"}
    </button>
  );
}
