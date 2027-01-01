import { useState } from "react";
import { mandateScore } from "../game/score";
import type { GameState, Territory } from "../types";

export function resultShareText(game: GameState, territory: Territory) {
  const score = mandateScore(game);
  const span = game.mandateSpan === 4 ? "mandato corto" : "cuatrienio";
  return `Terminé Polítika: El Mando en ${territory.name} (${span}). Puntaje ${score.total}/1.000 · ${score.rank}. Aprobación ${Math.round(game.indicators.aprobacion)}%. ¿Tú lo harías mejor?`;
}

export function WhatsAppShare({ game, territory }: { game: GameState; territory: Territory }) {
  const [note, setNote] = useState("");
  const text = resultShareText(game, territory);

  async function share() {
    const canvas = document.createElement("canvas");
    canvas.width = 900;
    canvas.height = 1200;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      const score = mandateScore(game);
      ctx.fillStyle = "#0b1220";
      ctx.fillRect(0, 0, 900, 1200);
      ctx.fillStyle = "#EAB308";
      ctx.fillRect(0, 0, 900, 18);
      ctx.fillStyle = "#f8fafc";
      ctx.font = "36px sans-serif";
      ctx.fillText("POLÍTIKA: EL MANDO", 64, 120);
      ctx.font = "52px serif";
      ctx.fillText(territory.name, 64, 200);
      ctx.fillStyle = "#EAB308";
      ctx.font = "72px sans-serif";
      ctx.fillText(`${score.total} / 1.000`, 64, 310);
      ctx.fillStyle = "#f8fafc";
      ctx.font = "32px sans-serif";
      ctx.fillText(score.rank, 64, 370);
      ctx.fillText(`Aprobación ${Math.round(game.indicators.aprobacion)}%`, 64, 440);
      ctx.fillText(game.mandateSpan === 4 ? "Mandato corto" : "Cuatrienio", 64, 500);
      ctx.font = "26px sans-serif";
      ctx.fillText("¿Tú lo harías mejor?", 64, 600);
    }
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
    const file = blob ? new File([blob], `politika-${territory.id}.png`, { type: "image/png" }) : null;
    try {
      if (file && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ text, files: [file], title: "Polítika: El Mando" });
        setNote("Tarjeta lista para compartir.");
        return;
      }
    } catch {
      /* si cancelan, queda el enlace de WhatsApp */
    }
    const url = `https://wa.me/?text=${encodeURIComponent(text)}`;
    window.open(url, "_blank", "noopener,noreferrer");
    if (blob) {
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = `politika-${territory.id}-whatsapp.png`;
      link.click();
    }
    setNote("Abrí WhatsApp con el resultado y descargué la tarjeta.");
  }

  const score = mandateScore(game);
  return (
    <div className="whatsapp-share" data-testid="whatsapp-share">
      <article className="share-card-final" data-testid="tarjeta-cierre">
        <p className="kicker">Polítika: El Mando</p>
        <strong>{territory.name}</strong>
        <span>{score.total} / 1.000 · {score.rank}</span>
        <span>Aprobación {Math.round(game.indicators.aprobacion)}% · {game.mandateSpan === 4 ? "Mandato corto" : "Cuatrienio"}</span>
        <span>{score.total >= 700 ? "El año se movió y la plaza lo vio." : score.total >= 520 ? "Quedó a mitad de camino. El cierre no perdona lo que faltó." : "El cierre pesa. Esta tarjeta no esconde lo que no se hizo."}</span>
        <em>¿Tú lo harías mejor?</em>
      </article>
      <button className="primary" onClick={() => void share()}>Compartir por WhatsApp</button>
      {note && <p className="fine">{note}</p>}
    </div>
  );
}
