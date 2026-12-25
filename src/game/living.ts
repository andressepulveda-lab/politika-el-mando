import { clamp, cop } from "../format";
import type { GameState, LivingBuildingId, LivingHarvest, LivingPlot, LivingTown, Territory } from "../types";

export const LIVING_COLS = 6;
export const LIVING_ROWS = 5;

export interface LivingSpec {
  id: LivingBuildingId;
  icon: string;
  names: [string, string, string];
  share: number;
  harvest: LivingHarvest;
  harvestIcon: string;
}

export const LIVING_BUILDINGS: LivingSpec[] = [
  { id: "salud", icon: "🏥", names: ["Puesto de Salud", "Hospital", "Clínica Regional"], share: 0.012, harvest: "salud", harvestIcon: "❤️" },
  { id: "colegio", icon: "🏫", names: ["Colegio Público", "Megacolegio", "Campus Universitario"], share: 0.014, harvest: "educacion", harvestIcon: "📘" },
  { id: "agua", icon: "💧", names: ["Planta de Agua", "Acueducto Moderno", "Planta Inteligente"], share: 0.016, harvest: "agua", harvestIcon: "💧" },
  { id: "via", icon: "🛣️", names: ["Vía / Placa Huella", "Doble Calzada", "Corredor Logístico"], share: 0.01, harvest: "vias", harvestIcon: "🛣️" },
  { id: "cai", icon: "🚔", names: ["CAI / Estación", "Comando Operativo", "Centro C4"], share: 0.008, harvest: "orden", harvestIcon: "🛡️" },
  { id: "mercado", icon: "🏪", names: ["Plaza de Mercado", "Central de Abastos", "Centro Agroindustrial"], share: 0.009, harvest: "caja", harvestIcon: "💰" },
  { id: "solar", icon: "☀️", names: ["Parque Solar", "Granja Fotovoltaica", "Hub Energético"], share: 0.011, harvest: "ambiente", harvestIcon: "☀️" },
  { id: "parque", icon: "⚽", names: ["Parque / Polideportivo", "Unidad Deportiva", "Estadio Municipal"], share: 0.007, harvest: "aprobacion", harvestIcon: "❤️" },
];

const ROLE_PLAN: LivingPlot["role"][][] = [
  ["nature", "build", "build", "build", "build", "nature"],
  ["home", "build", "build", "build", "build", "home"],
  ["river", "build", "plaza", "sede", "build", "home"],
  ["home", "build", "build", "build", "build", "nature"],
  ["river", "nature", "build", "build", "home", "nature"],
];

export function specOf(id: LivingBuildingId) {
  return LIVING_BUILDINGS.find((item) => item.id === id)!;
}

export function buildingCost(state: GameState, id: LivingBuildingId, level = 1) {
  const spec = specOf(id);
  return Math.round(state.annualIncome * spec.share * (level === 1 ? 1 : 0.72 * level));
}

export function townLevelLabel(kind: Territory["kind"], level: number) {
  if (kind === "nacion") {
    return ["", "Nivel 1: República en obra", "Nivel 2: País en marcha", "Nivel 3: Nación intermedia", "Nivel 4: Potencia territorial"][level];
  }
  if (kind === "departamento") {
    return ["", "Nivel 1: Provincia rural", "Nivel 2: Departamento en marcha", "Nivel 3: Región intermedia", "Nivel 4: Polo regional"][level];
  }
  return ["", "Nivel 1: Cabecera Rural", "Nivel 2: Municipio en Marcha", "Nivel 3: Ciudad Intermedia", "Nivel 4: Polo de Desarrollo"][level];
}

export function seatLabel(kind: Territory["kind"]) {
  if (kind === "nacion") return "Casa de Nariño";
  if (kind === "departamento") return "Gobernación";
  return "Alcaldía";
}

export function createLiving(t: Territory): LivingTown {
  const plots: LivingPlot[] = [];
  for (let row = 0; row < LIVING_ROWS; row += 1) {
    for (let col = 0; col < LIVING_COLS; col += 1) {
      const role = ROLE_PLAN[row][col];
      plots.push({
        id: `${col}-${row}`,
        col,
        row,
        role,
        building: null,
        level: 0,
        targetLevel: 0,
        stage: "empty",
        progress: 0,
        quartersLeft: 0,
        harvestReady: false,
        growth: role === "home" ? 1 : role === "nature" ? 1 : 0,
      });
    }
  }
  void t;
  return { plots, level: 1, grown: 1 };
}

