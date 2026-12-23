import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { ALL_TEES, type Nine, type ScorecardKind, type Tee } from "./course";
import { formatHandicap, handicapOf, MAX_HANDICAP, parseHandicap, type Match } from "./matchPlay";
import { describePace, formatDuration, paceOf } from "./pace";
import type { HolePoints, Team } from "./scotch";
import { PaperScorecard } from "./PaperScorecard";
import { formatRequestDate } from "./requests";
import type { RoundStore } from "./roundStore";
import {
  forUpload,
  holeFactsFor,
  holeIsDone,
  holesFor,
  holesMissingScores,
  loadLastHandicap,
  loadLastSetup,
  matchView,
  scotchView,
  skinsView,
  stablefordView,
  setClosest,
  setPress,
  loadRoundInProgress,
  loadRoundsWaiting,
  MAX_NAME_LENGTH,
  MAX_PLAYERS,
  noteHoleFinished,
  saveRoundInProgress,
  saveLastHandicap,
  saveLastSetup,
  saveRoundsWaiting,
  SCORE_CHOICES,
  setScore,
  startRound,
  totalOf,
  type MatchView,
  type ScotchView,
  type Player,
  type PlayerSetup,
  type Round,
} from "./scorecard";

interface ScorecardPageProps {
  member: { uid: string; name: string };
  course: Nine[];
  store: RoundStore;
  today: string; // "YYYY-MM-DD"
  /** Opens the rating card, after the round. */
  onRateCaddie: () => void;
}

const UPLOAD_RETRY_MS = 30_000;

/** The scorecard: start a round, tap each player's score on each hole, finish, and see past rounds. */
export function ScorecardPage({ member, course, store, today, onRateCaddie }: ScorecardPageProps) {
  const [round, setRound] = useState<Round | null>(() => loadRoundInProgress(member.uid));
  const [finished, setFinished] = useState<Round | null>(null); // the round just finished, for its summary
  const [waiting, setWaiting] = useState<Round[]>(() => loadRoundsWaiting(member.uid));
  const [pastRounds, setPastRounds] = useState<Round[] | null>(null);
  const [pastError, setPastError] = useState<string | null>(null);
  const [phoneSaveFailed, setPhoneSaveFailed] = useState(false);
  // Finished rounds the phone refused to save: kept here so they still upload while the app is open.
  const unsaved = useRef<Round[]>([]);

  useEffect(
    () =>
      store.subscribe(
        member.uid,
        (rounds) => {
          setPastRounds(rounds);
          setPastError(null);
        },
        setPastError,
      ),
    [store, member.uid],
  );

  /** Sends finished rounds that are still only on the phone. Each one leaves the phone once the database has it. */
  const uploadWaiting = useCallback(async () => {
    const uploaded = new Set<string>();
    const onPhone = loadRoundsWaiting(member.uid);
    const toUpload = [
      ...onPhone,
      ...unsaved.current.filter((round) => !onPhone.some((other) => other.id === round.id)),
    ];
    for (const waitingRound of toUpload) {
      try {
        await store.save(waitingRound);
        uploaded.add(waitingRound.id);
      } catch {
        // Still no signal; it stays on the phone and is tried again later.
      }
    }
    // Read the list again: a round finished while this was uploading must stay until it's uploaded too.
    const next = loadRoundsWaiting(member.uid).filter((waitingRound) => !uploaded.has(waitingRound.id));
    saveRoundsWaiting(member.uid, next);
    unsaved.current = unsaved.current.filter((round) => !uploaded.has(round.id));
    setWaiting([...next, ...unsaved.current.filter((round) => !next.some((other) => other.id === round.id))]);
  }, [store, member.uid]);

  useEffect(() => {
    void uploadWaiting();
    const retry = () => void uploadWaiting();
    window.addEventListener("online", retry);
    const timer = setInterval(retry, UPLOAD_RETRY_MS);
    return () => {
      window.removeEventListener("online", retry);
      clearInterval(timer);
    };
  }, [uploadWaiting]);

  /** Every change to the round is saved on the phone right away, so nothing is lost if the app closes. */
  function update(next: Round | null) {
    setRound(next);
    setPhoneSaveFailed(!saveRoundInProgress(member.uid, next));
  }

  function finish(done: Round) {
    const finishedRound = { ...forUpload(done), finishedAt: new Date().toISOString() };
    // It waits on the phone until the database confirms it, so a dead zone can't lose it.
    const next = [...loadRoundsWaiting(member.uid), finishedRound];
    if (!saveRoundsWaiting(member.uid, next)) {
      unsaved.current = [...unsaved.current, finishedRound];
      setPhoneSaveFailed(true);
    }
    setWaiting(next);
    update(null);
    setFinished(finishedRound);
    void uploadWaiting();
  }

  const phoneWarning = phoneSaveFailed && (
    <p className="card load-error" role="alert">
      This phone couldn't save your scores, so they'd be lost if the app closes. Try a regular (not private) browser
      window.
    </p>
  );

  if (round) {
    return (
      <>
        {phoneWarning}
        <RoundInProgress round={round} course={course} onChange={update} onFinish={finish} />
      </>
    );
  }
  return (
    <>
      {phoneWarning}
      {finished ? (
        <FinishedRound
          round={finished}
          course={course}
          uploaded={!waiting.some((other) => other.id === finished.id)}
          onRateCaddie={onRateCaddie}
          onNewRound={() => setFinished(null)}
        />
      ) : (
        <StartRound
          course={course}
          memberName={member.name}
          initialSetup={loadLastSetup(member.uid)}
          initialHandicap={loadLastHandicap(member.uid)}
          onStart={(nines, partners, setups, match, scotchPartner, skins, stablefordHandicaps) => {
            saveLastSetup(member.uid, setups[0]);
            const myHandicap = match?.handicaps[0] ?? stablefordHandicaps?.[0];
            if (myHandicap !== undefined) {
              saveLastHandicap(member.uid, formatHandicap(myHandicap));
            }
            update(
              startRound({
                id: crypto.randomUUID(),
                memberUid: member.uid,
                memberName: member.name,
                partners,
                setups,
                match,
                scotchPartner,
                skins,
                stablefordHandicaps,
                nines,
                course,
                now: new Date(),
                date: today,
              }),
            );
          }}
        />
      )}
      <PastRounds rounds={pastRounds} waiting={waiting} error={pastError} course={course} />
    </>
  );
}

