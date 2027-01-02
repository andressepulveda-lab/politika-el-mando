import { clamp } from "../format";
import type { GameState, Territory } from "../types";

export type ComebackPick = "barrios" | "concejo" | "seguir";

export function applyComeback(state: GameState, t: Territory, pick: ComebackPick): GameState {
  const next = structuredClone(state);
  if (!next.comebackOffer || next.comebackUsed) return next;
  next.comebackOffer = false;
  next.comebackUsed = true;
  if (pick === "seguir") {
    next.comebackWon = false;
    next.log.unshift(`Dejaste pasar la remontada en ${t.name}. El mandato sigue, pero la caída no se corrige sola.`);
    return next;
  }
  next.comebackWon = true;
  next.politicalCapital = (next.politicalCapital ?? 0) + 1;
  if (pick === "barrios") {
    for (const key of Object.keys(next.groups) as (keyof typeof next.groups)[]) {
      next.groups[key] = clamp(next.groups[key] + 8);
    }
    next.indicators.aprobacion = clamp(next.indicators.aprobacion + 10);
    next.indicators.confianza = clamp(next.indicators.confianza + 6);
    const cost = Math.round(next.annualIncome * 0.012);
    next.treasury -= cost;
    next.log.unshift(`Remontada en ${t.name}: recorriste barrios y cumpliste un arreglo visible. La aprobación puede volver a subir. +1 Capital Político.`);
  } else {
    next.relations.concejo = clamp((next.relations.concejo ?? 50) + 14);
    next.politicalCapital = (next.politicalCapital ?? 0) + 2;
    next.indicators.aprobacion = clamp(next.indicators.aprobacion + 6);
    for (const key of Object.keys(next.groups) as (keyof typeof next.groups)[]) {
      next.groups[key] = clamp(next.groups[key] + 4);
    }
    next.log.unshift(`Remontada en ${t.name}: pactaste con el ${t.kind === "nacion" ? "Congreso" : "concejo"} una agenda corta y verificable. +1 Capital Político.`);
  }
  return next;
}
