import { useEffect, useRef, useState } from "react";
import { Term } from "./Term";
import type { VoteState } from "../types";

type Bancada = "oposicion" | "independientes" | "coalicion";
type SeatVote = VoteState["results"][number];

const BANCADA_LABEL: Record<Bancada, string> = {
  coalicion: "Coalición",
  independientes: "Independientes",
  oposicion: "Oposición",
};

const BANCADA_STROKE: Record<Bancada, string> = {
  coalicion: "#EAB308",
  independientes: "#38BDF8",
  oposicion: "#C4B5FD",
};

function bancadaPlan(count: number): Bancada[] {
  const oposicion = Math.max(1, Math.round(count * 0.29));
  const independientes = Math.max(1, Math.round(count * 0.24));
  const coalicion = Math.max(1, count - oposicion - independientes);
  const plan: Bancada[] = [
    ...Array.from({ length: oposicion }, () => "oposicion" as const),
    ...Array.from({ length: independientes }, () => "independientes" as const),
    ...Array.from({ length: coalicion }, () => "coalicion" as const),
  ];
  return plan.slice(0, count);
}

function seatLayout(count: number): { x: number; y: number }[] {
  const rows = count <= 21 ? 3 : count <= 40 ? 4 : count <= 70 ? 6 : 8;
  const points: { x: number; y: number }[] = [];
  let left = count;
  const inner = count > 40 ? 62 : 78;
  const outer = 138;
  for (let row = 0; row < rows; row++) {
    const n = Math.ceil(left / (rows - row));
    const radius = inner + ((outer - inner) * row) / (rows - 1);
    for (let i = 0; i < n; i++) {
      const inset = n > 1 ? 0.04 : 0;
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

function seatFill(seat: SeatVote | undefined) {
  if (seat === "si") return "#10B981";
  if (seat === "no") return "#DC143C";
  return "#E2E8F0";
}

export function Hemicycle({
  vote,
  seats,
  chamber,
  pendingProject = false,
  debateMood = null,
  debateLive = false,
  onPresentProject,
  onOpenReforms,
  onRevealDone,
}: {
  vote: VoteState | null;
  seats: number;
  chamber: string;
  pendingProject?: boolean;
  debateMood?: number | null;
  debateLive?: boolean;
  onPresentProject?: () => void;
  onOpenReforms?: () => void;
  onRevealDone?: () => void;
}) {
  const count = vote?.seats ?? seats;
  const finalResults = vote?.results?.length === count
    ? vote.results
    : Array.from({ length: count }, () => "pend" as const);
  const [revealed, setRevealed] = useState(vote?.done ? count : 0);
  const doneRef = useRef(onRevealDone);
  doneRef.current = onRevealDone;
  const reduceMotion = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  useEffect(() => {
    if (!vote?.done) {
      setRevealed(0);
      return;
    }
    if (reduceMotion) {
      setRevealed(count);
      doneRef.current?.();
      return;
    }
    setRevealed(0);
    const started = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - started) / 1200);
      setRevealed(Math.round(t * count));
      if (t < 1) frame = window.requestAnimationFrame(tick);
      else doneRef.current?.();
    };
    frame = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frame);
  }, [vote?.done, vote?.title, count, reduceMotion]);

  const revealing = Boolean(vote?.done) && revealed < count;
  const results = finalResults.map((seat, index) => (vote?.done && index >= revealed ? "pend" : seat));
  const bancadas = bancadaPlan(count);
  const layout = seatLayout(count).slice().sort((a, b) => a.x - b.x || b.y - a.y);
  const yes = results.filter((seat) => seat === "si").length;
  const no = results.filter((seat) => seat === "no").length;
  const blank = results.filter((seat) => seat === "abst" || seat === "pend").length;
  const live = Boolean(debateLive || (vote && (!vote.done || revealing)));
  const radius = count > 70 ? 4.4 : count > 40 ? 5.6 : 8.4;
  const waiting = !vote && !debateLive;
  const moodFill = debateMood == null ? null : debateMood >= 58 ? "#10B981" : debateMood >= 42 ? "#EAB308" : "#DC143C";

  return (
    <section className="panel hemicycle-shell">
      <header className="panel-head">
        <div>
          <p className="kicker"><Term id="hemiciclo" /> · {chamber}</p>
          <h2>{debateLive ? "Debate de control político" : vote?.title ?? "Hemiciclo en espera"}</h2>
        </div>
        <span className={live || vote?.done ? "live-badge" : "live-badge idle"}>{debateLive || vote ? "EN VIVO" : "EN ESPERA"}</span>
      </header>
      {vote && (
        <div className="vote-tally">
          <span className="tally si">{yes} SÍ</span>
          <span className="tally no">{no} NO</span>
          <span className="tally blank">{blank} EN BLANCO</span>
        </div>
      )}
      <svg viewBox="0 0 440 250" className="hemicycle" role="img" aria-label={`${count} curules del ${chamber}`}>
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
          const seat = results[i] ?? "pend";
          const bancada = bancadas[i] ?? "independientes";
          const glow = seat === "si" ? "seat-si" : seat === "no" ? "seat-no" : "";
          return (
            <circle
              key={`${bancada}-${i}`}
              data-seat={seat}
              data-bancada={bancada}
              cx={pos.x}
              cy={pos.y}
              r={radius}
              fill={!vote && bancada === "independientes" && moodFill ? moodFill : seatFill(seat)}
              stroke={BANCADA_STROKE[bancada]}
              strokeWidth={count > 40 ? 1.1 : 1.6}
              className={`seat ${glow}`}
            />
          );
        })}
      </svg>
      <ul className="bancada-legend" aria-label="Bancadas">
        {(Object.keys(BANCADA_LABEL) as Bancada[]).map((id) => (
          <li key={id}>
            <i style={{ background: BANCADA_STROKE[id] }} />
            {BANCADA_LABEL[id]} · {bancadas.filter((item) => item === id).length}
          </li>
        ))}
        <li><i className="vote-si" /> Sí</li>
        <li><i className="vote-no" /> No</li>
        <li><i className="vote-blank" /> En blanco</li>
      </ul>
      {vote?.done && revealing && (
        <div className="vote-result pending" data-testid="vote-counting">
          <strong>CONTEO EN CURSO</strong>
          <span>Las curules se encienden una a una. Espere el resultado del {chamber}.</span>
        </div>
      )}
      {vote?.done && !revealing && (
        <div className={vote.passed ? "vote-result ok" : "vote-result bad"} data-testid="vote-result">
          <strong>{vote.passed ? "APROBADO" : "RECHAZADO"}</strong>
          <span>
            {vote.title}. {yes} votos a favor de {vote.seats}.
            {vote.passed ? " Mayoría alcanzada." : " No alcanzó la mayoría."}
          </span>
        </div>
      )}
      {debateMood != null && (
        <p className="fine" data-testid="debate-mood">Ánimo de los independientes: {Math.round(debateMood)} / 100. El color de esas curules cambia con cada respuesta.</p>
      )}
      {waiting && (
        <div className="hemicycle-wait">
          <p className="fine">La corporación está en espera. Las {count} curules siguen en el hemiciclo hasta la próxima votación.</p>
          {pendingProject && onPresentProject ? (
            <button className="primary" onClick={onPresentProject}>Presentar el proyecto del trimestre →</button>
          ) : (
            <button className="primary" onClick={onOpenReforms}>Ir a Reformas para presentar proyecto →</button>
          )}
        </div>
      )}
      <p className="fine">Curules según regla de población: concejos de 7 a 21, asambleas de 11 a 31, Senado 102 en este simulador. El borde marca la bancada.</p>
    </section>
  );
}