interface StartRoundProps {
  course: Nine[];
  memberName: string;
  /** The member's tees and card from last time. */
  initialSetup: PlayerSetup;
  /** The member's handicap from their last match, as they typed it ("" if none). */
  initialHandicap: string;
  onStart: (
    nines: string[],
    partners: string[],
    setups: PlayerSetup[],
    match?: Match,
    scotchPartner?: number,
    skins?: boolean,
    stablefordHandicaps?: number[],
  ) => void;
}

/** Each player's tees and men's or ladies' card, labeled above so the choices fit on a phone. */
function PlayerSetupFields({
  who,
  setup,
  onChange,
}: {
  who: string;
  setup: PlayerSetup;
  onChange: (setup: PlayerSetup) => void;
}) {
  return (
    <div className="player-setup">
      <label>
        <span className="hint">Tees</span>
        <select
          aria-label={`Tees for ${who}`}
          value={setup.tee}
          onChange={(event) => onChange({ ...setup, tee: event.target.value as Tee })}
        >
          {ALL_TEES.map((tee) => (
            <option key={tee} value={tee}>
              {tee}
            </option>
          ))}
        </select>
      </label>
      <label>
        <span className="hint">Card</span>
        <select
          aria-label={`Card for ${who}`}
          value={setup.card}
          onChange={(event) => onChange({ ...setup, card: event.target.value as ScorecardKind })}
        >
          <option value="men">Men's</option>
          <option value="ladies">Ladies'</option>
        </select>
      </label>
    </div>
  );
}

