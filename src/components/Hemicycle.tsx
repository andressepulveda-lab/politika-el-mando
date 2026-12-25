import type { VoteState } from "../types";

function seatLayout(count: number): { x: number; y: number }[] {
  const rows = count <= 21 ? 2 : count <= 40 ? 3 : count <= 70 ? 5 : 7;
  const points: { x: number; y: number }[] = [];
  let left = count;
  for (let row = 0; row < rows; row++) {
    const n = Math.ceil(left / (rows - row));
    const radius = 52 + row * 24;
    for (let i = 0; i < n; i++) {
      const inset = row % 2 === 1 && n > 1 ? 0.5 / (n - 1) : 0;
      const t = n === 1 ? 0.5 : inset + (i / (n - 1)) * (1 - 2 * inset);
      const angle = Math.PI * (1 - t);
      points.push({
        x: 210 + Math.cos(angle) * radius,
        y: 198 - Math.sin(angle) * radius,
      });
    }
    left -= n;
  }
  return points;
}

export function Hemicycle({ vote }: { vote: VoteState }) {
  const seats = vote.results;
  const layout = seatLayout(seats.length);
  return (
    <section className="panel">
      <header className="panel-head">
        <div>
          <p className="kicker">Hemiciclo</p>
          <h2>{vote.title}</h2>
        </div>
        <strong>{vote.done ? (vote.passed ? "Aprobado" : "Hundido") : "En votación"}</strong>
      </header>
      <svg viewBox="0 0 420 220" className="hemicycle" role="img" aria-label="Votación en hemiciclo">
        {layout.map((pos, i) => {
          const seat = seats[i];
          const fill = seat === "si" ? "#1f6b4a" : seat === "no" ? "#b42318" : seat === "abst" ? "#c4a35a" : "#8a8175";
          return <circle key={i} cx={pos.x} cy={pos.y} r={seats.length > 40 ? 4.2 : 9} fill={fill} className="seat" style={{ animationDelay: `${i * 18}ms` }} />;
        })}
      </svg>
      <p className="fine">
        Curules según regla de población: concejos de 7 a 21, asambleas de 11 a 31, Senado 102 en este simulador. Verde sí, rojo no, dorado abstención.
      </p>
    </section>
  );
}
