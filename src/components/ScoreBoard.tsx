import { useEffect, useState } from "react";
import { rankGapText } from "../game/agenda";
import { challengeCodeFor, mandateScore, readRuns, rememberRun, type RunRecord } from "../game/score";
import type { GameState, Territory } from "../types";

export function ScoreBoard({ game, territory }: { game: GameState; territory: Territory }) {
  const score = mandateScore(game);
  const code = game.challengeCode || challengeCodeFor(territory.id);
  const [copied, setCopied] = useState(false);
  const [runs, setRuns] = useState(() => readRuns());

  useEffect(() => {
    rememberRun(game, territory, `${territory.name}: ${score.rank}`);
    setRuns(readRuns());
    const key = `politika-ghost-${territory.id}-${game.challengeCode || challengeCodeFor(territory.id)}`;
    const trail = game.scoreTrail ?? [];
    if (trail.length) {
      try {
        const previous = JSON.parse(localStorage.getItem(key) || "null") as number[] | null;
        const previousBest = previous?.[previous.length - 1] ?? -1;
        if (!previous || trail[trail.length - 1] >= previousBest) localStorage.setItem(key, JSON.stringify(trail));
      } catch {
        /* el fantasma es local */
      }
    }
  }, [game, territory, score.rank, score.total]);

  const ghost = (() => {
    try {
      const key = `politika-ghost-${territory.id}-${game.challengeCode || challengeCodeFor(territory.id)}`;
      return JSON.parse(localStorage.getItem(key) || "null") as number[] | null;
    } catch {
      return null;
    }
  })();

  function copyCode() {
    void navigator.clipboard?.writeText(code).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    }).catch(() => undefined);
  }

  return (
    <section className="score-board" data-testid="score-board">
      <header className="panel-head">
        <div>
          <p className="kicker">Puntaje de mandato</p>
          <h2>{score.total} / 1.000 · {score.rank}</h2>
          <p className="fine" data-testid="rank-gap">{rankGapText(score.total)}</p>
        </div>
      </header>
      <GhostTrail current={game.scoreTrail ?? []} ghost={ghost} />
      <ul className="pillar-list">
        {score.pillars.map((pillar) => (
          <li key={pillar.id}>
            <span>{game.mode === "explorador" ? ({ aprobacion: "Gente contenta", ley617: "Cuentas en orden", obras: "Obras terminadas", orden: "Orden y servicios", reformas: "Mejoras del pueblo" }[pillar.id] ?? pillar.label) : pillar.label}</span>
            <strong>{pillar.value}</strong>
            <i style={{ width: `${pillar.value / 2}%` }} />
          </li>
        ))}
      </ul>
      <div className="challenge-code" data-testid="challenge-code">
        <p className="kicker">Código de reto compartible</p>
        <strong>{code}</strong>
        <button className="ghost" onClick={copyCode}>{copied ? "Copiado" : "Copiar código"}</button>
      </div>
      <div className="run-compare" data-testid="run-compare">
        <p className="kicker">Comparador de reto</p>
        {runs.length === 0 && <p className="fine">Todavía no hay partidas guardadas en este navegador.</p>}
        <ul>
          {runs.slice(0, 6).map((run) => (
            <RunRow key={run.id} run={run} current={run.territoryId === territory.id && run.score === score.total} />
          ))}
        </ul>
      </div>
      <button className="primary" onClick={() => downloadScoreCard(game, territory)}>Descargar tarjeta de puntaje</button>
    </section>
  );
}

function GhostTrail({ current, ghost }: { current: number[]; ghost: number[] | null }) {
  if (!current.length && !ghost?.length) return null;
  const points = (trail: number[]) => trail.map((value, index) => `${8 + index * 18},${72 - value / 16}`).join(" ");
  const gap = ghost?.length && current.length ? current[current.length - 1] - ghost[Math.min(current.length, ghost.length) - 1] : null;
  return (
    <div className="ghost-trail" data-testid="ghost-trail">
      <p className="kicker">Contra tu mejor partida</p>
      <svg viewBox="0 0 300 80" role="img" aria-label="Puntaje actual frente a la mejor partida">
        {ghost && ghost.length > 1 && <polyline fill="none" stroke="#94a3b8" strokeWidth="2" points={points(ghost)} />}
        {current.length > 1 && <polyline fill="none" stroke="#EAB308" strokeWidth="2.5" points={points(current)} />}
      </svg>
      <p className="fine">{gap == null ? "La línea gris es tu mejor partida anterior." : gap >= 0 ? `Vas ${gap} puntos por delante de tu fantasma.` : `Vas ${Math.abs(gap)} puntos detrás de tu fantasma.`}</p>
    </div>
  );
}

function RunRow({ run, current }: { run: RunRecord; current: boolean }) {
  return (
    <li className={current ? "current" : ""}>
      <strong>{run.territoryName}</strong>
      <span>{run.score} · {run.rank}</span>
      <em>{run.code} · T{run.quarter}</em>
    </li>
  );
}

export function downloadScoreCard(game: GameState, territory: Territory) {
  const score = mandateScore(game);
  const canvas = document.createElement("canvas");
  canvas.width = 900;
  canvas.height = 1200;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.fillStyle = "#0b1220";
  ctx.fillRect(0, 0, 900, 1200);
  ctx.strokeStyle = "#EAB308";
  ctx.lineWidth = 8;
  ctx.strokeRect(36, 36, 828, 1128);
  ctx.fillStyle = "#EAB308";
  ctx.beginPath();
  ctx.moveTo(450, 90);
  ctx.lineTo(530, 130);
  ctx.lineTo(530, 190);
  ctx.quadraticCurveTo(530, 250, 450, 280);
  ctx.quadraticCurveTo(370, 250, 370, 190);
  ctx.lineTo(370, 130);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#f8fafc";
  ctx.font = "28px sans-serif";
  ctx.fillText("POLÍTIKA: EL MANDO", 80, 340);
  ctx.font = "42px serif";
  ctx.fillText(territory.name, 80, 400);
  ctx.font = "64px sans-serif";
  ctx.fillStyle = "#EAB308";
  ctx.fillText(`${score.total} / 1.000`, 80, 490);
  ctx.fillStyle = "#f8fafc";
  ctx.font = "32px sans-serif";
  ctx.fillText(score.rank, 80, 545);
  ctx.font = "22px sans-serif";
  score.pillars.forEach((pillar, index) => {
    ctx.fillText(`${pillar.label}: ${pillar.value}`, 80, 620 + index * 40);
  });
  ctx.fillText(`Medallas ${(game.medals ?? []).length}/11`, 80, 860);
  ctx.fillText(game.challengeCode || challengeCodeFor(territory.id), 80, 910);
  ctx.fillText(`Aprobación ${Math.round(game.indicators.aprobacion)}% · T${game.quarter}`, 80, 960);
  const link = document.createElement("a");
  link.href = canvas.toDataURL("image/png");
  link.download = `politika-${territory.id}-puntaje.png`;
  link.click();
}
