import { clamp, cop } from "../format";
import type { CabinetState, GameState, IndicatorId, Territory } from "../types";
import type { EntidadItem, SecretariaItem } from "./secretarias";
import { noteQuarterWork } from "./quarter";

export const AREA_IMPACT: Record<string, string> = {
  salud: "+4% Salud",
  educacion: "+4% Educación",
  infraestructura_obras: "+4% Vías",
  movilidad_transito: "+3% Vías",
  hacienda_finanzas: "+4% Finanzas",
  gobierno_seguridad: "+4% Seguridad",
  ambiente_agro: "+4% Ambiente",
  planeacion_territorio: "+3% Equidad",
  desarrollo_social_mujer: "+3% Equidad",
  cultura_deporte_turismo: "+3% Confianza",
  desarrollo_economico: "+4% Empleo",
  juridica_general: "+3% Transparencia",
  tic_innovacion: "+3% Transparencia",
};

const AREA_EFFECT: Record<string, Partial<Record<IndicatorId, number>>> = {
  salud: { salud: 4 },
  educacion: { educacion: 4 },
  infraestructura_obras: { vias: 4 },
  movilidad_transito: { vias: 3, empleo: 1 },
  hacienda_finanzas: { finanzas: 4 },
  gobierno_seguridad: { seguridad: 4 },
  ambiente_agro: { ambiente: 4 },
  planeacion_territorio: { equidad: 3 },
  desarrollo_social_mujer: { equidad: 3, confianza: 2 },
  cultura_deporte_turismo: { confianza: 3 },
  desarrollo_economico: { empleo: 4 },
  juridica_general: { transparencia: 3 },
  tic_innovacion: { transparencia: 3 },
};

export function createCabinet(): CabinetState {
  return { spent: 0, mandates: [], actions: [], report: [], note: null };
}

export function cabinetCost(t: Territory, kind: "mandato" | "capital" | "auditoria" | "cobertura") {
  const income = t.facts.oec?.ingresosTotales ?? t.facts.pgn?.total ?? 12_000_000_000;
  const share = kind === "auditoria" ? 0.0015 : kind === "mandato" ? 0.003 : kind === "cobertura" ? 0.0025 : 0.004;
  return Math.max(25_000_000, Math.round(income * share));
}

function bump(state: GameState, effect: Partial<Record<IndicatorId, number>>, scale = 1) {
  for (const [key, delta] of Object.entries(effect)) {
    const id = key as IndicatorId;
    if (id in state.indicators) state.indicators[id] = clamp(state.indicators[id] + (delta ?? 0) * scale);
  }
}

function pay(state: GameState, cost: number, label: string) {
  const cabinet = state.cabinet ?? createCabinet();
  state.cabinet = cabinet;
  if (state.treasury < cost) {
    cabinet.note = `No hay caja suficiente para ${label}.`;
    return false;
  }
  state.treasury -= cost;
  cabinet.spent += cost;
  return true;
}

export function mandateSecretaria(state: GameState, t: Territory, secretaria: SecretariaItem): GameState {
  const next = structuredClone(state);
  const cabinet = next.cabinet ?? createCabinet();
  next.cabinet = cabinet;
  if (cabinet.mandates.some((item) => item.name === secretaria.nombre && item.quarter === next.quarter)) {
    cabinet.note = `${secretaria.nombre} ya tiene mandato prioritario este trimestre.`;
    return next;
  }
  const cost = cabinetCost(t, "mandato");
  if (!pay(next, cost, `reforzar ${secretaria.nombre}`)) return next;
  cabinet.mandates.push({ name: secretaria.nombre, area: secretaria.area, cost, quarter: next.quarter });
  bump(next, AREA_EFFECT[secretaria.area] ?? { confianza: 2 });
  noteQuarterWork(next, "refuerzo");
  cabinet.note = `Mandato prioritario a ${secretaria.nombre}. El refuerzo ya mueve el área y queda en el presupuesto del trimestre.`;
  cabinet.report.unshift(cabinet.note);
  next.log.unshift(cabinet.note);
  next.headlines = touch(next, `${t.name} refuerza ${secretaria.nombre}.`, 52);
  return next;
}