export function ensureLiving(state: GameState, t: Territory) {
  if (!state.living?.plots?.length) state.living = createLiving(t);
  state.living.level = computeTownLevel(state);
}

export function harvestReadyCount(state: GameState) {
  return state.living?.plots.filter((plot) => plot.harvestReady && plot.stage === "lista").length ?? 0;
}

export function buildLiving(state: GameState, t: Territory, plotId: string, building: LivingBuildingId): GameState {
  const next = structuredClone(state);
  ensureLiving(next, t);
  const plot = next.living!.plots.find((item) => item.id === plotId);
  if (!plot || plot.role !== "build" || plot.stage !== "empty") return next;
  const cost = buildingCost(next, building, 1);
  if (next.treasury < cost) {
    next.log.unshift(`No hay caja para ${specOf(building).names[0]}. Cuesta ${cop(cost)}.`);
    return next;
  }
  next.treasury -= cost;
  plot.building = building;
  plot.level = 0;
  plot.targetLevel = 1;
  plot.stage = "obra";
  plot.progress = 18;
  plot.quartersLeft = 1;
  plot.harvestReady = false;
  next.log.unshift(`Arranca ${specOf(building).names[0]} en una parcela de ${t.name} por ${cop(cost)}.`);
  next.living!.level = computeTownLevel(next);
  return next;
}

export function upgradeLiving(state: GameState, t: Territory, plotId: string): GameState {
  const next = structuredClone(state);
  ensureLiving(next, t);
  const plot = next.living!.plots.find((item) => item.id === plotId);
  if (!plot || plot.stage !== "lista" || !plot.building || plot.level >= 3) return next;
  const nextLevel = plot.level + 1;
  const cost = buildingCost(next, plot.building, nextLevel);
  if (next.treasury < cost) {
    next.log.unshift(`No hay caja para mejorar a ${specOf(plot.building).names[nextLevel - 1]}.`);
    return next;
  }
  next.treasury -= cost;
  plot.stage = "obra";
  plot.targetLevel = nextLevel;
  plot.progress = 22;
  plot.quartersLeft = 1;
  plot.harvestReady = false;
  next.log.unshift(`Mejora en marcha: ${specOf(plot.building).names[nextLevel - 1]} en ${t.name}.`);
  return next;
}

export function harvestLiving(state: GameState, t: Territory, plotId: string | "all"): { state: GameState; note: string } {
  const next = structuredClone(state);
  ensureLiving(next, t);
  const targets = next.living!.plots.filter((plot) => plot.harvestReady && plot.stage === "lista" && plot.building && (plotId === "all" || plot.id === plotId));
  if (!targets.length) return { state: next, note: "" };
  const notes: string[] = [];
  for (const plot of targets) {
    notes.push(applyHarvest(next, plot));
    plot.harvestReady = false;
  }
  next.living!.level = computeTownLevel(next);
  const note = notes.join(" · ");
  next.log.unshift(`Cosecha del territorio: ${note}.`);
  return { state: next, note };
}

export function rescueLiving(state: GameState, t: Territory, plotId: string): GameState {
  const next = structuredClone(state);
  ensureLiving(next, t);
  const plot = next.living!.plots.find((item) => item.id === plotId);
  if (!plot || plot.stage !== "elefante") return next;
  const cost = Math.round(next.annualIncome * 0.004);
  if (next.treasury < cost) {
    next.log.unshift("No hay caja para rescatar el elefante blanco.");
    return next;
  }
  next.treasury -= cost;
  plot.stage = plot.building ? "lista" : "empty";
  plot.progress = plot.building ? 100 : 0;
  next.indicators.transparencia = clamp(next.indicators.transparencia + 4);
  next.indicators.confianza = clamp(next.indicators.confianza + 2);
  next.log.unshift(`Se rescató un elefante blanco en ${t.name} por ${cop(cost)}.`);
  return next;
}

