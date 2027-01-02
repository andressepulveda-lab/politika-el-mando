import { useMemo, useState } from "react";
import { dailyRound, dailySeed, dailyShare, todayKey } from "../game/daily";
import { claimDiario, DIARIO_TASKS, finishDiario, markDiarioTask, readDiario, reopenDiario } from "../game/diario";
import { readRacha } from "../game/racha";
import { bumpAttempts, readAttempts } from "../game/enganche";

export function DailyChallenge({ onBack }: { onBack: () => void }) {
  const day = todayKey();
  const saved = readDiario(day);
  const [step, setStep] = useState(0);
  const [picks, setPicks] = useState<{ id: string; good: boolean; result: string }[]>([]);
  const [copied, setCopied] = useState(false);
  const [diario, setDiario] = useState(saved);
  const [racha, setRacha] = useState(() => readRacha());
  const crisis = useMemo(() => dailyRound(day, step), [day, step]);
  const done = diario.done || picks.length >= 3;
  const score = diario.done ? diario.score : picks.reduce((sum, item) => sum + (item.good ? 34 : 10), 0);
  const share = done && picks.length >= 3 ? dailyShare(day, picks, score) : "";
  const last = picks[picks.length - 1];
  const failed = done && score < 68;

  function choose(id: string) {
    const choice = crisis.choices.find((item) => item.id === id);
    if (!choice || picks.length !== step || diario.done) return;
    const nextPicks = [...picks, { id: choice.id, good: choice.good, result: choice.result }];
    setPicks(nextPicks);
    if (nextPicks.length >= 3) {
      const nextScore = nextPicks.reduce((sum, item) => sum + (item.good ? 34 : 10), 0);
      const finished = finishDiario(nextScore, day);
      setDiario(finished.diario);
      setRacha(finished.racha);
    }
  }

  function copy() {
    void navigator.clipboard?.writeText(share).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    });
  }

  function claim() {
    setDiario(claimDiario(day));
  }

  return (
    <main className="picker daily-screen">
      <p className="kicker">Reto diario · {day}</p>
      <h1>{done ? "Reto cerrado" : crisis.title}</h1>
      <p className="fine" data-testid="racha-diaria">{racha.days > 0 ? `Racha: ${racha.days} ${racha.days === 1 ? "día" : "días"}.` : "La racha sube cuando cierras el reto de hoy."}</p>
      <ol className="work-list" data-testid="diario-tareas">
        {DIARIO_TASKS.map((task) => (
          <li key={task.id}>
            <strong>{diario.tasks.includes(task.id) || (task.id === "reto" && diario.done) ? "Hecha" : "Pendiente"} · {task.title}</strong>
            <span>{task.detail}</span>
            {task.id !== "reto" && !diario.tasks.includes(task.id) && (
              <button type="button" onClick={() => setDiario(markDiarioTask(task.id, day))}>Marcar como revisada</button>
            )}
          </li>
        ))}
      </ol>
      {!done && <p>{crisis.story}</p>}
      <p className="fine">Tres decisiones, unos 5 minutos. Semilla {dailySeed(day)}. El mismo reto para todo el país. Es una situación de juego, no un parte oficial del día. El resultado queda en este navegador.</p>
      {!done && picks.length === step && (
        <div className="choice-row wrap">
          {crisis.choices.map((item) => (
            <button key={item.id} onClick={() => choose(item.id)}>
              <span aria-hidden>{item.icon}</span> {item.label}
            </button>
          ))}
        </div>
      )}
      {last && picks.length === step + 1 && !done && (
        <article className="factcard">
          <strong>{last.good ? "Buena decisión" : "La decisión tuvo costo"}</strong>
          <p>{last.result}</p>
          <button className="primary" onClick={() => setStep((value) => value + 1)}>Siguiente caso</button>
        </article>
      )}
      {done && (
        <article className="factcard">
          <strong>Puntaje {score}</strong>
          {failed && <p data-testid="diario-casi">Te faltaron {68 - score} puntos para cerrar el reto con dos buenas decisiones.</p>}
          {failed && <button className="primary" data-testid="diario-reintento" onClick={() => { bumpAttempts("diario"); setDiario(reopenDiario(day)); setPicks([]); setStep(0); }}>Intentar de nuevo</button>}
          {failed && <p className="fine" data-testid="diario-intentos">Intentos: {readAttempts("diario") + 1}</p>}
          {picks.length >= 3 && <p>{picks.map((item) => (item.good ? "🟩" : "⬛")).join(" ")}</p>}
          {!diario.claimed ? (
            <button className="primary" data-testid="diario-reclamar" onClick={claim}>Reclamar +1 Capital Político</button>
          ) : (
            <p data-testid="diario-reclamado">{diario.spent ? "El premio ya se gastó en un mandato de hoy." : "Premio listo. Empieza un mandato y se suma solo."}</p>
          )}
          {share && (
            <div className="choice-row">
              <button onClick={copy}>{copied ? "Copiado" : "Copiar resultado"}</button>
            </div>
          )}
          {share && <pre className="share-text">{share}</pre>}
        </article>
      )}
      <button className="ghost" onClick={onBack}>Volver a la portada</button>
    </main>
  );
}
