import { useState } from "react";
import type { ClubSettings } from "./club";

/** The club crest, or a simple monogram of the club's first letter until the crest image is added. */
export function ClubCrest({ club, className }: { club: ClubSettings; className?: string }) {
  const [imageMissing, setImageMissing] = useState(!club.crestImage);
  if (imageMissing) {
    return (
      <div className={`crest-monogram ${className ?? ""}`} role="img" aria-label={`${club.name} crest`}>
        {club.founded && <span className="crest-year">{club.founded}</span>}
        <span className="crest-letter">{club.name[0]}</span>
      </div>
    );
  }
  return (
    <img className={className} src={club.crestImage} alt={`${club.name} crest`} onError={() => setImageMissing(true)} />
  );
}
