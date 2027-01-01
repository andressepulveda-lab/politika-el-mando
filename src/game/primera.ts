import { clamp } from "../format";
import type { GameState, Territory } from "../types";

export type FirstPick = "escuchar" | "obra" | "aplazar";

export const FIRST_CHOICES: { id: FirstPick; label: string; hint: string }[] = [
  { id: "escuchar", label: "Salir a la plaza y escuchar", hint: "La gente ve que el despacho abre la puerta. Sube la aprobación." },
  { id: "obra", label: "Mandar la cuadrilla al hueco de la vía", hint: "Se gasta caja hoy y la vía mejora un poco." },
  { id: "aplazar", label: "Decir que eso se ve el otro mes", hint: "No cuesta plata. La confianza baja." },
];

export function firstDecisionCopy(t: Territory) {
  if (t.kind === "nacion") {
    return {
      title: "Primera decisión, antes del primer minuto",
      body: "En la puerta de la Casa de Nariño hay gobernadores, prensa y una fila de reclamos. El país no espera a que leas el manual.",
    };
  }
  if (t.kind === "departamento") {
    return {
      title: "Primera decisión, antes del primer minuto",
      body: `En ${t.name} un alcalde llama: la vía secundaria amaneció rota y el hospital pide insumos. Hay que decidir ya.`,
    };
  }
  return {
    title: "Primera decisión, antes del primer minuto",
    body: `En ${t.name} la plaza ya está llena. Un hueco en la vía principal y una fila en la alcaldía. Tú decides ahora, jugando.`,
  };
}

export function applyFirstDecision(state: GameState, pick: FirstPick): GameState {
  const next = structuredClone(state);
  if (next.tutorialDone) return next;
  next.tutorialDone = true;
  if (pick === "escuchar") {
    for (const key of Object.keys(next.groups) as (keyof typeof next.groups)[]) {
      next.groups[key] = clamp(next.groups[key] + 3);
    }
    next.indicators.aprobacion = clamp(next.indicators.aprobacion + 4);
    next.indicators.confianza = clamp(next.indicators.confianza + 3);
    next.log.unshift("Primera decisión: saliste a escuchar. La plaza responde.");
  } else if (pick === "obra") {
    const cost = Math.round(Math.max(8_000_000, next.annualIncome * 0.004));
    next.treasury -= cost;
    next.indicators.vias = clamp(next.indicators.vias + 4);
    next.indicators.aprobacion = clamp(next.indicators.aprobacion + 2);
    next.log.unshift("Primera decisión: la cuadrilla tapó el hueco. La caja bajó y la vía se nota.");
  } else {
    for (const key of Object.keys(next.groups) as (keyof typeof next.groups)[]) {
      next.groups[key] = clamp(next.groups[key] - 6);
    }
    next.indicators.confianza = clamp(next.indicators.confianza - 4);
    next.indicators.aprobacion = clamp(next.indicators.aprobacion - 3);
    next.log.unshift("Primera decisión: aplazaste el reclamo. La fila se fue molesta.");
  }
  return next;
}
