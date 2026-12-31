import type { Territory } from "../types";
import type { MuniMap } from "./territorio";

export type PoiKind = "school" | "hospital" | "clinic" | "fire" | "police" | "square" | "townhall" | "church" | "salon" | "coliseo";

export interface UrbanRoad {
  id: string;
  name: string | null;
  highway: string;
  bridge: boolean;
  coords: [number, number][];
}

export interface UrbanWater {
  id: string;
  name: string | null;
  waterway: string;
  coords: [number, number][];
}

export interface UrbanPoi {
  id: string;
  kind: PoiKind;
  name: string;
  lat: number;
  lng: number;
}

export interface UrbanBlock {
  id: string;
  lat: number;
  lng: number;
  w: number;
  h: number;
  tone: number;
}

export interface UrbanBuilding {
  id: string;
  coords: [number, number][];
  levels: number;
  use: "residential" | "commercial" | "industrial" | "civic" | "church";
  name: string | null;
}

export interface UrbanLanduse {
  id: string;
  kind: "residential" | "commercial" | "industrial" | "farmland" | "park";
  coords: [number, number][];
}

export interface UrbanPlace {
  id: string;
  name: string;
  lat: number;
  lng: number;
}

export interface UrbanMap {
  divipola: string;
  source: "osm" | "aproximado";
  fetchedAt: string;
  osmTimestamp: string | null;
  attribution: string;
  center: { lat: number; lng: number };
  radiusM: number;
  roads: UrbanRoad[];
  waters: UrbanWater[];
  pois: UrbanPoi[];
  blocks: UrbanBlock[];
  sparse: boolean;
  buildings: UrbanBuilding[];
  landuses: UrbanLanduse[];
  places: UrbanPlace[];
  buildingsApprox: boolean;
}

const CACHE_DB = "politika-osm-urban";
const CACHE_STORE = "cabeceras";
const CACHE_VER = "v5";
const ENDPOINTS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.openstreetmap.fr/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
];

const DRIVABLE = new Set([
  "motorway", "trunk", "primary", "secondary", "tertiary",
  "unclassified", "residential", "living_street", "service",
  "motorway_link", "trunk_link", "primary_link", "secondary_link", "tertiary_link",
]);

const memory = new Map<string, UrbanMap>();

export function radiusFor(territory: Territory) {
  const cab = territory.facts.population.cabecera ?? territory.facts.population.value ?? 8000;
  if (cab > 100_000) return 5200;
  if (cab > 40_000) return 3400;
  if (cab > 12_000) return 2500;
  return 1900;
}

export function isDrivable(highway: string) {
  return DRIVABLE.has(highway);
}

function cacheKey(divipola: string) {
  return `${CACHE_VER}:${divipola}`;
}

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === "undefined") return Promise.resolve(null);
  return new Promise((resolve) => {
    const req = indexedDB.open(CACHE_DB, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(CACHE_STORE)) db.createObjectStore(CACHE_STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => resolve(null);
  });
}

function mapReady(map: UrbanMap | null | undefined) {
  return Boolean(map && map.source === "osm" && map.roads.length > 0 && !map.buildingsApprox && map.buildings.length >= 36);
}

async function readCache(divipola: string): Promise<UrbanMap | null> {
  const key = cacheKey(divipola);
  const hit = memory.get(key);
  if (hit) return hit;
  try {
    const raw = localStorage.getItem(`politika-osm-${key}`);
    if (raw) {
      const parsed = JSON.parse(raw) as UrbanMap;
      memory.set(key, parsed);
      return parsed;
    }
  } catch {
    /* ignore quota or parse issues */
  }
  const db = await openDb();
  if (!db) return null;
  return new Promise((resolve) => {
    const tx = db.transaction(CACHE_STORE, "readonly");
    const req = tx.objectStore(CACHE_STORE).get(key);
    req.onsuccess = () => {
      const value = (req.result as UrbanMap | undefined) ?? null;
      if (value) memory.set(key, value);
      resolve(value);
    };
    req.onerror = () => resolve(null);
  });
}

