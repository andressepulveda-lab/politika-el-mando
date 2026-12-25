import { GROUPS, INDICATORS } from "../game/content";
import type { GameState } from "../types";

export function CausalBoard({ game }: { game: GameState }) {
  const groups = GROUPS.map((g, i) => ({ ...g, x: 70, y: 36 + i * 42, value: game.groups[g.id] }));
  const indicators = INDICATORS.slice(0, 8).map((ind, i) => ({ ...ind, x: 430, y: 30 + i * 46, value: game.indicators[ind.id] }));
  return (
    <section className="panel">
      <header className="panel-head">
        <div>
          <p className="kicker">Tablero causal</p>
          <h2>Grupos e indicadores</h2>
        </div>
      </header>
      <svg viewBox="0 0 520 420" className="causal" role="img" aria-label="Tablero causal">
        {groups.map((g) =>
          indicators.map((ind, idx) => {
            const good = g.value >= 50 && ind.value >= 50;
            const active = idx % 3 === g.label.length % 3;
            if (!active) return null;
            return (
              <path
                key={`${g.id}-${ind.id}`}
                d={`M${g.x + 78} ${g.y} C 240 ${g.y}, 280 ${ind.y}, ${ind.x - 70} ${ind.y}`}
                className={good ? "flow good" : "flow bad"}
                fill="none"
              />
            );
          }),
        )}
        {groups.map((g) => (
          <g key={g.id} transform={`translate(${g.x} ${g.y})`}>
            <rect x="-8" y="-14" width="150" height="28" rx="4" fill="#221f1a" />
            <text x="0" y="4" fill="#f4efe4" fontSize="11">
              {g.label} {Math.round(g.value)}
            </text>
          </g>
        ))}
        {indicators.map((ind) => (
          <g key={ind.id} transform={`translate(${ind.x} ${ind.y})`}>
            <rect x="-70" y="-14" width="150" height="28" rx="4" fill="#f4efe4" />
            <text x="-62" y="4" fill="#1a1814" fontSize="11">
              {ind.label} {Math.round(ind.value)}
            </text>
          </g>
        ))}
      </svg>
      <p className="fine">Los pesos de los nueve grupos se calculan con el perfil real del territorio: ruralidad, PDET y región. Las líneas verdes suben; las rojas tensionan.</p>
    </section>
  );
}
