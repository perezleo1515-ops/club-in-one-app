import { APP_NAME, type ClubSettings } from "./club";
import { ClubCrest } from "./ClubCrest";

interface SignInScreenProps {
  club: ClubSettings;
  onSignIn: () => void;
  error: string | null;
  /** Back to the Club in One first page, to pick a different club. */
  onChangeClub?: () => void;
}

/** The first thing anyone sees: a photo of the course, the club's crest and name, and one button. */
export function SignInScreen({ club, onSignIn, error, onChangeClub }: SignInScreenProps) {
  return (
    <div className="sign-in-screen">
      <div className="sign-in-photo" style={{ backgroundImage: `url("${club.signInPhoto}")` }} />
      <main className="sign-in-panel">
        <ClubCrest club={club} className="sign-in-crest" />
        <h1 className="sign-in-club">{club.name}</h1>
        <p className="sign-in-place">
          {club.location}
          {club.founded && ` · Est. ${club.founded}`}
        </p>
        <hr className="sign-in-rule" />
        <h2 className="sign-in-title">{APP_NAME}</h2>
        <p className="sign-in-welcome">
          Everything at the club in one place: the course, your scorecard, caddies, dining, and more. New accounts are
          approved by the club.
        </p>
        {error && (
          <p className="sign-in-error" role="alert">
            {error}
          </p>
        )}
        <button type="button" className="sign-in-button" onClick={onSignIn}>
          Sign in with Google
        </button>
        {onChangeClub && (
          <button type="button" className="sign-in-change-club" onClick={onChangeClub}>
            ‹ Pick a different club
          </button>
        )}
      </main>
    </div>
  );
}