export function manageEntidad(
  state: GameState,
  t: Territory,
  entidad: EntidadItem,
  action: "capital" | "auditoria" | "cobertura",
): GameState {
  const next = structuredClone(state);
  const cabinet = next.cabinet ?? createCabinet();
  next.cabinet = cabinet;
  if (cabinet.actions.some((item) => item.entity === entidad.nombre && item.quarter === next.quarter)) {
    cabinet.note = `${entidad.nombre} ya recibió una decisión este trimestre.`;
    return next;
  }
  const cost = cabinetCost(t, action);
  const verb = action === "capital" ? "inyectar capital y modernizar" : action === "auditoria" ? "auditar la gestión" : "priorizar cobertura";
  if (!pay(next, cost, `${verb} ${entidad.nombre}`)) return next;
  cabinet.actions.push({ entity: entidad.nombre, kind: entidad.tipo, action, cost, quarter: next.quarter });
  applyEntity(next, entidad, action);
  cabinet.note = `${entidad.nombre}: ${verb}. El efecto ya se ve en los indicadores del área.`;
  cabinet.report.unshift(cabinet.note);
  next.log.unshift(cabinet.note);
  next.headlines = touch(next, `${t.name} decide ${verb} en ${entidad.nombre}.`, 54);
  return next;
}

function applyEntity(state: GameState, entidad: EntidadItem, action: "capital" | "auditoria" | "cobertura") {
  if (action === "auditoria") {
    state.indicators.transparencia = clamp(state.indicators.transparencia + 4);
    state.indicators.confianza = clamp(state.indicators.confianza + 1);
    return;
  }
  if (entidad.tipo === "esp_servicios") {
    state.indicators.agua = clamp(state.indicators.agua + (action === "cobertura" ? 4 : 3));
    state.indicators.finanzas = clamp(state.indicators.finanzas + (action === "capital" ? 2 : 0));
    if (state.utilities) {
      state.utilities.espHealth = clamp(state.utilities.espHealth + (action === "capital" ? 6 : 3));
      state.utilities.continuity = clamp(state.utilities.continuity + (action === "cobertura" ? 3 : 1), 55, 99);
      state.utilities.irca = clamp(state.utilities.irca - (action === "cobertura" ? 1.2 : 0.4), 0, 80);
    }
    return;
  }
  if (entidad.tipo === "ese_salud") {
    state.indicators.salud = clamp(state.indicators.salud + (action === "cobertura" ? 4 : 3));
    return;
  }
  if (entidad.tipo === "transporte_movilidad") {
    state.indicators.vias = clamp(state.indicators.vias + 3);
    state.indicators.empleo = clamp(state.indicators.empleo + 1);
    return;
  }
  if (entidad.tipo === "vivienda_desarrollo") {
    state.indicators.equidad = clamp(state.indicators.equidad + 3);
    state.indicators.empleo = clamp(state.indicators.empleo + 1);
    return;
  }
  if (entidad.tipo === "instituto_deporte_cultura") {
    state.indicators.confianza = clamp(state.indicators.confianza + 3);
    state.groups.jovenes = clamp(state.groups.jovenes + 3);
    return;
  }
  state.indicators.confianza = clamp(state.indicators.confianza + 2);
  state.indicators.finanzas = clamp(state.indicators.finanzas + (action === "capital" ? 1 : 0));
}

export function tickCabinet(state: GameState) {
  const cabinet = state.cabinet ?? createCabinet();
  state.cabinet = cabinet;
  const mandates = cabinet.mandates.filter((item) => item.quarter === state.quarter);
  const actions = cabinet.actions.filter((item) => item.quarter === state.quarter);
  for (const mandate of mandates) bump(state, AREA_EFFECT[mandate.area] ?? { confianza: 1 }, 0.5);
  if (mandates.length || actions.length) {
    const secretarias = mandates.length === 1 ? "1 secretaría" : `${mandates.length} secretarías`;
    const entidades = actions.length === 1 ? "1 entidad gestionada" : `${actions.length} entidades gestionadas`;
    const line = `Reporte del trimestre: ${secretarias} con mandato prioritario y ${entidades}, por ${cop(cabinet.spent)}.`;
    cabinet.report.unshift(line);
    state.log.unshift(line);
  }
}

function touch(state: GameState, text: string, heat: number) {
  const rest = state.headlines.filter((item) => item.id !== "gab");
  return [{ id: "gab", outlet: "Radar de gabinete", text, heat, fake: false }, ...rest].slice(0, 4);
}