export function tickLiving(state: GameState, t: Territory) {
  ensureLiving(state, t);
  const town = state.living!;
  for (const plot of town.plots) {
    if (plot.stage !== "obra") continue;
    plot.quartersLeft -= 1;
    plot.progress = clamp(plot.progress + 82, 0, 100);
    if (plot.quartersLeft <= 0 || plot.progress >= 100) {
      plot.stage = "lista";
      plot.level = Math.max(1, plot.targetLevel || 1);
      plot.progress = 100;
      plot.harvestReady = true;
      const name = plot.building ? specOf(plot.building).names[plot.level - 1] : "Obra";
      state.log.unshift(`${name} quedó listo en el Territorio Vivo de ${t.name}.`);
    }
  }
  for (const plot of town.plots) {
    if (plot.stage === "lista" && plot.building) plot.harvestReady = true;
  }
  growTown(state);
  maybeElephant(state);
  town.level = computeTownLevel(state);
}

function applyHarvest(state: GameState, plot: LivingPlot) {
  const spec = specOf(plot.building!);
  const level = Math.max(1, plot.level);
  if (spec.harvest === "caja") {
    const gain = Math.round(state.annualIncome * (plot.building === "mercado" ? 0.0022 : 0.0014) * level);
    state.treasury += gain;
    state.indicators.finanzas = clamp(state.indicators.finanzas + level);
    return `+${cop(gain)}`;
  }
  if (spec.harvest === "aprobacion") {
    state.indicators.aprobacion = clamp(state.indicators.aprobacion + level + 1);
    state.groups.jovenes = clamp(state.groups.jovenes + level);
    state.groups.hogares = clamp(state.groups.hogares + 1);
    return `+${level + 1}% Aprobación`;
  }
  if (spec.harvest === "agua") {
    state.indicators.agua = clamp(state.indicators.agua + level + 1);
    if (state.utilities) state.utilities.continuity = clamp((state.utilities.continuity ?? 70) + level);
    return `+${level + 1} Agua`;
  }
  if (spec.harvest === "orden") {
    state.indicators.seguridad = clamp(state.indicators.seguridad + level + 1);
    if (state.security) state.security.control = clamp((state.security.control ?? 50) + level);
    return `+${level + 1} Orden`;
  }
  if (spec.harvest === "salud") {
    state.indicators.salud = clamp(state.indicators.salud + level + 1);
    return `+${level + 1} Salud`;
  }
  if (spec.harvest === "educacion") {
    state.indicators.educacion = clamp(state.indicators.educacion + level + 1);
    return `+${level + 1} Educación`;
  }
  if (spec.harvest === "vias") {
    state.indicators.vias = clamp(state.indicators.vias + level + 1);
    return `+${level + 1} Vías`;
  }
  state.indicators.ambiente = clamp(state.indicators.ambiente + level + 1);
  const solar = Math.round(state.annualIncome * 0.0008 * level);
  state.treasury += solar;
  return `+${level + 1} Ambiente · +${cop(solar)}`;
}

function growTown(state: GameState) {
  const town = state.living!;
  const built = town.plots.filter((plot) => plot.stage === "lista").length;
  const services = (state.indicators.agua + state.indicators.salud + state.indicators.aprobacion) / 3;
  const target = services >= 62 && built >= 3 ? 3 : services >= 50 && built >= 1 ? 2 : 1;
  town.grown = target;
  for (const plot of town.plots) {
    if (plot.role === "home" || plot.role === "nature") plot.growth = target;
  }
}

function maybeElephant(state: GameState) {
  const town = state.living!;
  if (state.indicators.transparencia >= 42) {
    for (const plot of town.plots) {
      if (plot.stage === "elefante" && !plot.building) {
        plot.stage = "empty";
      }
    }
    return;
  }
  if (town.plots.some((plot) => plot.stage === "elefante")) return;
  const victim = town.plots.find((plot) => plot.role === "build" && plot.stage === "empty")
    ?? town.plots.find((plot) => plot.role === "nature");
  if (!victim) return;
  victim.stage = "elefante";
  state.log.unshift("Apareció un elefante blanco en el Territorio Vivo. Se puede rescatar con un clic.");
}

function computeTownLevel(state: GameState): 1 | 2 | 3 | 4 {
  const town = state.living;
  if (!town) return 1;
  const built = town.plots.filter((plot) => plot.building && plot.level >= 1 && plot.stage !== "obra").length;
  const upgrades = town.plots.reduce((sum, plot) => sum + Math.max(0, plot.level - 1), 0);
  if (built >= 6 && upgrades >= 2 && state.indicators.aprobacion >= 58) return 4;
  if (built >= 4 || (built >= 3 && upgrades >= 1)) return 3;
  if (built >= 2 || town.grown >= 2) return 2;
  return 1;
}
