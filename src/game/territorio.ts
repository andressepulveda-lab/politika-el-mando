export type SoilClass = "urbano" | "expansion" | "rural" | "proteccion";

export interface MuniMap {
  nombre: string;
  departamento: string;
  lat: number;
  lng: number;
  bbox: [number, number, number, number];
  area_km2: number;
  rings: [number, number][][];
  anm?: boolean;
}

export interface PotRecord {
  nombre: string;
  departamento: string;
  tipo_instrumento: string;
  estado: string | null;
  vigencia: string | null;
  tipo_aprobacion: string | null;
  anio_adopcion: number | null;
  tipo_revision: string | null;
  anio_revision: number | null;
  numero_acto_administrativo: string | null;
  fuente_estado: "oficial_igac" | "ley_388_poblacion" | string;
  poblacion_dane_2026: number;
  tipo_legal_ley_388: string;
  nota?: string;
}

const mapsByScope = new Map<string, Promise<Record<string, MuniMap>>>();
const potsByScope = new Map<string, Promise<Record<string, PotRecord>>>();
let potCache: Record<string, PotRecord> | null = null;

export function cachedPot(id: string) {
  return potCache?.[id];
}

export function primePotCache(records: Record<string, PotRecord>) {
  potCache = records;
}

export function mapsForTerritory(territory: { kind: string; id: string }, maps: Record<string, MuniMap>) {
  if (territory.kind === "nacion") return Object.entries(maps);
  if (territory.kind === "departamento") {
    return Object.entries(maps).filter(([id]) => id.startsWith(territory.id));
  }
  const one = maps[territory.id];
  return one ? [[territory.id, one] as [string, MuniMap]] : [];
}

interface MuniPack {
  map: MuniMap | null;
  pot: PotRecord | null;
}

interface DeptPack {
  maps: Record<string, MuniMap>;
  pots: Record<string, PotRecord>;
}

function scopeOf(territory?: { kind: string; id: string; departmentId?: string }) {
  if (!territory || territory.kind === "nacion") return "11";
  if (territory.kind === "departamento") return territory.id;
  return territory.departmentId ?? territory.id.slice(0, 2);
}

export function loadMuniPack(id: string) {
  return fetch(`/data/play/m/${id}.json`).then(async (res) => {
    if (!res.ok) throw new Error("No cargó el mapa de ese municipio");
    return res.json() as Promise<MuniPack>;
  });
}

export function loadMuniMaps(territory?: { kind: string; id: string; departmentId?: string }) {
  const scope = scopeOf(territory);
  const cached = mapsByScope.get(scope);
  if (cached) return cached;
  const pending = territory?.kind === "municipio"
    ? loadMuniPack(territory.id).then((pack) => (pack.map ? { [territory.id]: pack.map } : {}))
    : fetch(`/data/play/d/${scope}.json`).then(async (res) => {
        if (!res.ok) throw new Error("No cargó el mapa DANE MGN");
        const data = await res.json() as DeptPack;
        return data.maps;
      });
  mapsByScope.set(scope, pending);
  return pending;
}

export function loadPotRecords(territory?: { kind: string; id: string; departmentId?: string }) {
  const scope = scopeOf(territory);
  const cached = potsByScope.get(scope);
  if (cached) return cached;
  const pending = (territory?.kind === "municipio"
    ? loadMuniPack(territory.id).then((pack) => (pack.pot ? { [territory.id]: pack.pot } : {}))
    : fetch(`/data/play/d/${scope}.json`).then(async (res) => {
        if (!res.ok) throw new Error("No cargó el POT del IGAC");
        const data = await res.json() as DeptPack;
        return data.pots;
      })).then((records) => {
    potCache = { ...(potCache ?? {}), ...records };
    return potCache;
  });
  potsByScope.set(scope, pending);
  return pending;
}

export function formatArea(km2: number) {
  return `${km2.toLocaleString("es-CO", { maximumFractionDigits: 1, minimumFractionDigits: 1 })} km²`;
}

