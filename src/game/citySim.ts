import type { GameState, Project, ProjectKind, Territory } from "../types";
import { PROJECTS } from "./content";
import { chargeFund, fundFor, fundLabel, workCost } from "./hacienda";
import { metersBetween, type UrbanMap } from "./osmUrban";
import { nearWater } from "./waterNear";
import { locateSubdivision } from "./subdivisiones";
import { textoLluviaIgac } from "./igac";

export type CityWorkKind = "hospital" | "colegio" | "parque" | "via" | "acueducto" | "cai" | "mercado";
export type CityStage = "cerramiento" | "maquinaria" | "estructura" | "apertura" | "parada";
export type CityLayer = "ciudad" | "agua" | "energia" | "salud" | "educacion" | "seguridad" | "trafico" | "riesgo" | "suelo" | "pot" | "aprobacion";
export type TraceKind = "via" | "anden" | "ciclo";
export type SoilBand = "urbano" | "expansion" | "rural" | "proteccion";

export interface CitySector {
  id: string;
  name: string;
  approx: boolean;
  lat: number;
  lng: number;
  level: number;
  houses: number;
  shops: number;
  closed: number;
  trash: number;
  potholes: number;
  informal: number;
  approval: number;
}

export interface CityWork {
  id: string;
  projectId: string;
  kind: CityWorkKind;
  name: string;
  lat: number;
  lng: number;
  stage: CityStage;
  soil: SoilBand;
  risk: boolean;
  beforeHouses: number;
  beforeClosed: number;
  openedQuarter?: number;
  celebrated?: boolean;
  lugar?: string;
}

export interface CityState {
  divipola: string;
  sectors: CitySector[];
  works: CityWork[];
  traces?: {
    id: string;
    kind: TraceKind;
    points: { lat: number; lng: number }[];
    highway?: string;
    startedAt?: number;
    durationMs?: number;
  }[];
  tickedQuarter: number;
  compare: { sectorId: string; before: string; after: string } | null;
}

export const CITY_WORKS: { kind: CityWorkKind; label: string; project: ProjectKind; share: number }[] = [
  { kind: "hospital", label: "Hospital", project: "hospital", share: 0.09 },
  { kind: "colegio", label: "Colegio", project: "colegio", share: 0.07 },
  { kind: "parque", label: "Parque", project: "parque", share: 0.03 },
  { kind: "via", label: "Vía", project: "placa", share: 0.06 },
  { kind: "acueducto", label: "Acueducto", project: "acueducto", share: 0.08 },
  { kind: "cai", label: "CAI", project: "cai", share: 0.04 },
  { kind: "mercado", label: "Plaza de mercado", project: "mercado", share: 0.05 },
];

export const STAGE_LABEL: Record<CityStage, string> = {
  cerramiento: "Cerramiento",
  maquinaria: "Maquinaria",
  estructura: "Estructura",
  apertura: "Apertura",
  parada: "Obra parada",
};

const SECTOR_NAMES = ["Centro", "La Estación", "El Río", "San José", "La Esperanza", "Villa Nueva"];

export function soilAt(map: UrbanMap, lat: number, lng: number): SoilBand {
  if (nearWater(map, lat, lng, 90, "any")) return "proteccion";
  const d = metersBetween(map.center, { lat, lng });
  if (d < map.radiusM * 0.28) return "urbano";
  if (d < map.radiusM * 0.48) return "expansion";
  return "rural";
}

export function sectorsFromMap(map: UrbanMap): CitySector[] {
  if (map.places.length >= 3) {
    return map.places.slice(0, 8).map((place, index) => seedSector(`osm-${place.id}`, place.name, false, place.lat, place.lng, index));
  }
  const span = Math.min(0.012, map.radiusM / 110540 / 2.4);
  return SECTOR_NAMES.map((name, index) => {
    const ang = (index / SECTOR_NAMES.length) * Math.PI * 2;
    const lat = map.center.lat + Math.sin(ang) * span * (index === 0 ? 0.15 : 1);
    const lng = map.center.lng + Math.cos(ang) * span * (index === 0 ? 0.15 : 1);
    return seedSector(`sec-${index}`, name, true, lat, lng, index);
  });
}

