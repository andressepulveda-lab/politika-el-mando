import { clamp } from "../format";
import type { GameState, Territory } from "../types";

export type FirstPick = "escuchar" | "obra" | "aplazar";

export const FIRST_CHOICES: { id: FirstPick; label: string; hint: string }[] = [
  { id: "escuchar", label: "Salir a la plaza y escuchar", hint: "La gente ve que el despacho abre la puerta. Sube la aprobación." },
  { id: "obra", label: "Mandar la cuadrilla a la vía", hint: "Se gasta caja hoy y la vía mejora un poco." },
  { id: "aplazar", label: "Decir que eso se ve el otro mes", hint: "No cuesta plata. La confianza baja." },
];

function factLine(t: Territory) {
  const irca = t.facts.irca;
  if (irca?.value != null && irca.status !== "faltante") {
    const nivel = irca.nivel ? `, ${irca.nivel}` : "";
    const year = irca.year ? ` ${irca.year}` : "";
    return `Agua: IRCA ${irca.value.toLocaleString("es-CO")}${nivel} (INS${year}).`;
  }
  const mdm = t.facts.mdm;
  if (mdm?.value != null && mdm.status !== "faltante") {
    const grupo = mdm.grupo ? `, grupo ${mdm.grupo}` : "";
    const year = mdm.year ? ` ${mdm.year}` : "";
    return `Desempeño municipal ${mdm.value}${grupo} (DNP${year}).`;
  }
  const pop = t.facts.population;
  if (pop?.value != null && pop.status !== "faltante") {
    const year = pop.year ? ` ${pop.year}` : "";
    return `Población ${Math.round(pop.value).toLocaleString("es-CO")} (DANE${year}).`;
  }
  return "La ficha de este territorio no trae un indicador oficial para el arranque.";
}

export function firstDecisionCopy(t: Territory) {
  if (t.kind === "nacion") {
    return {
      title: "Primera decisión",
      body: "Hay una fila de reclamos en la puerta. Decide ahora.",
    };
  }
  if (t.kind === "departamento") {
    return {
      title: "Primera decisión",
      body: `En ${t.name}. ${factLine(t)} Decide ahora qué se atiende primero.`,
    };
  }
  const pdet = t.pdet ? " Es municipio PDET." : "";
  return {
    title: "Primera decisión",
    body: `En ${t.name}, ${t.departmentName}. ${factLine(t)}${pdet} Decide ahora qué se atiende primero.`,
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
