import { CaddieAvatar } from "./CaddieAvatar";
import { caddieLabel, type Caddie } from "./roster";
import { useRoster } from "./RosterContext";

const MAX_SUGGESTIONS = 5;

interface CaddieLookupProps {
  typedText: string;
  favorites: string[]; // starred caddie numbers, suggested first (empty where favorites don't apply)
  onPick: (caddie: Caddie) => void;
}

function SuggestionList({
  label,
  caddies,
  favorites,
  onPick,
}: { label: string } & Omit<CaddieLookupProps, "typedText"> & { caddies: Caddie[] }) {
  return (
    <div className="caddie-suggestions">
      <span className="hint">{label}</span>
      {caddies.map((caddie) => (
        <button key={caddie.number} type="button" onClick={() => onPick(caddie)}>
          <CaddieAvatar caddie={caddie} />
          <span className="suggestion-name">{caddie.name}</span>
          <span className="hint">{caddieLabel(caddie.number)}</span>
          {favorites.includes(caddie.number) && (
            <span className="favorite-star" aria-label="favorite">
              ★
            </span>
          )}
        </button>
      ))}
    </div>
  );
}

/**
 * Confirms who the typed name or number belongs to, or suggests caddies for a partial name.
 * Before anything is typed, it offers the member's favorites so a regular caddie is one tap away.
 */
export function CaddieLookup({ typedText, favorites, onPick }: CaddieLookupProps) {
  const roster = useRoster();
  if (!typedText.trim()) {
    const favoriteCaddies = favorites
      .map((number) => roster.find(number))
      .filter((caddie): caddie is Caddie => !!caddie);
    if (favoriteCaddies.length === 0) {
      return null;
    }
    return <SuggestionList label="Your favorites:" caddies={favoriteCaddies} favorites={favorites} onPick={onPick} />;
  }
  const caddie = roster.find(typedText);
  if (caddie) {
    return (
      <div className="caddie-match">
        <CaddieAvatar key={caddie.number} caddie={caddie} />
        <span>
          ✓ {caddie.name} ({caddieLabel(caddie.number)})
        </span>
      </div>
    );
  }
  // Favorites go first; otherwise keep roster order. (sort is stable, so ties keep their order.)
  const suggestions = roster
    .search(typedText, roster.caddies.length)
    .sort((a, b) => Number(favorites.includes(b.number)) - Number(favorites.includes(a.number)))
    .slice(0, MAX_SUGGESTIONS);
  if (suggestions.length === 0) {
    return <span className="caddie-no-match">No caddie matches that name or number</span>;
  }
  return <SuggestionList label="Tap your caddie:" caddies={suggestions} favorites={favorites} onPick={onPick} />;
}