function seedSector(id: string, name: string, approx: boolean, lat: number, lng: number, index: number): CitySector {
  return {
    id,
    name,
    approx,
    lat,
    lng,
    level: 1 + (index % 2),
    houses: 4 + index,
    shops: index === 0 ? 3 : 1,
    closed: 0,
    trash: 0,
    potholes: index > 3 ? 1 : 0,
    informal: 0,
    approval: 44 + ((index * 7 + name.length * 3) % 18),
  };
}

export function ensureCity(state: GameState, map: UrbanMap): GameState {
  if (state.city && state.city.divipola === map.divipola && state.city.sectors.some((sector) => sector.lat !== 0)) return state;
  const next = structuredClone(state);
  next.city = {
    divipola: map.divipola,
    sectors: sectorsFromMap(map),
    works: next.city?.divipola === map.divipola ? next.city.works : [],
    traces: next.city?.divipola === map.divipola ? next.city.traces : [],
    tickedQuarter: next.quarter,
    compare: null,
  };
  return next;
}

export function nearestSector(city: CityState, lat: number, lng: number): CitySector {
  let best = city.sectors[0];
  let bestD = Infinity;
  for (const sector of city.sectors) {
    const d = metersBetween(sector, { lat, lng });
    if (d < bestD) {
      best = sector;
      bestD = d;
    }
  }
  return best;
}

export function sectorNeed(state: GameState, sector: CitySector): string {
  if (sector.informal > 0) return "Asentamiento sin servicios en zona de expansión";
  if (sector.potholes >= 2) return "Vías con huecos y buses demorados";
  if (sector.approval < 48) return "El barrio pide una obra visible este trimestre";
  if (state.indicators.agua < 55 && sector.houses > 6) return "Agua irregular en las casas del sector";
  if (state.indicators.salud < 55 && sector.level <= 1) return "Salud lejos del barrio";
  if (state.indicators.seguridad < 50 && sector.shops > 1) return "Seguridad floja de noche";
  if (sector.closed > 0) return "Locales cerrados";
  if (sector.trash > 0) return "Basuras acumuladas en la esquina";
  return "Mantener servicios y empleo";
}

export function neighborVoice(state: GameState, sector: CitySector): string {
  if (state.mood === "paro") return `En ${sector.name} la gente se está yendo para la plaza. Quieren que el alcalde salga.`;
  if (sector.informal > 0) return `Llegaron casas sin acueducto al borde de ${sector.name}. Piden agua antes de que llegue el invierno.`;
  if (sector.potholes > 0) return `El bus de ${sector.name} se demora en los huecos. Los vecinos ya no creen el arreglo.`;
  if (sector.shops > sector.closed) return `En ${sector.name} abrieron un local y preguntan si el predial va a subir.`;
  return `En ${sector.name} piden que la obra no se quede en el papel.`;
}

export function layerNote(layer: CityLayer, map: UrbanMap): string {
  const when = map.osmTimestamp ?? map.fetchedAt;
  if (layer === "ciudad") {
    const counts = map.footprints;
    const huellas = map.buildingsApprox
      ? "casas aproximadas solo donde no hubo huella OSM ni satelital"
      : counts
        ? `huellas OSM ${counts.osm}, Google Open Buildings ${counts.google}, Microsoft ${counts.microsoft}${map.divipola === "99001" ? "; donde no hubo huella, el casco lleva casas aproximadas marcadas" : ""}`
        : `huellas OSM (${map.buildings.length}${map.buildingsTruncated ? ` de ${map.buildingsFound}` : ""})`;
    return `Vías, ríos, colegios y hospitales: OSM ${when}. Edificios: ${huellas}. Google Open Buildings v3, CC BY 4.0 / ODbL. Microsoft Building Footprints, CDLA Permissive 2.0. Barrios ${map.places.length >= 3 ? "nombres OSM" : "sectores aproximados"}. Centro ${map.centerSource === "osm" ? "urbano OSM; la cabecera DANE queda aparte" : "cabecera DANE"}.`;
  }
  if (layer === "suelo") return "Zonas urbano, expansión, rural y protección: modelo del mandato alineado al POT. No es el plano oficial IGAC predio a predio.";
  if (layer === "riesgo") return `Riesgo junto a ríos OSM (${when}) y suelo de protección del juego. La mancha de inundación es simulada.`;
  return "La capa pinta el indicador simulado del trimestre sobre barrios reales o aproximados. No es un censo DANE por barrio.";
}

