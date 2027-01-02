import { useEffect, useRef, useState } from "react";
import type { GameState, Territory } from "../types";
import {
  applyWeekChoice,
  armRealWait,
  attendBarrioNeed,
  canWaitReal,
  choosePact,
  deliverReadyWorks,
  lowestNeed,
  needLabel,
  pactCards,
  pactPending,
  pendingRealWorks,
  readWeek,
  streakLine,
  type NeedId,
} from "../game/enganche";

export function StreakNote({ game }: { game: GameState }) {
  return <p className="fine" data-testid="racha-trimestre">{streakLine(game)}</p>;
}

export function WeekEventCard({ game, onGame }: { game: GameState; onGame: (game: GameState) => void }) {
  const [event, setEvent] = useState(() => readWeek());
  if (event.done) {
    return <p className="fine" data-testid="evento-semana">Evento de la semana cerrado: {event.title}.</p>;
  }
  return (
    <aside className="factcard" data-testid="evento-semana">
      <p className="kicker">Evento de la semana</p>
      <strong>{event.title}</strong>
      <p>{event.detail}</p>
      <div className="choice-row wrap">
        <button type="button" className="primary" data-testid="semana-left" onClick={() => { onGame(applyWeekChoice(game, "left")); setEvent(readWeek()); }}>{event.left}</button>
        <button type="button" data-testid="semana-right" onClick={() => { onGame(applyWeekChoice(game, "right")); setEvent(readWeek()); }}>{event.right}</button>
      </div>
    </aside>
  );
}

export function PactPicker({ game, territory, onGame }: { game: GameState; territory: Territory; onGame: (game: GameState) => void }) {
  if (!pactPending(game)) return null;
  return (
    <aside className="factcard" data-testid="elige-tres">
      <p className="kicker">Elige una de tres</p>
      <strong>Una mejora real. Las otras dos se pierden.</strong>
      <p className="fine">Ninguna sirve igual en todos los municipios. Mira la ficha, el concejo y la caja.</p>
      <div className="choice-row wrap">
        {pactCards(game, territory).map((card) => (
          <button key={card.id} type="button" data-testid={`pacto-${card.id}`} onClick={() => onGame(choosePact(game, territory, card.id))}>
            <strong>{card.title}</strong>
            <small>{card.detail}</small>
          </button>
        ))}
      </div>
    </aside>
  );
}

export function ComboFlash({ game, onGame }: { game: GameState; onGame: (game: GameState) => void }) {
  useEffect(() => {
    if (!game.comboFlash) return;
    const timer = window.setTimeout(() => onGame({ ...game, comboFlash: null }), 1600);
    return () => window.clearTimeout(timer);
  }, [game, onGame]);
  if (!game.comboFlash) return null;
  return <p className="combo-flash" data-testid="combo-flash">Combo: {game.comboFlash}</p>;
}

export function RealWorkClock({ game, onGame }: { game: GameState; onGame: (game: GameState) => void }) {
  const [now, setNow] = useState(() => Date.now());
  const sent = useRef("");
  const pending = pendingRealWorks(game, now);
  const waiting = game.projects.some((project) => project.readyAt && project.stage !== "terminada" && project.stage !== "elefante" && !project.realDelivered);
  useEffect(() => {
    if (!waiting) return;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [waiting]);
  useEffect(() => {
    const due = game.projects.filter((project) => project.readyAt && project.readyAt <= now && project.stage !== "terminada" && project.stage !== "elefante" && !project.realDelivered);
    const key = due.map((project) => project.id).join(",");
    if (!key || sent.current === key) return;
    sent.current = key;
    onGame(deliverReadyWorks(game, now));
  }, [game, now, onGame]);
  if (!pending.length) return null;
  return (
    <aside className="factcard" data-testid="obra-reloj">
      <strong>Obras con tiempo real</strong>
      {pending.map((project) => {
        const left = Math.max(0, (project.readyAt ?? now) - now);
        const min = Math.floor(left / 60000);
        const sec = Math.floor((left % 60000) / 1000);
        return <p key={project.id}>{project.name}: {min}:{String(sec).padStart(2, "0")}. Puedes seguir gobernando.</p>;
      })}
    </aside>
  );
}

export function RealWaitButtons({ game, kind, projectId, onGame }: { game: GameState; kind: string; projectId?: string; onGame: (game: GameState) => void }) {
  if (!projectId || !canWaitReal(kind as "hospital")) return null;
  const project = game.projects.find((item) => item.id === projectId);
  if (!project || project.readyAt) return null;
  return (
    <div className="choice-row wrap" data-testid="obra-espera">
      <p className="fine">{project.name}</p>
      <button type="button" data-testid="obra-espera-2" onClick={() => onGame(armRealWait(game, projectId, 2))}>Entrega opcional en 2 minutos</button>
      <button type="button" data-testid="obra-espera-20" onClick={() => onGame(armRealWait(game, projectId, 20))}>Entrega opcional en 20 minutos</button>
    </div>
  );
}

export function BarrioNeeds({ game, territory, onGame }: { game: GameState; territory: Territory; onGame: (game: GameState) => void }) {
  const needs = game.barrioNeeds;
  if (!needs || territory.kind !== "municipio") return null;
  const low = lowestNeed(needs);
  const ids: NeedId[] = ["agua", "empleo", "salud", "seguridad"];
  const place = game.lugar?.name ?? "la cabecera";
  return (
    <aside className="barrio-needs" data-testid="barrio-needs">
      <strong>Necesidades de {place}</strong>
      <p className="fine">Barras del juego, tomadas de los indicadores del municipio. No son un censo del barrio. El barrio no desaparece: si baja mucho, protesta.</p>
      {ids.map((id) => (
        <div key={id} className={id === low ? "need-row rojo" : "need-row"} data-testid={`need-${id}`}>
          <span>{needLabel(id)} {Math.round(needs[id])}</span>
          <i style={{ width: `${Math.max(4, Math.round(needs[id]))}%` }} />
          <button type="button" data-testid={`need-attend-${id}`} onClick={() => onGame(attendBarrioNeed(game, territory, id))}>Atender</button>
        </div>
      ))}
      {needs.note && <p className="fine" data-testid="need-note">{needs.note}</p>}
    </aside>
  );
}
