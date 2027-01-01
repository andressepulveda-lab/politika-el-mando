import { useState } from "react";
import { mandateScore } from "../game/score";
import type { GameState, Territory } from "../types";

function playUrl() {
  if (typeof window === "undefined") return "";
  return `${window.location.origin}${window.location.pathname}`.replace(/\/$/, "") || window.location.origin;
}

function verdict(score: number) {
  if (score >= 700) return "La plaza lo notó. ¿Te atreves a superarlo?";
  if (score >= 520) return "Quedó pelea. El próximo mandato puede dar vuelta el marcador.";
  return "Este cierre se puede remontar. ¿Tú lo intentas?";
}

export function resultShareText(game: GameState, territory: Territory) {
  const score = mandateScore(game);
  const span = game.mandateSpan === 4 ? "mandato corto" : "cuatrienio";
  const url = playUrl();
  return `Cerré ${territory.name} en Polítika: El Mando (${span}). ${score.total}/1.000 · ${score.rank}. Aprobación ${Math.round(game.indicators.aprobacion)}%. ${verdict(score.total)}${url ? ` ${url}` : ""}`;
}

export function WhatsAppShare({ game, territory }: { game: GameState; territory: Territory }) {
  const [note, setNote] = useState("");
  const text = resultShareText(game, territory);
  const score = mandateScore(game);
  const line = verdict(score.total);

  async function share() {
    const canvas = document.createElement("canvas");
    canvas.width = 900;
    canvas.height = 1200;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.fillStyle = "#0b1220";
      ctx.fillRect(0, 0, 900, 1200);
      ctx.fillStyle = "#EAB308";
      ctx.fillRect(0, 0, 900, 22);
      ctx.fillRect(0, 1178, 900, 22);
      ctx.fillStyle = "#EAB308";
      ctx.font = "28px sans-serif";
      ctx.fillText("POLÍTIKA: EL MANDO", 64, 110);
      ctx.fillStyle = "#f8fafc";
      ctx.font = "64px serif";
      ctx.fillText(territory.name, 64, 200);
      ctx.fillStyle = "#94a3b8";
      ctx.font = "28px sans-serif";
      ctx.fillText(game.mandateSpan === 4 ? "Mandato corto · 4 trimestres" : "Cuatrienio", 64, 250);
      ctx.fillStyle = "#EAB308";
      ctx.font = "92px sans-serif";
      ctx.fillText(String(score.total), 64, 380);
      ctx.fillStyle = "#f8fafc";
      ctx.font = "32px sans-serif";
      ctx.fillText("/ 1.000", 64, 430);
      ctx.font = "36px sans-serif";
      ctx.fillText(score.rank, 64, 500);
      ctx.fillText(`Aprobación ${Math.round(game.indicators.aprobacion)}%`, 64, 560);
      ctx.fillStyle = "#e2e8f0";
      ctx.font = "30px sans-serif";
      wrapText(ctx, line, 64, 660, 760, 40);
      ctx.fillStyle = "#EAB308";
      ctx.font = "34px sans-serif";
      ctx.fillText("¿Tú lo harías mejor?", 64, 820);
      const url = playUrl();
      if (url) {
        ctx.fillStyle = "#cbd5e1";
        ctx.font = "22px sans-serif";
        wrapText(ctx, url, 64, 900, 760, 30);
      }
    }
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
    const file = blob ? new File([blob], `politika-${territory.id}.png`, { type: "image/png" }) : null;
    try {
      if (file && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ text, files: [file], title: "Polítika: El Mando" });
        setNote("Tarjeta lista para mandar.");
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
    setNote("Abrí WhatsApp con el reto y la tarjeta.");
  }

  return (
    <div className="whatsapp-share" data-testid="whatsapp-share">
      <article className="share-card-final" data-testid="tarjeta-cierre">
        <p className="kicker">Polítika: El Mando</p>
        <strong>{territory.name}</strong>
        <span className="share-score">{score.total} / 1.000</span>
        <span>{score.rank} · Aprobación {Math.round(game.indicators.aprobacion)}%</span>
        <span>{game.mandateSpan === 4 ? "Mandato corto" : "Cuatrienio"}</span>
        <span>{line}</span>
        <em>¿Tú lo harías mejor? Mándasela a alguien.</em>
      </article>
      <button className="primary" onClick={() => void share()}>Mandar el reto por WhatsApp</button>
      {note && <p className="fine">{note}</p>}
    </div>
  );
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, maxWidth: number, lineHeight: number) {
  const words = text.split(" ");
  let line = "";
  let top = y;
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width > maxWidth && line) {
      ctx.fillText(line, x, top);
      line = word;
      top += lineHeight;
    } else {
      line = next;
    }
  }
  if (line) ctx.fillText(line, x, top);
}
