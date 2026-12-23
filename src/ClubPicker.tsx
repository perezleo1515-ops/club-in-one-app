import { useEffect, useState } from "react";
import { APP_NAME, switchLink, type ClubListing } from "./club";
import { ClubCrest } from "./ClubCrest";

interface ClubPickerProps {
  directory: ClubListing[];
  /** Clubs this person uses, listed first. */
  yourClubs: string[];
  /** This copy's club was picked: show its sign-in, or go back in. (Another club's pick goes to its own link.) */
  onPick: (listing: ClubListing) => void;
}

/** A flagstick in the cup: the "hole-in-one" in Club in One. */
function HoleInOneMark() {
  return (
    <svg className="club-in-one-mark" viewBox="0 0 64 64" aria-hidden="true">
      <ellipse cx="32" cy="54" rx="20" ry="5" fill="currentColor" opacity="0.35" />
      <line x1="30" y1="54" x2="30" y2="10" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
      <path d="M31 10 L52 17 L31 24 Z" fill="#e2c995" />
      <circle cx="38" cy="52" r="4" fill="#fff" />
    </svg>
  );
}

/**
 * The first page, and where Switch club leads: Club in One itself, then the person's own clubs and the rest. Picking
 * this copy's club goes to its sign-in (or back in); another club goes to its own copy of the app.
 */
export function ClubPicker({ directory, yourClubs, onPick }: ClubPickerProps) {
  const [notYet, setNotYet] = useState<ClubListing | null>(null);
  // The browser tab names the app alone until a club is picked, then the club's page names its club again.
  useEffect(() => {
    const clubTitle = document.title;
    document.title = APP_NAME;
    return () => {
      document.title = clubTitle;
    };
  }, []);
  return (
    <div className="club-picker">
      <main className="club-picker-panel">
        <HoleInOneMark />
        <h1 className="club-in-one-name">{APP_NAME}</h1>
        <p className="club-in-one-tagline">Everything at your club, in one place.</p>
        {notYet ? (
          <div className="club-not-yet" role="status">
            <ClubCrest club={notYet.club} className="club-choice-crest" />
            <h2 className="club-picker-heading">{notYet.club.name}</h2>
            <p className="club-picker-note">
              {notYet.club.name} isn't on {APP_NAME} yet. Ask the club's staff about it.
            </p>
            <button type="button" className="club-back" onClick={() => setNotYet(null)}>
              ‹ Back to the clubs
            </button>
          </div>
        ) : (
          <>
            {[
              { heading: "Your clubs", listings: directory.filter((listing) => yourClubs.includes(listing.club.name)) },
              {
                heading: yourClubs.length > 0 ? "Other clubs" : "Pick your club",
                listings: directory.filter((listing) => !yourClubs.includes(listing.club.name)),
              },
            ]
              .filter(({ listings }) => listings.length > 0)
              .map(({ heading, listings }) => (
                <section key={heading} aria-labelledby={`clubs-${heading.replace(/ /g, "-")}`}>
                  <h2 className="club-picker-heading" id={`clubs-${heading.replace(/ /g, "-")}`}>
                    {heading}
                  </h2>
                  <ul className="club-list">
                    {listings.map((listing) => (
                      <li key={listing.club.name}>
                        <button
                          type="button"
                          className="club-choice"
                          onClick={() =>
                            listing.here
                              ? onPick(listing)
                              : listing.url
                                ? window.location.assign(switchLink(listing.url))
                                : setNotYet(listing)
                          }
                        >
                          <ClubCrest club={listing.club} className="club-choice-crest" />
                          <span>
                            <strong>{listing.club.name}</strong>
                            <span className="club-choice-place">{listing.club.location}</span>
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            <p className="club-picker-note">Don't see your club? Ask your club's staff about {APP_NAME}.</p>
          </>
        )}
      </main>
    </div>
  );
}
