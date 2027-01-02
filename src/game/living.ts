import { clamp, cop } from "../format";
import type { GameState, LivingBuildingId, LivingHarvest, LivingPlot, LivingTown, SoilClass, Territory } from "../types";
import { cachedPot, pointInMap, potIsStale, type MuniMap } from "./territorio";
import { chargeFund, fundFor, fundLabel, workCost } from "./hacienda";
import { PROJECTS } from "./content";
import { noteQuarterWork } from "./quarter";
import { noteBuilding } from "./enganche";
import type { Project, ProjectKind } from "../types";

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

const LIVING_PROJECT: Record<LivingBuildingId, ProjectKind> = {
  salud: "hospital",
  colegio: "colegio",
  agua: "acueducto",
  via: "placa",
  cai: "cai",
  mercado: "mercado",
  solar: "solar",
  parque: "parque",
};

export function buildingCost(state: GameState, id: LivingBuildingId, level = 1) {
  const base = workCost(state, LIVING_PROJECT[id]);
  return level === 1 ? base : Math.round(base * 0.72 * level);
}

export function livingProjectKind(id: LivingBuildingId): ProjectKind {
  return LIVING_PROJECT[id];
}

export function livingBuildCost(state: GameState, t: Territory, plot: LivingPlot, building: LivingBuildingId) {
  let cost = buildingCost(state, building, 1);
  const pot = cachedPot(t.id);
  const stale = t.kind === "municipio" && state.potReview?.status !== "aprobado" && Boolean(pot) && potIsStale(pot);
  if (plot.zone === "expansion") cost = Math.round(cost * (stale ? 1.22 : 1.12));
  return cost;
}

export function townLevelLabel(kind: Territory["kind"], level: number, population = 0) {
  if (kind === "nacion") {
    return ["", "Nivel 1: República en obra", "Nivel 2: País en marcha", "Nivel 3: Nación intermedia", "Nivel 4: Potencia territorial"][level];
  }
  if (kind === "departamento") {
    return ["", "Nivel 1: Provincia rural", "Nivel 2: Departamento en marcha", "Nivel 3: Región intermedia", "Nivel 4: Polo regional"][level];
  }
  if (population >= 100000) {
    return ["", "Nivel 1: Ciudad en obra", "Nivel 2: Ciudad en marcha", "Nivel 3: Ciudad intermedia", "Nivel 4: Polo de desarrollo"][level];
  }
  if (population >= 20000) {
    return ["", "Nivel 1: Municipio en obra", "Nivel 2: Municipio en marcha", "Nivel 3: Municipio intermedio", "Nivel 4: Polo de desarrollo"][level];
  }
  return ["", "Nivel 1: Cabecera rural", "Nivel 2: Municipio en marcha", "Nivel 3: Municipio con servicios", "Nivel 4: Polo rural"][level];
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
        zone: "rural",
      });
    }
  }
  const town: LivingTown = { plots, level: 1, grown: 1 };
  seedLivingZones(town, t);
  return town;
}

export function ensureLiving(state: GameState, t: Territory) {
  if (!state.living?.plots?.length) state.living = createLiving(t);
  for (const plot of state.living.plots) {
    plot.zone ??= "rural";
  }
  seedLivingZones(state.living, t);
  state.potReview ??= { status: "idle" };
  state.living.level = computeTownLevel(state);
}

export function seedLivingZones(town: LivingTown, t: Territory, areaKm2?: number, instrument?: string, map?: MuniMap) {
  if (town.zoneCustom || town.plots.some((plot) => plot.building)) return false;
  if (!map && town.zoneSeed) return false;
  const population = t.facts.population.value ?? 0;
  const legal = instrument || (population > 100000 ? "POT" : population >= 30000 ? "PBOT" : "EOT");
  const area = areaKm2 ?? map?.area_km2 ?? 0;
  const key = `${t.id}:${Math.round(area)}:${legal}:${population}:${map ? "dane" : "base"}`;
  if (town.zoneSeed === key) return map ? ensureProtectionAccess(town, map) : false;
  const rand = mulberry(hashKey(key));
  const urbanCore = legal === "POT" ? 0.36 : legal === "PBOT" ? 0.26 : 0.16;
  const expansionCore = legal === "POT" ? 0.62 : legal === "PBOT" ? 0.46 : 0.3;
  const protectBias = legal === "EOT" ? 0.46 : legal === "PBOT" ? 0.3 : 0.18;
  const areaBias = area > 400 ? 0.08 : area > 0 && area < 90 ? -0.04 : 0;
  const span = map ? Math.max(map.bbox[2] - map.bbox[0], map.bbox[3] - map.bbox[1], 0.0001) : 1;
  for (const plot of town.plots) {
    if (plot.role === "plaza" || plot.role === "sede") {
      plot.zone = "urbano";
      continue;
    }
    if (plot.role === "river") {
      plot.zone = "proteccion";
      continue;
    }
    const [lng, lat] = plotCenter(plot, map);
    const dist = map
      ? Math.hypot(lng - map.lng, lat - map.lat) / span
      : plot.row === 0 || plot.row === 4 || plot.col === 0 || plot.col === 5 ? 0.72 : 0.28;
    const roll = rand();
    const outer = dist > 0.46 || plot.role === "nature";
    if (plot.role === "nature" || (outer && roll < protectBias + areaBias)) plot.zone = "proteccion";
    else if (dist < urbanCore && roll < 0.86) plot.zone = "urbano";
    else if (dist < expansionCore && roll < 0.8) plot.zone = "expansion";
    else if (legal === "EOT" || dist > 0.52) plot.zone = roll < protectBias ? "proteccion" : "rural";
    else plot.zone = roll < 0.55 ? "expansion" : "rural";
  }
  town.zoneSeed = key;
  if (map) ensureProtectionAccess(town, map);
  return true;
}

