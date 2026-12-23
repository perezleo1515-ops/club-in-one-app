import { useState } from "react";
import { photoPathFor, type Caddie } from "./roster";

function initialsOf(name: string): string {
  const parts = name.split(" ").filter(Boolean);
  const first = parts[0]?.[0] ?? "";
  const last = parts.length > 1 ? parts[parts.length - 1][0] : "";
  return (first + last).toUpperCase();
}

/**
 * The caddie's photo, or their initials if no photo has been added.
 * It's decorative: the caddie's name is always shown right next to it.
 */
export function CaddieAvatar({ caddie }: { caddie: Caddie }) {
  const [photoMissing, setPhotoMissing] = useState(false);

  if (photoMissing) {
    return (
      <span className="caddie-avatar initials" aria-hidden="true">
        {initialsOf(caddie.name)}
      </span>
    );
  }
  return (
    <img
      className="caddie-avatar"
      src={photoPathFor(caddie)}
      alt=""
      onError={() => setPhotoMissing(true)}
    />
  );
}