function projectKindCost(state: GameState, kind: ProjectKind) {
  return workCost(state, kind);
}

export function previewWork(state: GameState, map: UrbanMap, kind: CityWorkKind, lat: number, lng: number) {
  const spec = CITY_WORKS.find((item) => item.kind === kind)!;
  const soil = soilAt(map, lat, lng);
  const road = map.roads.some((item) => item.coords.some(([wlng, wlat]) => metersBetween({ lat, lng }, { lat: wlat, lng: wlng }) < 70));
  const cost = projectKindCost(state, spec.project);
  const coverage = kind === "hospital" || kind === "colegio" ? Math.round(40 + state.indicators[kind === "hospital" ? "salud" : "educacion"] * 0.4) : Math.round(35 + state.indicators.agua * 0.3);
  return { soil, road, cost, coverage, risk: soil === "proteccion" };
}

export function placeCityWork(state: GameState, territory: Territory, map: UrbanMap, kind: CityWorkKind, lat: number, lng: number): GameState {
  const spec = CITY_WORKS.find((item) => item.kind === kind);
  if (!spec) return state;
  const projectSpec = PROJECTS.find((item) => item.kind === spec.project);
  if (projectSpec?.unlock && !state.reforms.includes(projectSpec.unlock)) {
    const next = structuredClone(state);
    next.log.unshift(`Para ubicar ${spec.label} falta la reforma correspondiente en SECOP.`);
    return next;
  }
  if (state.plan?.status === "rechazado") {
    const blocked = structuredClone(state);
    blocked.log.unshift("El Concejo rechazó el Plan de Desarrollo. La obra del mapa espera un plan ajustado.");
    return blocked;
  }
  const cost = projectKindCost(state, spec.project);
  const next = ensureCity(state, map);
  const cloned = structuredClone(next);
  const city = cloned.city!;
  const sector = nearestSector(city, lat, lng);
  const soil = soilAt(map, lat, lng);
  const sitio = locateSubdivision(territory.id, lat, lng) ?? cloned.lugar ?? null;
  const donde = sitio ? sitio.name : sector.name;
  if (cloned.treasury < cost) {
    city.works.push({
      id: `obra-${cloned.quarter}-${city.works.length}`,
      projectId: "",
      kind,
      name: `${spec.label} en ${donde}`,
      lat,
      lng,
      stage: "parada",
      soil,
      risk: soil === "proteccion",
      beforeHouses: sector.houses,
      beforeClosed: sector.closed,
      lugar: sitio?.name,
    });
    cloned.log.unshift(`${spec.label} quedó con valla de obra parada: no hay caja para ${cost.toLocaleString("es-CO")} pesos. Fuente ${fundLabel(fundFor(spec.project))}.`);
    cloned.mood = "tension";
    return cloned;
  }
  const blockedFund = chargeFund(cloned, territory, spec.project, cost);
  if (blockedFund) {
    cloned.log.unshift(blockedFund);
    return cloned;
  }
  cloned.treasury -= cost;
  const project: Project = {
    id: `${spec.project}-${cloned.quarter}-${city.works.length + 1}`,
    kind: spec.project,
    name: `${spec.label} en ${donde}`,
    cost,
    method: "licitacion",
    stage: "licitacion",
    progress: 8,
    quartersLeft: cloned.mandateSpan === 4 ? 2 : 4,
    risk: cloned.reforms.includes("secop") ? 0.06 : 0.1,
  };
  cloned.projects.push(project);
  city.works.push({
    id: project.id,
    projectId: project.id,
    kind,
    name: project.name,
    lat,
    lng,
    stage: "cerramiento",
    soil,
    risk: soil === "proteccion",
    beforeHouses: sector.houses,
    beforeClosed: sector.closed,
    lugar: sitio?.name,
  });
  cloned.quarterFlags = cloned.quarterFlags ?? { audiences: 0, mandated: false, licensed: false, mediaDatos: false };
  cloned.quarterFlags.licensed = true;
  cloned.log.unshift(`Se aprobó ${project.name} por licitación pública. Costo ${cost.toLocaleString("es-CO")} pesos, fuente ${fundLabel(fundFor(spec.project))}, plazo ${project.quartersLeft} trimestres. En el mapa empieza el cerramiento.`);
  if (soil === "proteccion") cloned.log.unshift("El lote está en suelo de protección. La obra queda con riesgo ambiental.");
  if (kind === "via" && cloned.climate === "nina") {
    const lluvia = textoLluviaIgac(territory.id);
    if (lluvia) cloned.log.unshift(`${lluvia} Con La Niña, la obra de vía prioriza esos tramos.`);
  }
  return cloned;
}