export function ensureProtectionAccess(town: LivingTown, map: MuniMap) {
  if (town.zoneCustom || town.plots.some((plot) => plot.building)) return false;
  const inside = town.plots.filter((plot) => plot.role === "build" && pointInMap(...plotCenter(plot, map), map));
  if (!inside.length || inside.some((plot) => plot.zone === "proteccion")) return false;
  const pick = inside.find((plot) => plot.zone === "rural") ?? inside.find((plot) => plot.zone === "expansion") ?? inside[inside.length - 1];
  pick.zone = "proteccion";
  return true;
}

function plotCenter(plot: LivingPlot, map?: MuniMap): [number, number] {
  if (!map) return [plot.col, plot.row];
  const [minLng, minLat, maxLng, maxLat] = map.bbox;
  return [
    minLng + ((plot.col + 0.5) / LIVING_COLS) * (maxLng - minLng),
    maxLat - ((plot.row + 0.5) / LIVING_ROWS) * (maxLat - minLat),
  ];
}

export function sectorLabel(plot: LivingPlot, kind: Territory["kind"], plots: LivingPlot[] = []) {
  if (plot.role === "plaza") return "Centro urbano";
  if (plot.role === "sede") return kind === "nacion" ? "Casa de Nariño" : kind === "departamento" ? "Gobernación" : "Alcaldía";
  if (plot.role === "river") return "Ronda hídrica";
  if (plot.zone === "proteccion" && plot.role === "nature") {
    const first = plots.find((item) => item.zone === "proteccion" && item.role === "nature");
    if (!plots.length || first?.id === plot.id) return "Reserva";
    return null;
  }
  if (plot.zone === "proteccion" && plot.role === "build") {
    const first = plots.find((item) => item.zone === "proteccion" && item.role === "build");
    if (!plots.length || first?.id === plot.id) return "Reserva";
  }
  if (plot.zone === "expansion" && (plot.role === "home" || plot.role === "build")) {
    const first = plots.find((item) => item.zone === "expansion" && (item.role === "home" || item.role === "build"));
    if (plot.role === "home" || !plots.length || first?.id === plot.id) return "Corredor de expansión";
  }
  if (plot.zone === "rural" && plot.role === "build") {
    const first = plots.find((item) => item.zone === "rural" && item.role === "build");
    if (!plots.length || first?.id === plot.id) return "Vereda productiva";
  }
  return null;
}

function hashKey(value: string) {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i += 1) hash = Math.imul(hash ^ value.charCodeAt(i), 16777619);
  return hash >>> 0;
}

function mulberry(seed: number) {
  let state = seed || 1;
  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let next = Math.imul(state ^ (state >>> 15), 1 | state);
    next = (next + Math.imul(next ^ (next >>> 7), 61 | next)) ^ next;
    return ((next ^ (next >>> 14)) >>> 0) / 4294967296;
  };
}

export function allowedOn(zone: SoilClass, building: LivingBuildingId) {
  if (zone === "urbano") return ["salud", "colegio", "cai", "parque", "mercado", "agua"].includes(building);
  if (zone === "expansion") return true;
  if (zone === "rural") return ["via", "solar", "mercado", "agua", "cai"].includes(building);
  return false;
}

