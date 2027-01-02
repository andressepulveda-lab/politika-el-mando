import { clamp } from "../format";
import type { GameState, Territory } from "../types";

export type FirstPick = "escuchar" | "obra" | "aplazar";

export const FIRST_CHOICES: { id: FirstPick; label: string; hint: string }[] = [
  { id: "escuchar", label: "Salir a la plaza y escuchar", hint: "La gente ve que el despacho abre la puerta. Sube la aprobación." },
  { id: "obra", label: "Mandar la cuadrilla a la vía", hint: "Se gasta caja hoy y la vía mejora un poco." },
  { id: "aplazar", label: "Decir que eso se ve el otro mes", hint: "No cuesta plata. La confianza baja." },
];

export function waterAtRisk(t: Territory) {
  const irca = t.facts.irca;
  if (!irca || irca.value == null || irca.status === "faltante") return false;
  const nivel = (irca.nivel ?? "").toLocaleLowerCase("es");
  if (nivel.includes("sin riesgo")) return false;
  return nivel.includes("riesgo") || nivel.includes("inviable");
}

export function firstChoices(t: Territory): { id: FirstPick; label: string; hint: string }[] {
  if (t.kind === "nacion") {
    return [
      { id: "escuchar", label: "Recibir a los gobernadores", hint: "Las regiones ven que la Presidencia abre la puerta. Sube la aprobación." },
      { id: "obra", label: "Mover una vía nacional", hint: "Se gasta caja hoy y la vía mejora un poco." },
      { id: "aplazar", label: "Decir que eso se ve el otro mes", hint: "No cuesta plata. La confianza baja." },
    ];
  }
  if (t.kind === "departamento") {
    return [
      { id: "escuchar", label: "Recibir a los alcaldes", hint: "Los municipios ven que la Gobernación abre la puerta. Sube la aprobación." },
      { id: "obra", label: "Mandar maquinaria a la vía", hint: "Se gasta caja hoy y la vía mejora un poco." },
      { id: "aplazar", label: "Decir que eso se ve el otro mes", hint: "No cuesta plata. La confianza baja." },
    ];
  }
  if (waterAtRisk(t)) {
    return [
      { id: "escuchar", label: "Salir a escuchar el reclamo del agua", hint: "La gente ve que el despacho abre la puerta. Sube la aprobación." },
      { id: "obra", label: "Mandar carrotanque y cuadrilla al agua", hint: "Se gasta caja hoy y el agua mejora un poco. No reemplaza el acueducto." },
      { id: "aplazar", label: "Decir que el agua se ve el otro mes", hint: "No cuesta plata. La confianza baja." },
    ];
  }
  return FIRST_CHOICES;
}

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
  const focus = waterAtRisk(t)
    ? "El IRCA de la ficha marca riesgo. La primera decisión puede atender ese dato."
    : "El dato de la ficha queda a la vista. La primera decisión es el gesto de arranque, no un parte nuevo.";
  return {
    title: "Primera decisión",
    body: `En ${t.name}, ${t.departmentName}. ${factLine(t)}${pdet} ${focus} Decide ahora qué se atiende primero.`,
  };
}

export function applyFirstDecision(state: GameState, pick: FirstPick, territory?: Territory): GameState {
  const next = structuredClone(state);
  if (next.tutorialDone) return next;
  next.tutorialDone = true;
  const kind = territory?.kind ?? "municipio";
  if (pick === "escuchar") {
    for (const key of Object.keys(next.groups) as (keyof typeof next.groups)[]) {
      next.groups[key] = clamp(next.groups[key] + 3);
    }
    next.indicators.aprobacion = clamp(next.indicators.aprobacion + 4);
    next.indicators.confianza = clamp(next.indicators.confianza + 3);
    next.log.unshift(kind === "nacion"
      ? "Primera decisión: recibiste a los gobernadores. Las regiones responden."
      : kind === "departamento"
        ? "Primera decisión: recibiste a los alcaldes. Los municipios responden."
        : "Primera decisión: saliste a escuchar. La plaza responde.");
  } else if (pick === "obra") {
    const cost = Math.round(Math.max(8_000_000, next.annualIncome * 0.004));
    next.treasury -= cost;
    next.quarterWorks = (next.quarterWorks ?? 0) + cost;
    const water = Boolean(territory && kind === "municipio" && waterAtRisk(territory));
    if (water) next.indicators.agua = clamp(next.indicators.agua + 4);
    else next.indicators.vias = clamp(next.indicators.vias + 4);
    next.indicators.aprobacion = clamp(next.indicators.aprobacion + 2);
    next.log.unshift(water
      ? "Primera decisión: llegó el carrotanque. La caja bajó y el agua se atiende hoy. El IRCA oficial no cambia con este gesto."
      : kind === "municipio"
        ? "Primera decisión: la cuadrilla tapó el hueco. La caja bajó y la vía se nota."
        : "Primera decisión: la vía recibió obra. La caja bajó y el paso se nota.");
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