async function writeCache(map: UrbanMap) {
  const key = cacheKey(map.divipola);
  memory.set(key, map);
  const db = await openDb();
  if (db) {
    await new Promise<void>((resolve) => {
      const tx = db.transaction(CACHE_STORE, "readwrite");
      tx.objectStore(CACHE_STORE).put(map, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
    return;
  }
  try {
    localStorage.setItem(`politika-osm-${key}`, JSON.stringify(map));
  } catch {
    /* cache is optional */
  }
}

function overpassQuery(lat: number, lng: number, radius: number) {
  const riverR = Math.max(radius, 5600);
  return `[out:json][timeout:35];
(
  way["highway"~"motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|service|motorway_link|trunk_link|primary_link|secondary_link|tertiary_link"](around:${radius},${lat},${lng});
  way["waterway"~"river|stream|canal|drain"](around:${riverR},${lat},${lng});
  way["bridge"="yes"](around:${radius},${lat},${lng});
  node["amenity"~"school|hospital|clinic|doctors|fire_station|police|townhall|community_centre"](around:${radius},${lat},${lng});
  way["amenity"~"school|hospital|clinic|fire_station|police|townhall|community_centre"](around:${radius},${lat},${lng});
  node["leisure"="sports_centre"](around:${radius},${lat},${lng});
  way["leisure"="sports_centre"](around:${radius},${lat},${lng});
  node["place"="square"](around:${radius},${lat},${lng});
  way["place"="square"](around:${radius},${lat},${lng});
  node["leisure"="park"](around:${radius},${lat},${lng});
  way["leisure"="park"](around:${radius},${lat},${lng});
  node["amenity"="marketplace"](around:${radius},${lat},${lng});
  way["amenity"="marketplace"](around:${radius},${lat},${lng});
);
out geom;`;
}

async function postOverpass(url: string, query: string, signal: AbortSignal) {
  const body = new URLSearchParams({ data: query });
  const res = await fetch(url, {
    method: "POST",
    body,
    signal,
    headers: { Accept: "application/json" },
  });
  if (!res.ok) throw new Error(`Overpass ${res.status}`);
  return res.json() as Promise<OverpassResponse>;
}

interface OverpassResponse {
  osm3s?: { timestamp_osm_base?: string };
  elements?: OverpassElement[];
}

interface OverpassElement {
  type: "node" | "way" | "relation";
  id: number;
  lat?: number;
  lon?: number;
  tags?: Record<string, string>;
  geometry?: { lat: number; lon: number }[];
}

function simplify(coords: [number, number][], minDeg = 0.00006) {
  if (coords.length <= 2) return coords;
  const out: [number, number][] = [coords[0]];
  for (let i = 1; i < coords.length - 1; i++) {
    const prev = out[out.length - 1];
    const cur = coords[i];
    if (Math.hypot(cur[0] - prev[0], cur[1] - prev[1]) >= minDeg) out.push(cur);
  }
  out.push(coords[coords.length - 1]);
  return out;
}

function wayCoords(el: OverpassElement): [number, number][] {
  return (el.geometry ?? []).map((p) => [p.lon, p.lat] as [number, number]);
}

function centroid(coords: [number, number][]) {
  const n = Math.max(1, coords.length);
  const lng = coords.reduce((s, p) => s + p[0], 0) / n;
  const lat = coords.reduce((s, p) => s + p[1], 0) / n;
  return { lat, lng };
}

function poiKind(tags: Record<string, string>): PoiKind | null {
  if (tags.amenity === "school") return "school";
  if (tags.amenity === "hospital") return "hospital";
  if (tags.amenity === "clinic" || tags.amenity === "doctors") return "clinic";
  if (tags.amenity === "fire_station") return "fire";
  if (tags.amenity === "police") return "police";
  if (tags.amenity === "townhall") return "townhall";
  if (tags.place === "square" || tags.leisure === "park" || tags.amenity === "marketplace") return "square";
  if (tags.amenity === "place_of_worship" || tags.building === "church" || tags.building === "cathedral") return "church";
  if (tags.amenity === "community_centre") return "salon";
  if (tags.leisure === "sports_centre") return "coliseo";
  return null;
}

export function fitShelter(poi: { kind: PoiKind; name: string }) {
  const name = poi.name.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  if (poi.kind === "school") {
    if (name.includes("sin nombre") || name.includes("aproximad")) return true;
    return /colegio|escuela|instituci|educativ|sede|liceo|normal|tecnico|gimnasio|school|\bie\b/.test(name);
  }
  if (poi.kind === "church") return true;
  return poi.kind === "salon" || poi.kind === "coliseo";
}

function fallbackName(kind: PoiKind) {
  if (kind === "school") return "Colegio sin nombre en OSM";
  if (kind === "hospital") return "Hospital sin nombre en OSM";
  if (kind === "clinic") return "Centro de salud sin nombre en OSM";
  if (kind === "fire") return "Estación de bomberos";
  if (kind === "police") return "Estación de policía";
  if (kind === "townhall") return "Alcaldía";
  if (kind === "church") return "Iglesia";
  if (kind === "salon") return "Salón comunal";
  if (kind === "coliseo") return "Coliseo";
  return "Plaza";
}

function hash32(text: string) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function makeBlocks(map: Pick<UrbanMap, "center" | "roads" | "divipola">, seed: number): UrbanBlock[] {
  const blocks: UrbanBlock[] = [];
  const roads = map.roads.filter((road) => isDrivable(road.highway));
  let n = seed || hash32(map.divipola);
  const next = () => {
    n ^= n << 13;
    n ^= n >>> 17;
    n ^= n << 5;
    return (n >>> 0) / 4294967296;
  };
  const step = 0.00042;
  for (let i = 0; i < 70; i++) {
    const road = roads[Math.floor(next() * Math.max(1, roads.length))];
    const pt = road?.coords[Math.floor(next() * Math.max(1, road.coords.length))] ?? [map.center.lng, map.center.lat];
    blocks.push({
      id: `b${i}`,
      lng: pt[0] + (next() - 0.5) * step,
      lat: pt[1] + (next() - 0.5) * step,
      w: 10 + next() * 16,
      h: 8 + next() * 14,
      tone: next(),
    });
  }
  return blocks;
}

function parseOverpass(divipola: string, center: { lat: number; lng: number }, radiusM: number, data: OverpassResponse): UrbanMap {
  const roads: UrbanRoad[] = [];
  const waters: UrbanWater[] = [];
  const pois: UrbanPoi[] = [];
  for (const el of data.elements ?? []) {
    const tags = el.tags ?? {};
    if (el.type === "way" && tags.highway && el.geometry?.length) {
      roads.push({
        id: `w${el.id}`,
        name: tags.name ?? null,
        highway: tags.highway,
        bridge: tags.bridge === "yes",
        coords: simplify(wayCoords(el)),
      });
    }
    if (el.type === "way" && tags.waterway && el.geometry?.length) {
      waters.push({
        id: `r${el.id}`,
        name: tags.name ?? null,
        waterway: tags.waterway,
        coords: simplify(wayCoords(el), 0.00008),
      });
    }
    const kind = poiKind(tags);
    if (!kind) continue;
    if (el.type === "node" && el.lat != null && el.lon != null) {
      pois.push({ id: `n${el.id}`, kind, name: tags.name ?? fallbackName(kind), lat: el.lat, lng: el.lon });
    } else if (el.type === "way" && el.geometry?.length) {
      const c = centroid(wayCoords(el));
      pois.push({ id: `w${el.id}`, kind, name: tags.name ?? fallbackName(kind), lat: c.lat, lng: c.lng });
    }
  }
  const drivable = roads.filter((road) => isDrivable(road.highway)).length;
  const schools = pois.filter((poi) => poi.kind === "school").length;
  const health = pois.filter((poi) => poi.kind === "hospital" || poi.kind === "clinic").length;
  const sparse = drivable < 28 || (schools === 0 && health === 0 && drivable < 48);
  const map: UrbanMap = {
    divipola,
    source: "osm",
    fetchedAt: new Date().toISOString(),
    osmTimestamp: data.osm3s?.timestamp_osm_base ?? null,
    attribution: "Datos de mapa © OpenStreetMap",
    center,
    radiusM,
    roads,
    waters,
    pois,
    blocks: [],
    sparse,
    buildings: [],
    landuses: [],
    places: [],
    buildingsApprox: true,
  };
  map.blocks = makeBlocks(map, hash32(divipola));
  return map;
}

function buildingUse(tags: Record<string, string>): UrbanBuilding["use"] {
  const b = tags.building ?? "";
  if (b === "church" || b === "cathedral" || tags.amenity === "place_of_worship") return "church";
  if (b === "commercial" || b === "retail" || b === "office" || tags.shop) return "commercial";
  if (b === "industrial" || b === "warehouse") return "industrial";
  if (b === "school" || b === "hospital" || b === "civic" || b === "public") return "civic";
  return "residential";
}

function landKind(tags: Record<string, string>): UrbanLanduse["kind"] | null {
  if (tags.leisure === "park") return "park";
  if (tags.landuse === "residential") return "residential";
  if (tags.landuse === "commercial" || tags.landuse === "retail") return "commercial";
  if (tags.landuse === "industrial") return "industrial";
  if (tags.landuse === "farmland" || tags.landuse === "farm") return "farmland";
  return null;
}

function attachCityDetail(map: UrbanMap, data: OverpassResponse) {
  const buildings: UrbanBuilding[] = [];
  const landuses: UrbanLanduse[] = [];
  const places: UrbanPlace[] = [];
  for (const el of data.elements ?? []) {
    const tags = el.tags ?? {};
    if (el.type === "way" && tags.building && el.geometry && el.geometry.length >= 3) {
      const levels = Math.max(1, Math.min(8, Number(tags["building:levels"] ?? (buildingUse(tags) === "commercial" ? 3 : 2)) || 2));
      buildings.push({
        id: `b${el.id}`,
        coords: wayCoords(el),
        levels,
        use: buildingUse(tags),
        name: tags.name ?? null,
      });
    }
    const kind = landKind(tags);
    if (el.type === "way" && kind && el.geometry && el.geometry.length >= 3) {
      landuses.push({ id: `l${el.id}`, kind, coords: wayCoords(el) });
    }
    if ((tags.place === "neighbourhood" || tags.place === "suburb") && tags.name) {
      if (el.type === "node" && el.lat != null && el.lon != null) {
        places.push({ id: `p${el.id}`, name: tags.name, lat: el.lat, lng: el.lon });
      } else if (el.geometry?.length) {
        const c = centroid(wayCoords(el));
        places.push({ id: `p${el.id}`, name: tags.name, lat: c.lat, lng: c.lng });
      }
    }
    if (poiKind(tags) === "church") {
      const already = map.pois.some((poi) => poi.id === `n${el.id}` || poi.id === `w${el.id}`);
      if (!already && el.type === "node" && el.lat != null && el.lon != null) {
        map.pois.push({ id: `n${el.id}`, kind: "church", name: tags.name ?? "Iglesia", lat: el.lat, lng: el.lon });
      } else if (!already && el.geometry?.length) {
        const c = centroid(wayCoords(el));
        map.pois.push({ id: `w${el.id}`, kind: "church", name: tags.name ?? "Iglesia", lat: c.lat, lng: c.lng });
      }
    }
  }
  buildings.sort((a, b) => {
    const ca = centroid(a.coords);
    const cb = centroid(b.coords);
    return metersBetween(map.center, ca) - metersBetween(map.center, cb);
  });
  map.buildings = buildings.slice(0, 1400);
  map.landuses = landuses.slice(0, 180);
  map.places = places.slice(0, 24);
  map.buildingsApprox = map.buildings.length < 36;
}

function cityDetailQuery(lat: number, lng: number, radius: number) {
  const r = Math.min(radius, 2600);
  return `[out:json][timeout:28];
(
  way["building"](around:${r},${lat},${lng});
  way["landuse"~"residential|commercial|industrial|farmland|retail"](around:${r},${lat},${lng});
  way["leisure"="park"](around:${r},${lat},${lng});
  node["place"~"neighbourhood|suburb"](around:${radius},${lat},${lng});
  way["place"~"neighbourhood|suburb"](around:${radius},${lat},${lng});
  node["amenity"="place_of_worship"](around:${radius},${lat},${lng});
  way["amenity"="place_of_worship"](around:${radius},${lat},${lng});
  way["building"~"church|cathedral"](around:${radius},${lat},${lng});
);
out geom;`;
}

function pointInRing(lng: number, lat: number, ring: [number, number][]) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    const hit = yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / ((yj - yi) || 1e-12) + xi;
    if (hit) inside = !inside;
  }
  return inside;
}

export function buildApproxMap(territory: Territory, muni: MuniMap | undefined, seed: number): UrbanMap {
  const center = { lat: muni?.lat ?? territory.lat, lng: muni?.lng ?? territory.lon };
  const radiusM = radiusFor(territory);
  const roads: UrbanRoad[] = [];
  const waters: UrbanWater[] = [];
  const pois: UrbanPoi[] = [];
  let n = seed || hash32(territory.id);
  const next = () => {
    n ^= n << 13;
    n ^= n >>> 17;
    n ^= n << 5;
    return (n >>> 0) / 4294967296;
  };
  const dLat = 0.00115;
  const dLng = 0.00115 / Math.max(0.4, Math.cos((center.lat * Math.PI) / 180));
  for (let i = -4; i <= 4; i++) {
    const coordsH: [number, number][] = [];
    const coordsV: [number, number][] = [];
    for (let j = -4; j <= 4; j++) {
      const lat = center.lat + i * dLat;
      const lng = center.lng + j * dLng;
      if (!muni || muni.rings.some((ring) => pointInRing(lng, lat, ring)) || Math.hypot(i, j) < 3.2) {
        coordsH.push([lng, lat]);
        coordsV.push([center.lng + i * dLng, center.lat + j * dLat]);
      }
    }
    if (coordsH.length >= 2) {
      roads.push({
        id: `ah${i}`,
        name: i === 0 ? "Calle principal aproximada" : `Calle ${i + 5} aproximada`,
        highway: i === 0 ? "secondary" : "residential",
        bridge: false,
        coords: coordsH,
      });
    }
    if (coordsV.length >= 2) {
      roads.push({
        id: `av${i}`,
        name: i === 0 ? "Carrera principal aproximada" : `Carrera ${i + 5} aproximada`,
        highway: i === 0 ? "tertiary" : "residential",
        bridge: i === 1,
        coords: coordsV,
      });
    }
  }
  const water: [number, number][] = [];
  for (let j = -4; j <= 4; j++) water.push([center.lng + j * dLng, center.lat + dLat * 1.15]);
  waters.push({ id: "aq", name: null, waterway: "stream", coords: water });
  const bridgeRoad = roads.find((road) => road.bridge);
  if (bridgeRoad) {
    const mid = bridgeRoad.coords[Math.floor(bridgeRoad.coords.length / 2)];
    bridgeRoad.coords = bridgeRoad.coords.map((pt, idx) => (idx === Math.floor(bridgeRoad.coords.length / 2) ? [mid[0], center.lat + dLat * 1.15] : pt));
  }
  pois.push(
    { id: "plaza", kind: "square", name: "Plaza principal aproximada", lat: center.lat, lng: center.lng },
    { id: "school", kind: "school", name: "Colegio de la cabecera (aproximado)", lat: center.lat + dLat * 1.6, lng: center.lng - dLng * 1.4 },
    { id: "health", kind: "clinic", name: "Puesto de salud (aproximado)", lat: center.lat - dLat * 1.3, lng: center.lng + dLng * 1.2 },
    { id: "police", kind: "police", name: "Estación de policía (aproximada)", lat: center.lat - dLat * 0.4, lng: center.lng - dLng * 1.8 },
  );
  const map: UrbanMap = {
    divipola: territory.id,
    source: "aproximado",
    fetchedAt: new Date().toISOString(),
    osmTimestamp: null,
    attribution: "Mapa aproximado · cabecera DANE. No sustituye el trazado OSM.",
    center,
    radiusM,
    roads,
    waters,
    pois,
    blocks: [],
    sparse: true,
    buildings: [],
    landuses: [],
    places: [],
    buildingsApprox: true,
  };
  map.blocks = makeBlocks(map, seed || Math.floor(next() * 1e9));
  map.pois.push({ id: "church", kind: "church", name: "Iglesia de la plaza (aproximada)", lat: center.lat + 0.00035, lng: center.lng + 0.0002 });
  return map;
}

async function fetchOsm(territory: Territory, center: { lat: number; lng: number }, radiusM: number): Promise<UrbanMap> {
  const query = overpassQuery(center.lat, center.lng, radiusM);
  let lastError: unknown = null;
  for (const url of ENDPOINTS) {
    const ctrl = new AbortController();
    const timer = globalThis.setTimeout(() => ctrl.abort(), 18000);
    try {
      const data = await postOverpass(url, query, ctrl.signal);
      globalThis.clearTimeout(timer);
      if (!data.elements?.length) throw new Error("Overpass vacío");
      const map = parseOverpass(territory.id, center, radiusM, data);
      const detailUrls = [url, ...ENDPOINTS.filter((item) => item !== url)];
      for (const detailUrl of detailUrls) {
        const detailCtrl = new AbortController();
        const detailTimer = globalThis.setTimeout(() => detailCtrl.abort(), 22000);
        try {
          const detail = await postOverpass(detailUrl, cityDetailQuery(center.lat, center.lng, radiusM), detailCtrl.signal);
          globalThis.clearTimeout(detailTimer);
          attachCityDetail(map, detail);
          if (!map.buildingsApprox) break;
        } catch {
          globalThis.clearTimeout(detailTimer);
          map.buildingsApprox = true;
        }
      }
      return map;
    } catch (err) {
      globalThis.clearTimeout(timer);
      lastError = err;
    }
  }
  throw lastError instanceof Error ? lastError : new Error("Overpass no respondió");
}

export async function loadUrbanMap(territory: Territory, muni: MuniMap | undefined, seed: number): Promise<UrbanMap> {
  const cached = await readCache(territory.id);
  if (cached && mapReady(cached)) return cached;
  const center = { lat: muni?.lat ?? territory.lat, lng: muni?.lng ?? territory.lon };
  const radiusM = radiusFor(territory);
  try {
    const osm = await fetchOsm(territory, center, radiusM);
    if (osm.sparse) {
      if (cached && cached.roads.length > 0) return cached;
      const approx = buildApproxMap(territory, muni, seed);
      await writeCache(approx);
      return approx;
    }
    if (osm.buildingsApprox && cached && cached.roads.length > 0 && !cached.buildingsApprox) return cached;
    await writeCache(osm);
    return osm;
  } catch {
    if (cached && cached.roads.length > 0) return cached;
    const approx = buildApproxMap(territory, muni, seed);
    await writeCache(approx);
    return approx;
  }
}

export function metersBetween(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const kx = 111320 * Math.cos((a.lat * Math.PI) / 180);
  const dx = (a.lng - b.lng) * kx;
  const dy = (a.lat - b.lat) * 110540;
  return Math.hypot(dx, dy);
}