const NEXT_STAGE: Record<CityStage, CityStage> = {
  cerramiento: "maquinaria",
  maquinaria: "estructura",
  estructura: "apertura",
  apertura: "apertura",
  parada: "parada",
};

export function tickCity(state: GameState) {
  if (!state.city || state.city.sectors.length === 0) {
    state.city = {
      divipola: state.territoryId,
      sectors: SECTOR_NAMES.map((name, index) => seedSector(`sec-${index}`, name, true, 0, 0, index)),
      works: state.city?.works ?? [],
      tickedQuarter: state.quarter,
      compare: null,
    };
  }
  const city = state.city;
  if (!city) return;
  const services = (state.indicators.agua + state.indicators.salud + state.indicators.educacion) / 3;
  const order = (state.indicators.seguridad + state.indicators.vias + state.indicators.empleo) / 3;
  city.sectors.forEach((sector, index) => {
    const local = (services + order + state.indicators.aprobacion) / 3 - index * 1.4;
    sector.approval = Math.max(8, Math.min(96, Math.round(local)));
    if (local >= 52 && state.indicators.agua >= 50) {
      sector.level = Math.min(5, sector.level + 1);
      sector.houses += 1;
      if (state.indicators.empleo >= 48) sector.shops += 1;
      sector.closed = Math.max(0, sector.closed - 1);
    }
    if (state.indicators.vias < 56 || local < 50) {
      sector.potholes += 1;
      sector.trash += 1;
      sector.closed += 1;
      sector.level = Math.max(1, sector.level - (index > 2 ? 1 : 0));
    }
    if (index >= 3 && state.indicators.agua < 62) sector.informal += 1;
  });
  for (const work of city.works) {
    const project = state.projects.find((item) => item.id === work.projectId);
    if (project?.stage === "elefante" || state.treasury < 0) {
      work.stage = "parada";
      state.log.unshift(`${work.name}: obra parada. Los vecinos piden explicaciones.`);
      state.mood = "tension";
      continue;
    }
    if (!project) {
      if (work.stage !== "apertura" && work.stage !== "parada") {
        const nextStage = NEXT_STAGE[work.stage];
        if (nextStage === "apertura") work.openedQuarter = state.quarter;
        work.stage = nextStage;
      }
      continue;
    }
    if (project.stage === "terminada") {
      if (work.stage !== "apertura") work.openedQuarter = state.quarter;
      work.stage = "apertura";
    }
    else if (project.progress >= 52) work.stage = "estructura";
    else if (project.progress >= 28) work.stage = "maquinaria";
    else work.stage = "cerramiento";
  }
  city.tickedQuarter = state.quarter;
}

export function compareNeighborhood(state: GameState, sectorId: string): GameState {
  const next = structuredClone(state);
  const city = next.city;
  if (!city) return state;
  const sector = city.sectors.find((item) => item.id === sectorId);
  if (!sector) return state;
  const work = [...city.works].reverse().find((item) => nearestSector(city, item.lat, item.lng).id === sectorId);
  city.compare = {
    sectorId,
    before: work ? `${sector.name} antes: ${work.beforeHouses} casas, ${work.beforeClosed} locales cerrados.` : `${sector.name} al inicio del mandato: nivel ${Math.max(1, sector.level - 1)}.`,
    after: `${sector.name} ahora: nivel ${sector.level}, ${sector.houses} casas, ${sector.shops} negocios, ${sector.closed} cerrados, ${sector.potholes} huecos, ${sector.informal} ranchos.`,
  };
  return next;
}
