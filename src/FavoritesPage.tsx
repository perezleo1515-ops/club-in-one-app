import { CaddieAvatar } from "./CaddieAvatar";
import { FavoriteButton } from "./FavoriteButton";
import type { Caddie } from "./roster";
import { useRoster } from "./RosterContext";

interface FavoritesPageProps {
  favorites: string[]; // caddie numbers, in the order they were starred
  onToggleFavorite: (caddieNumber: string) => void;
}

export function FavoritesPage({ favorites, onToggleFavorite }: FavoritesPageProps) {
  const roster = useRoster();
  const caddies = favorites.map((number) => roster.find(number)).filter((caddie): caddie is Caddie => !!caddie);

  return (
    <section className="card">
      <h2>Your favorite caddies</h2>
      <p className="hint">Only you can see this list. It's saved on this phone.</p>
      {caddies.length === 0 ? (
        <p className="empty">No favorites yet. After you rate a caddie, tap ☆ Add to favorites.</p>
      ) : (
        <ul className="favorites-list">
          {caddies.map((caddie) => (
            <li key={caddie.number}>
              <CaddieAvatar caddie={caddie} />
              <span className="suggestion-name">
                {caddie.name} <span className="hint">{caddie.number}</span>
              </span>
              <FavoriteButton caddie={caddie} isFavorite onToggle={onToggleFavorite} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
