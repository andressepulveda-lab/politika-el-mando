import { useEffect, useRef, useState } from "react";
import type { GameState } from "../types";

const FAIL = /no hay caja|no se puede|rechaz|perdió|se cayó|faltan|bloque/i;

export function AtascoAyuda({
  game,
  hint,
  onHelp,
  onGame,
}: {
  game: GameState;
  hint: string;
  onHelp: () => void;
  onGame: (game: GameState) => void;
}) {
  const [show, setShow] = useState(false);
  const [offerHelp, setOfferHelp] = useState(false);
  const fails = useRef(0);
  const clicks = useRef<{ label: string; n: number; at: number }>({ label: "", n: 0, at: 0 });
  const lastLog = useRef(game.log[0] ?? "");

  useEffect(() => {
    const line = game.log[0] ?? "";
    if (line && line !== lastLog.current && FAIL.test(line)) fails.current += 1;
    else if (line && line !== lastLog.current) fails.current = 0;
    lastLog.current = line;
    if (fails.current >= 3) setShow(true);
  }, [game.log]);

  useEffect(() => {
    let timer = window.setTimeout(() => setShow(true), 20_000);
    const bump = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setShow(true), 20_000);
    };
    const onClick = (event: MouseEvent) => {
      bump();
      const target = event.target as HTMLElement | null;
      const button = target?.closest("button");
      if (!button) return;
      const label = (button.textContent || "").trim();
      const now = Date.now();
      if (label && label === clicks.current.label && now - clicks.current.at < 8000) clicks.current.n += 1;
      else clicks.current = { label, n: 1, at: now };
      clicks.current.at = now;
      if (clicks.current.n >= 4) setShow(true);
    };
    window.addEventListener("pointerdown", bump);
    window.addEventListener("keydown", bump);
    window.addEventListener("click", onClick);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("pointerdown", bump);
      window.removeEventListener("keydown", bump);
      window.removeEventListener("click", onClick);
    };
  }, [game.quarter, game.phase]);

  useEffect(() => {
    if (!show) {
      setOfferHelp(false);
      return;
    }
    const timer = window.setTimeout(() => setOfferHelp(true), 12_000);
    return () => window.clearTimeout(timer);
  }, [show]);

  if (!show || game.phase === "fin") return null;

  return (
    <aside className="atasco-ayuda" data-testid="atasco-ayuda" role="status">
      <p className="kicker">Pista</p>
      <strong>{hint}</strong>
      <p>La pista señala el siguiente paso. La decisión sigue siendo tuya.</p>
      <div className="choice-row">
        <button type="button" className="primary" onClick={onHelp}>Ir al paso</button>
        {offerHelp && !game.ayudaUsada && (
          <button
            type="button"
            data-testid="atasco-ayuda-gratis"
            onClick={() => {
              const next = structuredClone(game);
              next.ayudaUsada = true;
              next.politicalCapital = (next.politicalCapital ?? 0) + 1;
              next.log.unshift("Ayuda de una vez: +1 Capital Político. El problema sigue abierto.");
              onGame(next);
              onHelp();
              setShow(false);
            }}
          >
            Ayuda gratis, una sola vez
          </button>
        )}
        <button type="button" className="ghost" onClick={() => setShow(false)}>Seguir solo</button>
      </div>
    </aside>
  );
}
