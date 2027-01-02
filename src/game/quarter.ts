import type { GameState } from "../types";

/** Una obra o un refuerzo del trimestre cuenta para Gabinete/Obras y, si el turno ya pedía obra, pasa a medios. */
export function noteQuarterWork(state: GameState, kind: "obra" | "refuerzo") {
  state.quarterFlags = state.quarterFlags ?? { audiences: 0, mandated: false, licensed: false, mediaDatos: false };
  if (kind === "obra") state.quarterFlags.licensed = true;
  else state.quarterFlags.mandated = true;
  if (state.phase === "obra") state.phase = "medios";
}
