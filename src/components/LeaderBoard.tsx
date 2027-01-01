import { readRuns } from "../game/score";

export function LeaderBoard() {
  const runs = readRuns().slice().sort((a, b) => b.score - a.score).slice(0, 8);
  if (!runs.length) return <p className="fine">Todavía no hay puntajes en este navegador. Termina un mandato para aparecer aquí.</p>;
  return (
    <ol className="leader-list">
      {runs.map((run) => (
        <li key={run.id}>
          <strong>{run.territoryName}</strong>
          <span>{run.score} · {run.rank}</span>
        </li>
      ))}
    </ol>
  );
}