/** Pick the nines, who's playing, and each player's tees. */
function StartRound({ course, memberName, initialSetup, initialHandicap, onStart }: StartRoundProps) {
  const [first, setFirst] = useState("");
  const [second, setSecond] = useState("");
  const [partners, setPartners] = useState<string[]>(Array(MAX_PLAYERS - 1).fill(""));
  // The member's setup, then each partner's; a partner plays the member's tees unless changed.
  const [setups, setSetups] = useState<(PlayerSetup | null)[]>([initialSetup, null, null, null]);
  const [error, setError] = useState<string | null>(null);
  // The game: "vs:2" is one-on-one against the second named partner; "with:1" is best ball partnered with the first;
  // "scotch:1" is 5-point Scotch partnered with the first; "skins:all" is skins for everyone; "stableford:all" is
  // Stableford for everyone (even playing alone).
  // Handicaps as typed, by player position (0 is the member, whose last handicap is remembered).
  const [matchChoice, setMatchChoice] = useState("");
  const [asNassau, setAsNassau] = useState(false);
  const [handicaps, setHandicaps] = useState<string[]>([initialHandicap, "", "", ""]);
  const namedPartners = partners.map((name) => name.trim()).filter(Boolean);
  const players = [`${memberName} (you)`, ...namedPartners];
  const [matchKind, matchPlayerText] = matchChoice.split(":");
  const matchPlayer = Number(matchPlayerText);
  // A choice that no longer fits (a partner's name was cleared) counts as no match.
  const matchFits =
    (matchKind === "vs" && matchPlayer >= 1 && matchPlayer < players.length) ||
    ((matchKind === "with" || matchKind === "scotch") && players.length === 4 && matchPlayer >= 1 && matchPlayer <= 3);
  const scotchPartner = matchFits && matchKind === "scotch" ? matchPlayer : undefined;
  const skins = matchChoice === "skins:all" && players.length >= 2;
  const stableford = matchChoice === "stableford:all";
  // Scotch is played on gross scores, so it needs no handicaps.
  const inMatch = stableford
    ? players.map((_, index) => index)
    : !matchFits || scotchPartner
      ? []
      : matchKind === "vs"
        ? [0, matchPlayer]
        : [0, 1, 2, 3];
  // Matches only: Stableford asks for everyone's handicap but isn't a match.
  const isMatch = inMatch.length > 0 && !stableford;
  const setupOf = (index: number) => setups[index] ?? setups[0]!;
  const changeSetup = (index: number, setup: PlayerSetup) =>
    setSetups(setups.map((old, i) => (i === index ? setup : old)));

  function start(event: FormEvent) {
    event.preventDefault();
    if (!first) {
      setError("Pick the nine you're starting on.");
      return;
    }
    if (second === first) {
      setError("Pick a different second nine, or None for 9 holes.");
      return;
    }
    let match: Match | undefined;
    let stablefordHandicaps: number[] | undefined;
    if (inMatch.length > 0) {
      const parsed = handicaps.map(parseHandicap);
      if (inMatch.some((index) => parsed[index] === null)) {
        setError(
          `Enter every handicap for the match: a whole number up to ${MAX_HANDICAP}, or a plus handicap like +2.`,
        );
        return;
      }
      if (stableford) {
        stablefordHandicaps = inMatch.map((index) => parsed[index]!);
      } else {
        match =
          matchKind === "vs"
            ? { opponent: matchPlayer, handicaps: [parsed[0]!, parsed[matchPlayer]!] }
            : { partner: matchPlayer, handicaps: parsed.map((handicap) => handicap!) };
        // A Nassau is three matches over 18 holes: front, back, and overall.
        if (asNassau && second) {
          match = { ...match, nassau: true };
        }
      }
    }
    onStart(
      second ? [first, second] : [first],
      partners,
      setups.map((_, index) => setupOf(index)),
      match,
      scotchPartner,
      skins,
      stablefordHandicaps,
    );
  }

  return (
    <form className="card scorecard-start" onSubmit={start} noValidate>
      <h2>Start a round</h2>
      <div className="scorecard-nines">
        <div>
          <label htmlFor="first-nine">First nine</label>
          <select
            id="first-nine"
            value={first}
            onChange={(event) => {
              setFirst(event.target.value);
              setError(null);
            }}
          >
            <option value="">Pick a nine…</option>
            {course.map((nine) => (
              <option key={nine.name}>{nine.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="second-nine">Second nine</label>
          <select
            id="second-nine"
            value={second}
            onChange={(event) => {
              setSecond(event.target.value);
              setError(null);
            }}
          >
            <option value="">None (9 holes)</option>
            {course.map((nine) => (
              <option key={nine.name}>{nine.name}</option>
            ))}
          </select>
        </div>
      </div>

      <fieldset className="scorecard-players">
        <legend>Who's playing?</legend>
        <p className="player-you">{memberName} (you)</p>
        <PlayerSetupFields who={`${memberName} (you)`} setup={setupOf(0)} onChange={(setup) => changeSetup(0, setup)} />
        {partners.map((partner, index) => (
          <div key={index}>
            <input
              aria-label={`Playing partner ${index + 1} (optional)`}
              value={partner}
              maxLength={MAX_NAME_LENGTH}
              placeholder={`Playing partner ${index + 1} (optional)`}
              autoCapitalize="words"
              autoComplete="off"
              onChange={(event) => setPartners(partners.map((old, i) => (i === index ? event.target.value : old)))}
            />
            {/* Tees appear once there's a name, so an empty form stays short. */}
            {partner.trim() && (
              <PlayerSetupFields
                who={partner.trim()}
                setup={setupOf(index + 1)}
                onChange={(setup) => changeSetup(index + 1, setup)}
              />
            )}
          </div>
        ))}
      </fieldset>

      <fieldset className="scorecard-match">
        <legend>Game (optional)</legend>
        <select
          aria-label="Game"
          value={matchFits || skins || stableford ? matchChoice : ""}
          onChange={(event) => {
            setMatchChoice(event.target.value);
            setError(null);
          }}
        >
          <option value="">No game</option>
          <option value="stableford:all">Stableford: {namedPartners.length > 0 ? "everyone" : "just me"}</option>
          {namedPartners.length > 0 && <option value="skins:all">Skins: everyone</option>}
          {namedPartners.map((name, index) => (
            <option key={`vs-${index}`} value={`vs:${index + 1}`}>
              Me vs. {name}
            </option>
          ))}
          {/* Best ball needs a foursome: the member picks a partner, and the other two are the other team. */}
          {namedPartners.length === 3 &&
            namedPartners.map((name, index) => {
              // First names, so the choice fits on a phone once picked.
              const first = (fullName: string) => fullName.split(" ")[0];
              const others = namedPartners.filter((_, other) => other !== index).map(first);
              return (
                <option key={`with-${index}`} value={`with:${index + 1}`}>
                  Best ball: me & {first(name)} vs. {others.join(" & ")}
                </option>
              );
            })}
          {namedPartners.length === 3 &&
            namedPartners.map((name, index) => {
              const first = (fullName: string) => fullName.split(" ")[0];
              const others = namedPartners.filter((_, other) => other !== index).map(first);
              return (
                <option key={`scotch-${index}`} value={`scotch:${index + 1}`}>
                  5-point Scotch: me & {first(name)} vs. {others.join(" & ")}
                </option>
              );
            })}
        </select>
        {isMatch && second && (
          <label className="nassau-choice">
            <input type="checkbox" checked={asNassau} onChange={(event) => setAsNassau(event.target.checked)} /> Play it
            as a Nassau: front 9, back 9, and overall, three matches in one
          </label>
        )}
        {inMatch.length > 0 && (
          <div className="match-handicaps">
            {inMatch.map((playerIndex) => (
              <label key={playerIndex}>
                <span className="hint">
                  {playerIndex === 0 ? "Your handicap" : `${namedPartners[playerIndex - 1]}'s handicap`}
                </span>
                <input
                  aria-label={`Handicap for ${players[playerIndex]}`}
                  autoComplete="off"
                  value={handicaps[playerIndex]}
                  placeholder="e.g. 12 or +2"
                  onChange={(event) => {
                    setHandicaps(handicaps.map((old, i) => (i === playerIndex ? event.target.value : old)));
                    setError(null);
                  }}
                />
              </label>
            ))}
          </div>
        )}
        <p className="hint">
          {stableford
            ? "Points each hole for your net score against par: 0 for double bogey or worse, 1 bogey, 2 par, 3 birdie, 4 eagle, 5 albatross. Full handicap strokes on the hardest holes. Most points wins."
            : skins
              ? "Each hole is worth a skin: the lowest score wins it, unless it's tied, and then it carries to the next hole. Gross scores."
              : scotchPartner
                ? "5 points a hole: 2 for low ball, 2 for low team total, 1 for closest to the pin. A birdie doubles the hole, and the team behind can press to double it again. Gross scores."
                : "Matches use net scores: everyone gets strokes off the lowest handicap, on the hardest holes. Best ball counts each team's better score."}
        </p>
      </fieldset>

      {error && (
        <p className="errors" role="alert">
          {error}
        </p>
      )}
      <button type="submit" className="primary">
        Start round
      </button>
    </form>
  );
}

interface RoundInProgressProps {
  round: Round;
  course: Nine[];
  onChange: (round: Round | null) => void;
  onFinish: (round: Round) => void;
}

/** One hole at a time: tap each player's score; the card moves on once everyone has one. */
function RoundInProgress({ round, course, onChange, onFinish }: RoundInProgressProps) {
  const holes = holesFor(round.nines, course);
  // Opens on the first hole someone still needs a score for, so a reopened app picks up where it left off.
  const [holeIndex, setHoleIndex] = useState(() => {
    const next = holes.findIndex((_, index) => !holeIsDone(round, index));
    return next === -1 ? holes.length - 1 : next;
  });
  const [confirmingFinish, setConfirmingFinish] = useState(false);
  const [confirmingStartOver, setConfirmingStartOver] = useState(false);
  const [showingCard, setShowingCard] = useState(false);
  const hole = holes[holeIndex];
  const missing = holesMissingScores(round);
  const facts = (player: Player) => holeFactsFor(hole, player, course);
  const memberFacts = facts(round.players[0]);
  const nineLength = holes.length / round.nines.length;
  const nineStart = holeIndex - hole.indexOnNine;
  const nine = course.find((other) => other.name === hole.nine);
  const match = matchView(round, course);
  const scotch = scotchView(round, course);
  const skins = skinsView(round);
  const stableford = stablefordView(round, course);
  const pace = describePace(
    paceOf({
      startedAt: round.startedAt,
      holeFinishedAt: round.holeFinishedAt ?? [],
      pars: holes.map((other) => holeFactsFor(other, round.players[0], course).par),
    }),
  );

  function tap(playerIndex: number, score: number) {
    const current = round.players[playerIndex].scores[holeIndex];
    const next = noteHoleFinished(
      setScore(round, playerIndex, holeIndex, current === score ? null : score),
      holeIndex,
      new Date(),
    );
    onChange(next);
    setConfirmingFinish(false);
    // Once everyone has a score here, move on to the next hole, so it's one tap per player per hole.
    if (holeIsDone(next, holeIndex) && !holeIsDone(round, holeIndex) && holeIndex < holes.length - 1) {
      setHoleIndex(holeIndex + 1);
    }
  }

  function finish() {
    if (missing > 0 && !confirmingFinish) {
      setConfirmingFinish(true);
      return;
    }
    onFinish(round);
  }

  return (
    <section className="card scorecard" aria-labelledby="scorecard-hole">
      <h2 id="scorecard-hole">
        Hole {holeIndex + 1} of {holes.length}
      </h2>
      <div className="hole-strip" role="group" aria-label="This hole">
        <div>
          <small>{hole.nine}</small>
          <strong>{hole.number}</strong>
        </div>
        <div>
          <small>Par</small>
          <strong>{memberFacts.par ?? "–"}</strong>
        </div>
        <div>
          <small>Yards</small>
          <strong>{memberFacts.yards ?? "–"}</strong>
        </div>
        <div>
          <small>Hcp</small>
          <strong>{memberFacts.handicap ?? "–"}</strong>
        </div>
      </div>

      {/* One quiet line, no sounds or pop-ups: on a phone while golfing, less is more (Leo). */}
      {pace && (
        <p className="pace-line">
          <span>Pace</span> {pace} <span className="hint">· 4-hour round</span>
        </p>
      )}

      {match && (
        <p className="pace-line match-line">
          <span>{match.nassau ? "Nassau" : "Match"}</span> {match.summary}
          {[...match.sides[0], ...match.sides[1]].map((playerIndex) => {
            const strokesHere = match.strokes[playerIndex]?.[holeIndex] ?? 0;
            return strokesHere > 0 && !match.status.finished ? (
              <span key={playerIndex} className="hint">
                {" "}
                · {round.players[playerIndex].name.split(" ")[0]} gets {strokesHere === 1 ? "a stroke" : "2 strokes"}{" "}
                here
              </span>
            ) : null;
          })}
        </p>
      )}

      {stableford && (
        <p className="pace-line">
          <span>Stableford</span> {stableford.summary}
        </p>
      )}
      {skins && (
        <p className="pace-line">
          <span>Skins</span> {skins.summary}
          {skins.result.holes.indexOf(null) === holeIndex && skins.nextWorth > 1 && (
            <span className="hint"> · {skins.nextWorth} skins riding</span>
          )}
        </p>
      )}
      {scotch && (
        <ScotchHole
          scotch={scotch}
          closest={round.scotch!.closest[holeIndex] ?? null}
          pressed={round.scotch!.presses[holeIndex] ?? false}
          holePoints={scotch.holes[holeIndex]}
          trailing={scotch.trailingBefore[holeIndex]}
          onClosest={(team) => onChange(setClosest(round, holeIndex, team))}
          onPress={(pressed) => onChange(setPress(round, holeIndex, pressed))}
        />
      )}

      <button type="button" className="secondary card-toggle" onClick={() => setShowingCard(!showingCard)}>
        {showingCard ? "Hide card" : "See card"}
      </button>
      {showingCard && nine && (
        <PaperScorecard
          nine={nine}
          players={round.players.map((player, playerIndex) => ({
            ...player,
            scores: player.scores.slice(nineStart, nineStart + nineLength),
            strokes: matchStrokes(match, playerIndex)?.slice(nineStart, nineStart + nineLength),
          }))}
          currentHole={hole.indexOnNine}
          onPickHole={(index) => {
            setHoleIndex(nineStart + index);
            setShowingCard(false);
          }}
        />
      )}

      {round.players.map((player, playerIndex) => {
        // A player on other tees or the other card sees their own numbers under their name.
        const own = facts(player);
        const differs =
          playerIndex > 0 &&
          (own.yards !== memberFacts.yards || own.par !== memberFacts.par || own.handicap !== memberFacts.handicap);
        return (
          <div key={playerIndex} className="score-row" role="group" aria-label={`${player.name}'s score`}>
            <div className="score-row-name">
              <strong>{player.name}</strong>
              <span className="hint">
                {differs &&
                  `${player.tee} · ${own.yards ?? "–"} yds · par ${own.par ?? "–"} · hcp ${own.handicap ?? "–"} · `}
                Total {totalOf(player.scores)}
              </span>
            </div>
            <div className="score-buttons">
              {SCORE_CHOICES.map((score) => (
                <button
                  key={score}
                  type="button"
                  aria-pressed={player.scores[holeIndex] === score}
                  aria-label={`${player.name}: ${score === 10 ? "10 or more" : score}`}
                  onClick={() => tap(playerIndex, score)}
                >
                  {score === 10 ? "10+" : score}
                </button>
              ))}
            </div>
          </div>
        );
      })}

      <div className="hole-steps">
        <button type="button" onClick={() => setHoleIndex(holeIndex - 1)} disabled={holeIndex === 0}>
          ‹ Previous hole
        </button>
        <button type="button" onClick={() => setHoleIndex(holeIndex + 1)} disabled={holeIndex === holes.length - 1}>
          Next hole ›
        </button>
      </div>
      <div className="hole-picker" role="group" aria-label="Go to a hole">
        {holes.map((other, index) => (
          <button
            key={index}
            type="button"
            className={[index === holeIndex ? "active" : "", holeIsDone(round, index) ? "done" : ""].join(" ")}
            aria-current={index === holeIndex ? "true" : undefined}
            aria-label={`Hole ${index + 1} (${other.nine} ${other.number})${holeIsDone(round, index) ? ", scored" : ""}`}
            onClick={() => setHoleIndex(index)}
          >
            {index + 1}
          </button>
        ))}
      </div>

      {confirmingFinish && (
        <p className="errors" role="alert">
          {missing === 1 ? "1 hole has" : `${missing} holes have`} a missing score. Finish anyway?
        </p>
      )}
      <button type="button" className="primary" onClick={finish}>
        {confirmingFinish ? "Finish anyway" : "Finish round"}
      </button>
      {confirmingStartOver ? (
        <p className="scorecard-start-over">
          Throw away this round's scores?{" "}
          <button type="button" className="link-button danger" onClick={() => onChange(null)}>
            Yes, start over
          </button>{" "}
          <button type="button" className="link-button" onClick={() => setConfirmingStartOver(false)}>
            Keep playing
          </button>
        </p>
      ) : (
        <button type="button" className="link-button" onClick={() => setConfirmingStartOver(true)}>
          Start over
        </button>
      )}
    </section>
  );
}

interface FinishedRoundProps {
  round: Round;
  course: Nine[];
  uploaded: boolean;
  onRateCaddie: () => void;
  onNewRound: () => void;
}

/** The finished card: everyone's totals, then on to rating the caddie. */
function FinishedRound({ round, course, uploaded, onRateCaddie, onNewRound }: FinishedRoundProps) {
  const holes = holesFor(round.nines, course);
  const nineLength = holes.length / round.nines.length;
  return (
    <section className="card" aria-labelledby="finished-heading">
      <h2 id="finished-heading">Round finished</h2>
      <p className="hint">
        {formatRequestDate(round.date)} · {round.nines.join(" then ")}
        {round.finishedAt && ` · played in ${formatDuration(round.startedAt, round.finishedAt)}`}
      </p>
      {round.match && <FinishedMatch round={round} course={course} />}
      {round.scotch && <FinishedScotch round={round} course={course} />}
      {round.stableford && (
        <p className="match-result">
          <strong>Stableford:</strong> {stablefordView(round, course)?.summary}
        </p>
      )}
      {round.skins && (
        <p className="match-result">
          <strong>Skins:</strong> {skinsView(round)?.summary}
        </p>
      )}
      <table className="scorecard-totals" aria-label="Totals">
        <thead>
          <tr>
            <th scope="col">Player</th>
            {round.nines.map((nine) => (
              <th key={nine} scope="col">
                {nine}
              </th>
            ))}
            {round.nines.length > 1 && <th scope="col">Total</th>}
          </tr>
        </thead>
        <tbody>
          {round.players.map((player, index) => (
            <tr key={index}>
              <th scope="row">{player.name}</th>
              {round.nines.map((nine, nineIndex) => (
                <td key={nine}>{totalOf(player.scores, nineIndex * nineLength, (nineIndex + 1) * nineLength)}</td>
              ))}
              {round.nines.length > 1 && <td>{totalOf(player.scores)}</td>}
            </tr>
          ))}
        </tbody>
      </table>
      <RoundCards round={round} course={course} />
      <p className={uploaded ? "confirmation" : "hint"} role="status">
        {uploaded
          ? "Saved to your account."
          : "Saved on this phone. It will go to your account as soon as you have signal."}
      </p>
      <button type="button" className="primary" onClick={onRateCaddie}>
        Rate your caddie
      </button>
      <button type="button" className="link-button" onClick={onNewRound}>
        Start a new round
      </button>
    </section>
  );
}

interface ScotchHoleProps {
  scotch: ScotchView;
  closest: Team | null;
  pressed: boolean;
  holePoints: HolePoints | null;
  trailing: Team | null;
  onClosest: (team: Team | null) => void;
  onPress: (pressed: boolean) => void;
}

/** 5-point Scotch on the hole being played: the running score, closest to the pin, a press, and the hole's points. */
function ScotchHole({ scotch, closest, pressed, holePoints, trailing, onClosest, onPress }: ScotchHoleProps) {
  const choices: { label: string; team: Team | null }[] = [
    { label: scotch.names[0], team: 0 },
    { label: scotch.names[1], team: 1 },
    { label: "Neither", team: null },
  ];
  return (
    <div className="scotch-hole">
      <p className="pace-line">
        <span>Scotch</span> {scotch.summary}
      </p>
      <div className="closest-choice" role="group" aria-label="Closest to the pin">
        <span className="hint">Closest to the pin (tap before the last score; the card moves on after it)</span>
        {choices.map((choice) => (
          <button
            key={choice.label}
            type="button"
            aria-pressed={closest === choice.team}
            onClick={() => onClosest(choice.team)}
          >
            {choice.label}
          </button>
        ))}
      </div>
      {/* The team behind before this hole may press it; a press already made can be taken back. */}
      {(trailing !== null || pressed) && (
        <button
          type="button"
          className="secondary press-button"
          aria-pressed={pressed}
          onClick={() => onPress(!pressed)}
        >
          {pressed
            ? `Pressed: this hole counts double (tap to undo)`
            : `${scotch.names[trailing!]} press: double this hole`}
        </button>
      )}
      {holePoints && (
        <p className="hint scotch-points" role="status">
          This hole: {scotch.names[0]} {holePoints.points[0]}, {scotch.names[1]} {holePoints.points[1]}
          {holePoints.multiplier > 1 &&
            ` (×${holePoints.multiplier}${holePoints.birdie ? ", birdie" : ""}${pressed ? ", pressed" : ""})`}
        </p>
      )}
    </div>
  );
}

/** The match's result on the finished round. */
function FinishedMatch({ round, course }: { round: Round; course: Nine[] }) {
  const match = matchView(round, course);
  return match ? (
    <p className="match-result">
      <strong>{match.nassau ? "Nassau:" : "Match:"}</strong> {match.summary}{" "}
      <span className="hint">
        (
        {[...match.sides[0], ...match.sides[1]]
          .map(
            (playerIndex) =>
              `${round.players[playerIndex].name.split(" ")[0]} ${formatHandicap(handicapOf(round.match!, playerIndex) ?? 0)}`,
          )
          .join(", ")}
        )
      </span>
    </p>
  ) : null;
}

/** The Scotch result on the finished round. */
function FinishedScotch({ round, course }: { round: Round; course: Nine[] }) {
  const scotch = scotchView(round, course);
  return scotch ? (
    <p className="match-result">
      <strong>Scotch:</strong> {scotch.summary}
    </p>
  ) : null;
}

/** A match player's strokes on each hole, or undefined for anyone not in the match. */
function matchStrokes(match: MatchView | null, playerIndex: number): number[] | undefined {
  return match?.strokes[playerIndex];
}

/** A round's scores on the paper card, one card per nine. */
function RoundCards({ round, course }: { round: Round; course: Nine[] }) {
  const nineLength = holesFor(round.nines, course).length / round.nines.length;
  const match = matchView(round, course);
  return (
    <>
      {round.nines.map((name, nineIndex) => {
        const nine = course.find((other) => other.name === name);
        return (
          nine && (
            <PaperScorecard
              key={name}
              nine={nine}
              players={round.players.map((player, playerIndex) => ({
                ...player,
                scores: player.scores.slice(nineIndex * nineLength, (nineIndex + 1) * nineLength),
                strokes: matchStrokes(match, playerIndex)?.slice(nineIndex * nineLength, (nineIndex + 1) * nineLength),
              }))}
            />
          )
        );
      })}
    </>
  );
}

/** Finished rounds, newest first, including any still waiting for signal to upload. Each opens to its card. */
function PastRounds({
  rounds,
  waiting,
  error,
  course,
}: {
  rounds: Round[] | null;
  waiting: Round[];
  error: string | null;
  course: Nine[];
}) {
  const all = new Map<string, { round: Round; waiting: boolean }>();
  (rounds ?? []).forEach((round) => all.set(round.id, { round, waiting: false }));
  // A round stays "waiting" until the database confirms it, even if the database's own copy on this phone already
  // lists it (it shows unsent saves right away, but loses them if the app closes before there's signal).
  waiting.forEach((round) => all.set(round.id, { round, waiting: true }));
  const sorted = [...all.values()].sort((a, b) => (b.round.finishedAt ?? "").localeCompare(a.round.finishedAt ?? ""));
  return (
    <section className="card" aria-labelledby="past-rounds-heading">
      <h2 id="past-rounds-heading">Past rounds</h2>
      {error && (
        <p className="load-error" role="alert">
          {error}
        </p>
      )}
      {rounds === null && !error ? (
        <p role="status">Loading…</p>
      ) : sorted.length === 0 ? (
        <p className="hint">No rounds yet.</p>
      ) : (
        <ul className="past-rounds">
          {sorted.map(({ round, waiting: isWaiting }) => (
            <li key={round.id}>
              <details>
                <summary>
                  <span>
                    {formatRequestDate(round.date)} · {round.nines.join(" then ")}
                  </span>{" "}
                  <strong>{totalOf(round.players[0].scores)}</strong>
                  {isWaiting && <span className="hint"> Waiting for signal to upload</span>}
                </summary>
                <RoundCards round={round} course={course} />
              </details>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
