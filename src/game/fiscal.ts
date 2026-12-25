import type { GameState } from "../types";

/** Meta de juego para el déficit de la Nación. No es una cifra oficial del catálogo. */
export const REGLA_META = 5.1;
/** Arranque de juego del déficit (% PIB), etiquetado como estimado. */
export const REGLA_START = 4.5;

export function deficitOf(state: Pick<GameState, "fiscalDeficit">) {
  return state.fiscalDeficit ?? REGLA_START;
}

export function fiscalRatio(state: Pick<GameState, "operatingSpend" | "icld">) {
  return (state.operatingSpend / Math.max(1, state.icld)) * 100;
}

export function fiscalOver(state: GameState) {
  if (state.kind === "nacion") return deficitOf(state) > REGLA_META;
  return fiscalRatio(state) > state.operatingCap;
}

export function fiscalLabel(state: GameState) {
  if (state.kind === "nacion") return `${deficitOf(state).toFixed(1)}% PIB`;
  return `${fiscalRatio(state).toFixed(1)}%`;
}
