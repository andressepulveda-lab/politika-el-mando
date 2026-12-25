import { Term } from "./Term";
import type { VoteState } from "../types";

function seatLayout(count: number): { x: number; y: number }[] {
  const rows = count <= 21 ? 3 : count <= 40 ? 4 : count <= 70 ? 6 : 8;
  const points: { x: number; y: number }[] = [];
  let left = count;
  const inner = count > 40 ? 58 : 78;
  const outer = 136;
  for (let row = 0; row < rows; row++) {
    const n = Math.ceil(left / (rows - row));
    const radius = inner + ((outer - inner) * row) / (rows - 1);
    for (let i = 0; i < n; i++) {
      const inset = row % 2 === 1 && n > 1 ? 0.5 / (n - 1) : 0;
      const t = n === 1 ? 0.5 : inset + (i / (n - 1)) * (1 - 2 * inset);
      const angle = Math.PI * (1 - t);
      points.push({
        x: 220 + Math.cos(angle) * radius,
        y: 214 - Math.sin(angle) * radius,
      });
    }
    left -= n;
  }
  return points;
}

export function Hemicycle({
  vote,
  seats,
  chamber,
}: {
  vote: VoteState | null;
  seats: number;
  chamber: string;
}) {
  const count = vote?.seats ?? seats;
  const results = vote?.results ?? Array.from({ length: count }, () => "pend" as const);
  const layout = seatLayout(results.length);
  const yes = results.filter((s) => s === "si").length;
  const no = results.filter((s) => s === "no").length;
  const blank = results.filter((s) => s === "abst" || s === "pend").length;
  const live = Boolean(vote && !vote.done);
  const radius = results.length > 40 ? 3.4 : 7.2;

  return (
    <section className="panel hemicycle-shell">
      <header className="panel-head">
        <div>
          <p className="kicker"><Term id="hemiciclo" /> · {chamber}</p>
          <h2>{vote?.title ?? "Hemiciclo en espera"}</h2>
        </div>
        <span className={live || vote?.done ? "live-badge" : "live-badge idle"}>{vote ? "EN VIVO" : "EN ESPERA"}</span>
      </header>
      <div className="vote-tally">
        <span className="tally si">{yes} SÍ</span>
        <span className="tally no">{no} NO</span>
        <span className="tally blank">{blank} EN BLANCO</span>
      </div>
      <svg viewBox="0 0 440 250" className="hemicycle" role="img" aria-label="Votación en hemiciclo">
        <defs>
          <radialGradient id="chamberGlow" cx="50%" cy="80%" r="70%">
            <stop offset="0%" stopColor="#1e3a5f" />
            <stop offset="100%" stopColor="#0b1220" />
          </radialGradient>
        </defs>
        <rect width="440" height="250" rx="16" fill="url(#chamberGlow)" />
        <path d="M70 214 A150 150 0 0 1 370 214" fill="none" stroke="rgba(234,179,8,0.35)" strokeWidth="2" />
        <ellipse cx="220" cy="214" rx="46" ry="16" fill="#162033" stroke="#EAB308" strokeWidth="1.2" />
        <rect x="206" y="188" width="28" height="18" rx="3" fill="#EAB308" />
        {layout.map((pos, i) => {
          const seat = results[i];
          const fill = seat === "si" ? "#22C55E" : seat === "no" ? "#EF4444" : seat === "abst" ? "#94A3B8" : "#334155";
          const glow = seat === "si" ? "seat-si" : seat === "no" ? "seat-no" : "";
          return (
            <circle
              key={i}
              cx={pos.x}
              cy={pos.y}
              r={radius}
              fill={fill}
              className={`seat ${glow}`}
              style={{ animationDelay: `${i * 16}ms` }}
            />
          );
        })}
      </svg>
      {vote?.done && (
        <div className={vote.passed ? "vote-result ok" : "vote-result bad"}>
          <strong>{vote.passed ? "APROBADO" : "RECHAZADO"}</strong>
          <span>
            {vote.title}. {yes} votos a favor de {vote.seats}.
            {vote.passed ? " Mayoría alcanzada." : " No alcanzó la mayoría."}
          </span>
        </div>
      )}
      {!vote && <p className="fine">La corporación vota el plan de desarrollo, el presupuesto anual y las reformas. Verde sí, rojo no, gris en blanco.</p>}
      <p className="fine">Curules según regla de población: concejos de 7 a 21, asambleas de 11 a 31, Senado 102 en este simulador.</p>
    </section>
  );
}