export function paintZone(state: GameState, t: Territory, plotId: string, zone: SoilClass): GameState {
  const next = structuredClone(state);
  ensureLiving(next, t);
  const plot = next.living!.plots.find((item) => item.id === plotId);
  if (!plot || plot.role === "plaza" || plot.role === "sede" || plot.role === "river") return next;
  if (plot.building && plot.stage !== "empty") {
    next.log.unshift("No se reclasifica un sector con obra en marcha o terminada.");
    return next;
  }
  if (zone === "expansion") {
    const pot = cachedPot(t.id);
    const stale = t.kind === "municipio" && next.potReview?.status !== "aprobado" && Boolean(pot) && potIsStale(pot);
    const base = next.potReview?.status === "aprobado" ? 0.0006 : 0.0012;
    const cost = Math.round(next.annualIncome * (stale ? base * 1.25 : base));
    if (next.treasury < cost) {
      next.log.unshift("La expansión urbana exige inversión previa en servicios públicos.");
      return next;
    }
    next.treasury -= cost;
    next.indicators.agua = Math.max(0, next.indicators.agua - 1);
  }
  if (zone === "proteccion") next.indicators.ambiente = Math.min(100, next.indicators.ambiente + 2);
  if (zone === "urbano") next.indicators.finanzas = Math.min(100, next.indicators.finanzas + 1);
  plot.zone = zone;
  next.living!.zoneCustom = true;
  const label = zone === "expansion" ? "expansión urbana" : zone === "proteccion" ? "protección ambiental" : zone === "urbano" ? "suelo urbano" : "suelo rural";
  next.log.unshift(`Sector reclasificado como ${label} según Ley 388.`);
  return next;
}

export function filePotReview(state: GameState, t: Territory): GameState {
  const next = structuredClone(state);
  ensureLiving(next, t);
  if (next.potReview?.status === "aprobado") {
    next.log.unshift("El instrumento de ordenamiento ya quedó actualizado en este mandato.");
    return next;
  }
  if (next.phase === "voto" && next.vote && !next.vote.done) {
    next.log.unshift("Hay una votación abierta en el hemiciclo. Ciérrela antes de radicar la revisión.");
    return next;
  }
  next.potReview = { status: "pending", returnPhase: next.phase === "voto" ? "briefing" : next.phase };
  const seats = t.kind === "nacion" ? 102 : t.seats;
  next.vote = {
    title: `Revisión del ${t.kind === "municipio" ? "POT / PBOT / EOT" : "ordenamiento territorial"}`,
    seats,
    results: Array.from({ length: seats }, () => "pend" as const),
    done: false,
    passed: null,
  };
  next.phase = "voto";
  next.log.unshift(`Se radicó ante ${t.kind === "nacion" ? "el Congreso" : t.kind === "departamento" ? "la Asamblea" : "el Concejo"} la revisión del instrumento de ordenamiento.`);
  return next;
}

export function settlePotVote(state: GameState, t: Territory) {
  if (state.potReview?.status !== "pending" || !state.vote?.done) return false;
  if (state.vote.passed) {
    state.potReview = { status: "aprobado", returnPhase: state.potReview.returnPhase };
    state.icld = Math.round(state.icld * 1.05);
    state.indicators.finanzas = Math.min(100, state.indicators.finanzas + 4);
    state.indicators.transparencia = Math.min(100, state.indicators.transparencia + 3);
    state.log.unshift(`El ${t.kind === "nacion" ? "Congreso" : t.kind === "departamento" ? "Asamblea" : "Concejo"} aprobó la revisión. El instrumento queda actualizado en tu mandato y mejora el recaudo predial.`);
  } else {
    state.potReview = { status: "rechazado", returnPhase: state.potReview.returnPhase };
    state.indicators.confianza = Math.max(0, state.indicators.confianza - 2);
    state.log.unshift("La revisión del ordenamiento no alcanzó mayoría. El instrumento sigue desactualizado.");
  }
  return true;
}

export function harvestReadyCount(state: GameState) {
  return state.living?.plots.filter((plot) => plot.harvestReady && plot.stage === "lista").length ?? 0;
}

