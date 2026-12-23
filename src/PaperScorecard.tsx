import { COMBO_TEES, isComboTee, SINGLE_TEES, yardsFrom, type HandicapPair, type Nine, type Tee } from "./course";
import { totalOf, type Player } from "./scorecard";

interface PaperScorecardProps {
  nine: Nine;
  /** Players and their scores on this nine (nine scores each). Leave out to show the blank card. */
  players?: { name: string; scores: (number | null)[]; tee?: Player["tee"]; strokes?: number[] }[];
  /** The hole being played (0 to 8), outlined on the card. */
  currentHole?: number;
  /** Makes each hole number a button that jumps to that hole. */
  onPickHole?: (holeIndex: number) => void;
}

/**
 * One nine of Butterfield's paper scorecard, drawn the way the card looks: every set of tees with its yards, the
 * combination tees' ▲▼ marks (▲ plays the tee above, ▼ the tee below), men's par and handicap, the players' scores,
 * then ladies' par and handicap, with the nine's name printed faintly across it. Tees someone is playing are bold.
 */
export function PaperScorecard({ nine, players = [], currentHole, onPickHole }: PaperScorecardProps) {
  const inPlay = new Set<Tee>(players.flatMap((player) => (player.tee ? [player.tee] : [])));
  const sum = (values: (number | undefined)[]) =>
    values.every((value) => value !== undefined) ? values.reduce<number>((total, value) => total + value!, 0) : "";
  const cellClass = (index: number) => (index === currentHole ? "current" : undefined);

  const teeRow = (tee: Tee) => {
    const yards = nine.holes.map((_, index) => yardsFrom(nine, index, tee));
    const marks = isComboTee(tee) ? [...(nine.comboMarks?.[tee] ?? "")] : null;
    return (
      <tr key={tee} className={[marks ? "combo-row" : "tee-row", inPlay.has(tee) ? "in-play" : ""].join(" ")}>
        <th scope="row">{marks ? <span className="combo-label">{tee.toUpperCase()}</span> : tee}</th>
        {nine.holes.map((hole, index) => (
          <td key={hole.number} className={cellClass(index)}>
            {marks ? (
              <span aria-label={`${yards[index]} yards`} title={`${yards[index]} yards`}>
                {marks[index]}
              </span>
            ) : (
              yards[index]
            )}
          </td>
        ))}
        <td className="card-total">{sum(yards)}</td>
      </tr>
    );
  };

  const handicapCell = (pair: HandicapPair | undefined) =>
    pair ? (
      <span className="handicap-pair" aria-label={`${pair[0]} or ${pair[1]}`}>
        <span>{pair[0]}</span>
        <span>{pair[1]}</span>
      </span>
    ) : null;

  return (
    <div
      className="paper-scorecard"
      style={{
        ["--nine-color" as string]: nine.color,
        ["--nine-outline" as string]: nine.color.toLowerCase() === "#ffffff" ? "1px #555" : "0",
      }}
    >
      <span className="paper-watermark" aria-hidden="true">
        {nine.name}
      </span>
      <table>
        <caption className="visually-hidden">{nine.name} nine scorecard</caption>
        <thead>
          <tr>
            <th scope="col">Hole</th>
            {nine.holes.map((hole, index) => (
              <th key={hole.number} scope="col" className={cellClass(index)}>
                {onPickHole ? (
                  <button
                    type="button"
                    aria-label={`Go to ${nine.name} hole ${hole.number}`}
                    onClick={() => onPickHole(index)}
                  >
                    {hole.number}
                  </button>
                ) : (
                  hole.number
                )}
              </th>
            ))}
            <th scope="col">Tot</th>
          </tr>
        </thead>
        <tbody>
          {SINGLE_TEES.flatMap((tee, index) => (index < COMBO_TEES.length ? [tee, COMBO_TEES[index]] : [tee])).map(
            teeRow,
          )}
          <tr className="par-row">
            <th scope="row">Mens Par</th>
            {nine.holes.map((hole, index) => (
              <td key={hole.number} className={cellClass(index)}>
                {hole.par}
              </td>
            ))}
            <td className="card-total">{sum(nine.holes.map((hole) => hole.par))}</td>
          </tr>
          <tr className="handicap-row">
            <th scope="row">Mens Hcp</th>
            {nine.holes.map((hole, index) => (
              <td key={hole.number} className={cellClass(index)}>
                {handicapCell(hole.handicap)}
              </td>
            ))}
            <td />
          </tr>
          {players.map((player, playerIndex) => (
            <tr key={playerIndex} className="score-line">
              <th scope="row">{player.name.split(" ")[0]}</th>
              {player.scores.map((score, index) => (
                <td key={index} className={cellClass(index)}>
                  {score ?? ""}
                  {/* A match stroke on this hole, marked with a dot as golfers do on paper. */}
                  {(player.strokes?.[index] ?? 0) > 0 && (
                    <span className="stroke-dot" aria-label={`gets ${player.strokes![index]} stroke`}>
                      {"•".repeat(player.strokes![index])}
                    </span>
                  )}
                </td>
              ))}
              <td className="card-total">
                {player.scores.some((score) => score !== null) ? totalOf(player.scores) : ""}
              </td>
            </tr>
          ))}
          <tr className="par-row">
            <th scope="row">Ladies Par</th>
            {nine.holes.map((hole, index) => (
              <td key={hole.number} className={cellClass(index)}>
                {hole.ladiesPar}
              </td>
            ))}
            <td className="card-total">{sum(nine.holes.map((hole) => hole.ladiesPar))}</td>
          </tr>
          <tr className="handicap-row">
            <th scope="row">Ladies Hcp</th>
            {nine.holes.map((hole, index) => (
              <td key={hole.number} className={cellClass(index)}>
                {handicapCell(hole.ladiesHandicap)}
              </td>
            ))}
            <td />
          </tr>
        </tbody>
      </table>
    </div>
  );
}