export function potFicha(pot: PotRecord | undefined, updated = false) {
  if (!pot) return "Sin ficha oficial de ordenamiento para este territorio.";
  if (updated) {
    return `${pot.tipo_instrumento} · Actualizado en tu mandato · Fuente: corporación y Ley 388`;
  }
  if (pot.fuente_estado === "ley_388_poblacion" || pot.tipo_instrumento === "Sin POT" || !pot.anio_adopcion) {
    const legal = pot.tipo_legal_ley_388 || pot.tipo_instrumento;
    return `${legal} · Sin dato oficial de adopción en el IGAC · Fuente: Ley 388 por población DANE 2026`;
  }
  const parts = [
    pot.tipo_instrumento,
    pot.tipo_aprobacion && pot.anio_adopcion ? `${pot.tipo_aprobacion} (${pot.anio_adopcion})` : null,
    pot.anio_revision ? `Revisión (${pot.anio_revision})` : null,
    pot.vigencia || pot.estado ? `Vigencia: ${pot.vigencia || pot.estado}` : null,
    "Fuente: IGAC",
  ].filter(Boolean);
  return parts.join(" · ");
}

export function potIsStale(pot: PotRecord | undefined, year = 2026) {
  if (!pot) return true;
  if (pot.fuente_estado === "ley_388_poblacion") return true;
  if (pot.tipo_instrumento === "Sin POT" || pot.estado === "Sin Pot" || pot.estado === "Sin POT") return true;
  const base = pot.anio_revision ?? pot.anio_adopcion;
  if (!base) return true;
  return year - base > 12;
}

export function potTone(pot: PotRecord | undefined, updated = false) {
  if (updated) return "#22c55e";
  if (!pot || potIsStale(pot)) return "#f59e0b";
  if ((pot.vigencia || pot.estado) === "Largo Plazo") return "#38bdf8";
  if ((pot.vigencia || pot.estado) === "Mediano Plazo") return "#a3e635";
  return "#eab308";
}

export function unionBbox(maps: MuniMap[]): [number, number, number, number] {
  const bbox: [number, number, number, number] = [180, 90, -180, -90];
  for (const map of maps) {
    bbox[0] = Math.min(bbox[0], map.bbox[0]);
    bbox[1] = Math.min(bbox[1], map.bbox[1]);
    bbox[2] = Math.max(bbox[2], map.bbox[2]);
    bbox[3] = Math.max(bbox[3], map.bbox[3]);
  }
  return bbox;
}

export function makeProjector(bbox: [number, number, number, number], width: number, height: number, pad = 26) {
  const [minLng, minLat, maxLng, maxLat] = bbox;
  const midLat = (minLat + maxLat) / 2;
  const kx = Math.max(0.2, Math.cos((midLat * Math.PI) / 180));
  const spanX = Math.max(0.0001, (maxLng - minLng) * kx);
  const spanY = Math.max(0.0001, maxLat - minLat);
  const scale = Math.min((width - pad * 2) / spanX, (height - pad * 2) / spanY);
  const ox = (width - spanX * scale) / 2;
  const oy = (height - spanY * scale) / 2;
  return {
    scale,
    kmPerPx: 110.57 / scale,
    xy(lng: number, lat: number): [number, number] {
      return [ox + (lng - minLng) * kx * scale, oy + (maxLat - lat) * scale];
    },
  };
}

export function ringPath(ring: [number, number][], project: (lng: number, lat: number) => [number, number]) {
  return ring.map(([lng, lat], index) => {
    const [x, y] = project(lng, lat);
    return `${index === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`;
  }).join(" ") + " Z";
}

export function pointInRing(lng: number, lat: number, ring: [number, number][]) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    const hit = yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / ((yj - yi) || 1e-12) + xi;
    if (hit) inside = !inside;
  }
  return inside;
}

export function pointInMap(lng: number, lat: number, map: MuniMap) {
  return map.rings.some((ring) => pointInRing(lng, lat, ring));
}

export const SOIL: { id: SoilClass; label: string; color: string }[] = [
  { id: "urbano", label: "Urbano", color: "#eab308" },
  { id: "expansion", label: "Expansión Urbana", color: "#38bdf8" },
  { id: "rural", label: "Rural", color: "#6b8f3c" },
  { id: "proteccion", label: "Protección Ambiental", color: "#059669" },
];