export function buildLiving(state: GameState, t: Territory, plotId: string, building: LivingBuildingId, force = false): GameState {
  const next = structuredClone(state);
  ensureLiving(next, t);
  const plot = next.living!.plots.find((item) => item.id === plotId);
  if (!plot || plot.role !== "build" || plot.stage !== "empty") return next;
  if (!allowedOn(plot.zone, building)) {
    if (plot.zone === "proteccion" && !force) {
      next.log.unshift("Advertencia Ley 388: no se puede construir infraestructura urbana sobre suelo de protección. Si insiste, habrá sanción de la CAR y la Procuraduría.");
      return next;
    }
    if (plot.zone === "proteccion" && force) {
      const fine = Math.round(next.annualIncome * 0.003);
      next.treasury -= fine;
      next.indicators.ambiente = Math.max(0, next.indicators.ambiente - 6);
      next.indicators.transparencia = Math.max(0, next.indicators.transparencia - 4);
      next.log.unshift(`Sanción ambiental de la CAR y la Procuraduría por construir en suelo de protección. Multa ${cop(fine)}.`);
    } else {
      next.log.unshift(`Ese uso no cabe en suelo ${plot.zone} según la Ley 388.`);
      return next;
    }
  }
  if (next.plan?.status === "rechazado") {
    next.log.unshift("El Concejo rechazó el Plan de Desarrollo. Esta obra espera un plan ajustado.");
    return next;
  }
  const cost = livingBuildCost(next, t, plot, building);
  if (next.treasury < cost) {
    next.log.unshift(`No hay caja para ${specOf(building).names[0]}. Cuesta ${cop(cost)}.`);
    return next;
  }
  const kind = LIVING_PROJECT[building];
  const blocked = chargeFund(next, t, kind, cost);
  if (blocked) {
    next.log.unshift(blocked);
    return next;
  }
  next.treasury -= cost;
  next.quarterWorks = (next.quarterWorks ?? 0) + cost;
  const project: Project = {
    id: `vivo-${building}-${next.quarter}-${plot.id}`,
    kind,
    name: `${specOf(building).names[0]} · ${PROJECTS.find((item) => item.kind === kind)?.name ?? building}`,
    cost,
    method: "licitacion",
    stage: "licitacion",
    progress: 8,
    quartersLeft: 4,
    risk: next.reforms.includes("secop") ? 0.06 : 0.1,
  };
  next.projects.push(project);
  plot.building = building;
  plot.level = 0;
  plot.targetLevel = 1;
  plot.stage = "obra";
  plot.progress = 8;
  plot.quartersLeft = 4;
  plot.harvestReady = false;
  plot.projectId = project.id;
  noteQuarterWork(next, "obra");
  next.log.unshift(`Arranca ${specOf(building).names[0]} en ${t.name} por ${cop(cost)}. Fuente ${fundLabel(fundFor(kind))}, plazo 4 trimestres, misma ficha que SECOP. Esta obra cuenta para el trimestre.`);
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
  next.quarterWorks = (next.quarterWorks ?? 0) + cost;
  noteQuarterWork(next, "obra");
  plot.stage = "obra";
  plot.targetLevel = nextLevel;
  plot.progress = 50;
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
  next.quarterWorks = (next.quarterWorks ?? 0) + cost;
  noteQuarterWork(next, "obra");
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
    const linked = plot.projectId ? state.projects.find((project) => project.id === plot.projectId) : null;
    if (linked) {
      plot.progress = linked.progress;
      plot.quartersLeft = linked.quartersLeft;
      if (linked.stage === "elefante") {
        plot.stage = "elefante";
        continue;
      }
      if (linked.stage !== "terminada") continue;
    } else {
      plot.quartersLeft -= 1;
      plot.progress = clamp(plot.progress + 50, 0, 100);
    }
    if (linked?.stage === "terminada" || plot.quartersLeft <= 0 || plot.progress >= 100) {
      plot.stage = "lista";
      plot.level = Math.max(1, plot.targetLevel || 1);
      plot.progress = 100;
      plot.harvestReady = true;
      const name = plot.building ? specOf(plot.building).names[plot.level - 1] : "Obra";
      if (plot.building) noteBuilding(plot.building);
      state.log.unshift(`${name} quedó listo en el Territorio Vivo de ${t.name}.`);
    }
  }
  for (const plot of town.plots) {
    if (plot.stage === "lista" && plot.building) plot.harvestReady = true;
  }
  growTown(state);
  maybeElephant(state);
  const urban = town.plots.filter((plot) => plot.zone === "urbano").length;
  const protectedCount = town.plots.filter((plot) => plot.zone === "proteccion").length;
  const pot = cachedPot(t.id);
  const stale = t.kind === "municipio" && state.potReview?.status !== "aprobado" && Boolean(pot) && potIsStale(pot);
  const predial = stale ? 0.00008 : 0.00015;
  state.treasury += Math.round(state.annualIncome * predial * urban);
  if (stale) {
    state.indicators.finanzas = Math.max(0, state.indicators.finanzas - 1);
    state.log.unshift("El instrumento de ordenamiento está desactualizado: baja la eficiencia del predial y encarece la expansión.");
  }
  if (protectedCount) state.indicators.ambiente = Math.min(100, state.indicators.ambiente + 1);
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
