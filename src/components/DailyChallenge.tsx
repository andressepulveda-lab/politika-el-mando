import { useMemo, useState } from "react";
import { dailyRound, dailySeed, dailyShare, todayKey } from "../game/daily";

export function DailyChallenge({ onBack }: { onBack: () => void }) {
  const day = todayKey();
  const [step, setStep] = useState(0);
  const [picks, setPicks] = useState<{ id: string; good: boolean; result: string }[]>([]);
  const [copied, setCopied] = useState(false);
  const crisis = useMemo(() => dailyRound(day, step), [day, step]);
  const done = picks.length >= 3;
  const score = picks.reduce((sum, item) => sum + (item.good ? 34 : 10), 0);
  const share = done ? dailyShare(day, picks, score) : "";
  const last = picks[picks.length - 1];

  function choose(id: string) {
    const choice = crisis.choices.find((item) => item.id === id);
    if (!choice || picks.length !== step) return;
    setPicks((current) => [...current, { id: choice.id, good: choice.good, result: choice.result }]);
  }

  function copy() {
    void navigator.clipboard?.writeText(share).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    });
  }

  function downloadCover() {
    const canvas = document.createElement("canvas");
    canvas.width = 720;
    canvas.height = 1280;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "#0b1220";
    ctx.fillRect(0, 0, 720, 1280);
    const img = new Image();
    img.onload = () => {
      ctx.drawImage(img, 0, 0, 720, 860);
      ctx.fillStyle = "rgba(11,18,32,0.88)";
      ctx.fillRect(0, 820, 720, 460);
      ctx.fillStyle = "#f8fafc";
      ctx.font = "42px sans-serif";
      ctx.fillText("Polítika · reto del día", 40, 920);
      ctx.font = "28px sans-serif";
      ctx.fillText(day, 40, 970);
      ctx.fillText(picks.map((item) => (item.good ? "🟩" : "⬛")).join(" "), 40, 1030);
      ctx.fillText(`Puntaje ${score}`, 40, 1090);
      const link = document.createElement("a");
      link.download = `politika-reto-${day}.png`;
      link.href = canvas.toDataURL("image/png");
      link.click();
    };
    img.src = "/images/politika-cover-vertical.jpg";
  }

  return (
    <main className="picker daily-screen">
      <p className="kicker">Reto diario · {day}</p>
      <h1>{done ? "Reto cerrado" : crisis.title}</h1>
      {!done && <p>{crisis.story}</p>}
      <p className="fine">Tres decisiones, unos 5 minutos. Semilla {dailySeed(day)}. El mismo reto para todo el país. Es una situación de juego, no un parte oficial del día.</p>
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
          <p>{picks.map((item) => (item.good ? "🟩" : "⬛")).join(" ")}</p>
          <div className="choice-row">
            <button className="primary" onClick={copy}>{copied ? "Copiado" : "Copiar resultado"}</button>
            <button onClick={downloadCover}>Descargar portada</button>
          </div>
          <pre className="share-text">{share}</pre>
        </article>
      )}
      <button className="ghost" onClick={onBack}>Volver a la portada</button>
    </main>
  );
}
