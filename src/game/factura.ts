import type { GameState } from "../types";

export interface FacturaMandato {
  invertido: number;
  perdidoParadas: number;
  costoCrisis: number;
  obrasParadas: number;
  crisis: number;
}

/** Costos de crisis y de obra parada: estimación del juego, no una cifra oficial. */
export function facturaMandato(game: GameState): FacturaMandato {
  const invertido = game.projects.reduce((sum, project) => sum + (project.cost || 0), 0);
  const paradas = (game.city?.works ?? []).filter((work) => work.stage === "parada");
  const perdidoParadas = paradas.reduce((sum, work) => {
    const project = game.projects.find((item) => item.id === work.projectId);
    return sum + Math.round((project?.cost ?? game.annualIncome * 0.01) * 0.35);
  }, 0);
  const alert = game.pueblo?.alert;
  const crisis = alert && !alert.open && alert.result ? 1 : 0;
  const golpe = alert?.hit.length ?? 0;
  const costoCrisis = crisis ? Math.round(game.annualIncome * (0.004 + golpe * 0.002)) : 0;
  return { invertido, perdidoParadas, costoCrisis, obrasParadas: paradas.length, crisis };
}
