import type { Territory } from "../types";
import type { MuniMap } from "./territorio";
import { mergeSatellite } from "./satFootprints";
import { clipUrbanMap, pointInRings } from "./muniClip";

export type PoiKind = "school" | "hospital" | "clinic" | "fire" | "police" | "square" | "park" | "townhall" | "church" | "salon" | "coliseo" | "market" | "pharmacy" | "bank" | "supermarket" | "station";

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
  levelsKnown?: boolean;
  heightM?: number;
  heightKnown?: boolean;
  use: "residential" | "commercial" | "industrial" | "civic" | "church";
  name: string | null;
  building?: string;
  shop?: string | null;
  amenity?: string | null;
  source?: "osm" | "google" | "microsoft";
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
  buildingsFound: number;
  buildingsTruncated: boolean;
  dane: { lat: number; lng: number };
  centerSource: "dane" | "osm";
  seats: UrbanPlace[];
  footprints?: { osm: number; google: number; microsoft: number };
}

const CACHE_DB = "politika-osm-urban";
const CACHE_STORE = "cabeceras";
const CACHE_VER = "v12";
const ENDPOINTS = [
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
  "https://overpass.openstreetmap.fr/api/interpreter",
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
  way["waterway"~"river|stream|canal|drain|riverbank"](around:${riverR},${lat},${lng});
  way["natural"="coastline"](around:${riverR},${lat},${lng});
  way["natural"="water"](around:${radius},${lat},${lng});
  way["natural"="bay"](around:${riverR},${lat},${lng});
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
  node["amenity"~"pharmacy|bank|bus_station"](around:${radius},${lat},${lng});
  node["shop"~"chemist|supermarket"](around:${radius},${lat},${lng});
  node["railway"="station"](around:${radius},${lat},${lng});
  node["place"~"city|town|village"](around:${Math.max(radius, 5200)},${lat},${lng});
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
  members?: { type: string; role: string; geometry?: { lat: number; lon: number }[] }[];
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
  if (tags.leisure === "park") return "park";
  if (tags.place === "square") return "square";
  if (tags.amenity === "place_of_worship" || tags.building === "church" || tags.building === "cathedral") return "church";
  if (tags.amenity === "community_centre") return "salon";
  if (tags.leisure === "sports_centre") return "coliseo";
  if (tags.amenity === "marketplace") return "market";
  if (tags.amenity === "pharmacy" || tags.shop === "chemist") return "pharmacy";
  if (tags.amenity === "bank") return "bank";
  if (tags.shop === "supermarket") return "supermarket";
  if (tags.amenity === "bus_station" || tags.railway === "station" || tags.public_transport === "station") return "station";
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
  if (kind === "market") return "Plaza de mercado";
  if (kind === "pharmacy") return "Droguería";
  if (kind === "bank") return "Banco";
  if (kind === "supermarket") return "Supermercado";
  if (kind === "station") return "Estación";
  if (kind === "park") return "Parque";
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

function foldName(value: string) {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function pickSeat(territory: Territory, dane: { lat: number; lng: number }, seats: UrbanPlace[], rings?: [number, number][][]) {
  const local = rings?.length ? seats.filter((seat) => pointInRings(seat.lng, seat.lat, rings)) : seats;
  const want = foldName(territory.name);
  const named = local.filter((seat) => foldName(seat.name) === want);
  const pool = named.length ? named : local.filter((seat) => metersBetween(seat, dane) < 4500);
  if (!pool.length) return null;
  return [...pool].sort((a, b) => metersBetween(a, dane) - metersBetween(b, dane))[0] ?? null;
}

function parseOverpass(divipola: string, center: { lat: number; lng: number }, radiusM: number, data: OverpassResponse): UrbanMap {
  const roads: UrbanRoad[] = [];
  const waters: UrbanWater[] = [];
  const pois: UrbanPoi[] = [];
  const seats: UrbanPlace[] = [];
  for (const el of data.elements ?? []) {
    const tags = el.tags ?? {};
    if (el.type === "node" && el.lat != null && el.lon != null && (tags.place === "city" || tags.place === "town" || tags.place === "village") && tags.name) {
      seats.push({ id: `s${el.id}`, name: tags.name, lat: el.lat, lng: el.lon });
    }
    if (el.type === "way" && tags.highway && el.geometry?.length) {
      roads.push({
        id: `w${el.id}`,
        name: tags.name ?? null,
        highway: tags.highway,
        bridge: tags.bridge === "yes",
        coords: simplify(wayCoords(el)),
      });
    }
    if (el.type === "way" && el.geometry?.length && (tags.waterway || tags.natural === "coastline" || tags.natural === "water" || tags.natural === "bay")) {
      const waterway = tags.natural === "coastline"
        ? "coastline"
        : tags.natural === "water" || tags.natural === "bay" || tags.waterway === "riverbank"
          ? "water"
          : tags.waterway;
      waters.push({
        id: `r${el.id}`,
        name: tags.name ?? null,
        waterway,
        coords: simplify(wayCoords(el), waterway === "water" || waterway === "coastline" ? 0.00012 : 0.00008),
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
    buildingsFound: 0,
    buildingsTruncated: false,
    dane: center,
    centerSource: "dane",
    seats,
  };
  map.blocks = makeBlocks(map, hash32(divipola));
  return map;
}

function buildingLevels(tags: Record<string, string>, use: UrbanBuilding["use"]) {
  const tagged = Number(tags["building:levels"]);
  const height = Number(String(tags.height ?? tags["building:height"] ?? "").replace(",", ".").replace(/[^\d.]/g, ""));
  const heightKnown = Number.isFinite(height) && height >= 2.4;
  if (Number.isFinite(tagged) && tagged > 0) {
    const levels = Math.max(1, Math.min(16, Math.round(tagged)));
    return { levels, known: true, heightM: heightKnown ? Math.min(48, height) : levels * 3.05, heightKnown: true };
  }
  if (heightKnown) {
    return { levels: Math.max(1, Math.min(16, Math.round(height / 3))), known: true, heightM: Math.min(48, height), heightKnown: true };
  }
  return { levels: use === "commercial" ? 2 : 1, known: false, heightM: 0, heightKnown: false };
}

function relationRing(el: OverpassElement): [number, number][] | null {
  const outers = (el.members ?? []).filter((member) => (member.role === "outer" || member.role === "") && (member.geometry?.length ?? 0) >= 3);
  if (!outers.length) return null;
  outers.sort((a, b) => (b.geometry?.length ?? 0) - (a.geometry?.length ?? 0));
  return (outers[0].geometry ?? []).map((point) => [point.lon, point.lat] as [number, number]);
}

function pushBuilding(buildings: UrbanBuilding[], id: string, coords: [number, number][], tags: Record<string, string>) {
  if (coords.length < 3) return;
  const use = buildingUse(tags);
  const height = buildingLevels(tags, use);
  buildings.push({
    id,
    coords,
    levels: height.levels,
    levelsKnown: height.known,
    heightM: height.heightM,
    heightKnown: height.heightKnown,
    use,
    name: tags.name ?? tags.brand ?? null,
    building: tags.building,
    shop: tags.shop ?? null,
    amenity: tags.amenity ?? null,
  });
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

function fabricOf(buildings: UrbanBuilding[], origin: { lat: number; lng: number }) {
  const cell = 160;
  const kx = 111320 * Math.cos((origin.lat * Math.PI) / 180);
  const buckets = new Map<string, { lat: number; lng: number; n: number }>();
  for (const building of buildings) {
    if (building.coords.length < 3) continue;
    const c = centroid(building.coords);
    if (metersBetween(c, origin) > 1800) continue;
    const x = Math.round(((c.lng - origin.lng) * kx) / cell);
    const y = Math.round(((c.lat - origin.lat) * 110540) / cell);
    const key = `${x}:${y}`;
    const hit = buckets.get(key) ?? { lat: 0, lng: 0, n: 0 };
    hit.lat += c.lat;
    hit.lng += c.lng;
    hit.n += 1;
    buckets.set(key, hit);
  }
  let best: { lat: number; lng: number; n: number } | null = null;
  for (const hit of buckets.values()) {
    if (!best || hit.n > best.n) best = hit;
  }
  if (!best || best.n < 10) return origin;
  return { lat: best.lat / best.n, lng: best.lng / best.n };
}

function attachCityDetail(map: UrbanMap, data: OverpassResponse) {
  const buildings: UrbanBuilding[] = [];
  const landuses: UrbanLanduse[] = [];
  const places: UrbanPlace[] = [];
  for (const el of data.elements ?? []) {
    const tags = el.tags ?? {};
    if (el.type === "way" && tags.building && el.geometry && el.geometry.length >= 3) {
      pushBuilding(buildings, `b${el.id}`, wayCoords(el), tags);
    } else if (el.type === "relation" && tags.building) {
      const ring = relationRing(el);
      if (ring) pushBuilding(buildings, `r${el.id}`, ring, tags);
    } else if ((el.type === "way" || el.type === "relation") && tags.amenity === "marketplace") {
      const ring = el.type === "relation" ? relationRing(el) : wayCoords(el);
      if (ring && ring.length >= 3 && !buildings.some((item) => item.id === `b${el.id}` || item.id === `r${el.id}`)) {
        pushBuilding(buildings, `m${el.id}`, ring, { ...tags, building: tags.building ?? "retail", name: tags.name ?? "Plaza de mercado" });
      }
    }
    const kind = poiKind(tags);
    if (kind && (kind === "pharmacy" || kind === "bank" || kind === "supermarket" || kind === "station" || kind === "market" || kind === "townhall")) {
      const already = map.pois.some((poi) => poi.id === `n${el.id}` || poi.id === `w${el.id}` || poi.id === `r${el.id}`);
      if (!already && el.type === "node" && el.lat != null && el.lon != null) {
        map.pois.push({ id: `n${el.id}`, kind, name: tags.name ?? tags.brand ?? fallbackName(kind), lat: el.lat, lng: el.lon });
      } else if (!already && el.geometry?.length) {
        const c = centroid(wayCoords(el));
        map.pois.push({ id: `w${el.id}`, kind, name: tags.name ?? tags.brand ?? fallbackName(kind), lat: c.lat, lng: c.lng });
      } else if (!already && el.type === "relation") {
        const ring = relationRing(el);
        if (ring) {
          const c = centroid(ring);
          map.pois.push({ id: `r${el.id}`, kind, name: tags.name ?? fallbackName(kind), lat: c.lat, lng: c.lng });
        }
      }
    }
    const land = landKind(tags);
    if (el.type === "way" && land && el.geometry && el.geometry.length >= 3) {
      landuses.push({ id: `l${el.id}`, kind: land, coords: wayCoords(el) });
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
  const merged = new Map(map.buildings.map((item) => [item.id, item]));
  for (const item of buildings) merged.set(item.id, item);
  const all = [...merged.values()];
  const fabric = fabricOf(all, map.center);
  all.sort((a, b) => {
    const ca = centroid(a.coords);
    const cb = centroid(b.coords);
    return metersBetween(fabric, ca) - metersBetween(fabric, cb);
  });
  map.buildingsFound = all.length;
  const civic = all.filter((item) => item.use === "church" || item.use === "civic" || item.amenity === "marketplace" || item.amenity === "townhall" || /catedral|bas[ií]lica|alcald|mercado|galer/i.test(item.name ?? ""));
  const nearest = all.slice(0, 14000);
  const kept = new Map(nearest.map((item) => [item.id, item]));
  for (const item of civic) kept.set(item.id, item);
  map.buildings = [...kept.values()];
  map.buildingsTruncated = all.length > map.buildings.length;
  map.landuses = landuses.slice(0, 220);
  map.places = places.slice(0, 24);
  map.buildingsApprox = map.buildings.length < 36;
}

function cityDetailQuery(lat: number, lng: number, radius: number) {
  const r = Math.min(radius, 2800);
  return `[out:json][timeout:50];
(
  way["building"](around:${r},${lat},${lng});
  relation["building"](around:${r},${lat},${lng});
  way["amenity"="marketplace"](around:${r},${lat},${lng});
  relation["amenity"="marketplace"](around:${r},${lat},${lng});
  node["amenity"~"pharmacy|bank|marketplace|bus_station|townhall"](around:${r},${lat},${lng});
  way["amenity"~"pharmacy|bank|townhall"](around:${r},${lat},${lng});
  node["shop"~"chemist|supermarket"](around:${r},${lat},${lng});
  way["shop"="supermarket"](around:${r},${lat},${lng});
  node["railway"="station"](around:${r},${lat},${lng});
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
    buildingsFound: 0,
    buildingsTruncated: false,
    dane: center,
    centerSource: "dane",
    seats: [],
  };
  map.blocks = makeBlocks(map, seed || Math.floor(next() * 1e9));
  map.pois.push({ id: "church", kind: "church", name: "Iglesia de la plaza (aproximada)", lat: center.lat + 0.00035, lng: center.lng + 0.0002 });
  return map;
}

async function pullMap(url: string, territory: Territory, center: { lat: number; lng: number }, radiusM: number, dane: { lat: number; lng: number }): Promise<UrbanMap> {
  const ctrl = new AbortController();
  const timer = globalThis.setTimeout(() => ctrl.abort(), 14000);
  try {
    const data = await postOverpass(url, overpassQuery(center.lat, center.lng, radiusM), ctrl.signal);
    globalThis.clearTimeout(timer);
    if (!data.elements?.length) throw new Error("Overpass vacío");
    const map = parseOverpass(territory.id, center, radiusM, data);
    map.dane = dane;
    map.centerSource = metersBetween(center, dane) > 180 ? "osm" : "dane";
    const detailUrls = [url, ...ENDPOINTS.filter((item) => item !== url)];
    const radii = [Math.min(radiusM, 2800), Math.min(radiusM, 1500)];
    for (const detailRadius of radii) {
      let detailOk = false;
      for (const detailUrl of detailUrls) {
        const detailCtrl = new AbortController();
        const detailTimer = globalThis.setTimeout(() => detailCtrl.abort(), 22000);
        try {
          const detail = await postOverpass(detailUrl, cityDetailQuery(center.lat, center.lng, detailRadius), detailCtrl.signal);
          globalThis.clearTimeout(detailTimer);
          attachCityDetail(map, detail);
          detailOk = true;
          break;
        } catch {
          globalThis.clearTimeout(detailTimer);
        }
      }
      if (detailOk) break;
    }
    return map;
  } catch (err) {
    globalThis.clearTimeout(timer);
    throw err;
  }
}

async function fetchOsm(territory: Territory, dane: { lat: number; lng: number }, radiusM: number, rings?: [number, number][][]): Promise<UrbanMap> {
  let lastError: unknown = null;
  for (const url of ENDPOINTS) {
    try {
      const first = await pullMap(url, territory, dane, radiusM, dane);
      const seat = pickSeat(territory, dane, first.seats, rings);
      if (!seat || metersBetween(seat, dane) <= 220) return first;
      let seated: UrbanMap | null = null;
      for (let attempt = 0; attempt < 2 && !seated; attempt++) {
        try {
          const next = await pullMap(url, territory, { lat: seat.lat, lng: seat.lng }, radiusM, dane);
          if (next.roads.length > 0) seated = next;
        } catch {
          /* retry once: the cabecera map stays if the urban seat still fails */
        }
      }
      if (!seated) return first;
      const fabric = fabricOf(seated.buildings, seated.center);
      if (metersBetween(fabric, seated.center) > 520 || seated.buildingsTruncated) {
        const detailUrls = [url, ...ENDPOINTS.filter((item) => item !== url)];
        for (const detailUrl of detailUrls) {
          const detailCtrl = new AbortController();
          const detailTimer = globalThis.setTimeout(() => detailCtrl.abort(), 22000);
          try {
            const detail = await postOverpass(detailUrl, cityDetailQuery(fabric.lat, fabric.lng, Math.min(radiusM, 1800)), detailCtrl.signal);
            globalThis.clearTimeout(detailTimer);
            attachCityDetail(seated, detail);
            break;
          } catch {
            globalThis.clearTimeout(detailTimer);
          }
        }
      }
      return seated;
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError instanceof Error ? lastError : new Error("Overpass no respondió");
}

function ensureApproxCivic(map: UrbanMap): UrbanMap {
  const hasSquare = map.pois.some((poi) => poi.kind === "square");
  const hasChurch = map.pois.some((poi) => poi.kind === "church") || map.buildings.some((item) => item.use === "church");
  if (hasSquare && hasChurch) return map;
  const next = { ...map, pois: [...map.pois] };
  if (!hasSquare) {
    next.pois.push({
      id: "plaza-aproximada",
      kind: "square",
      name: "Plaza principal aproximada",
      lat: next.center.lat,
      lng: next.center.lng,
    });
  }
  if (!hasChurch) {
    next.pois.push({
      id: "iglesia-aproximada",
      kind: "church",
      name: "Iglesia de la plaza (aproximada)",
      lat: next.center.lat + 0.00035,
      lng: next.center.lng + 0.0002,
    });
  }
  return next;
}

async function withCivic(map: UrbanMap) {
  return ensureApproxCivic(await mergeSatellite(map));
}

async function finishMap(map: UrbanMap, muni: MuniMap | undefined) {
  return clipUrbanMap(await withCivic(map), muni?.rings);
}

let urbanIndex: Promise<Set<string>> | null = null;

function staticUrbanIds() {
  urbanIndex ??= fetch("/data/urban/index.json")
    .then(async (response) => response.ok ? new Set(await response.json() as string[]) : new Set<string>())
    .catch(() => new Set<string>());
  return urbanIndex;
}

async function readStaticUrban(divipola: string): Promise<UrbanMap | null> {
  const ids = await staticUrbanIds();
  if (!ids.has(divipola)) return null;
  try {
    const response = await fetch(`/data/urban/${divipola}.json`);
    if (!response.ok) return null;
    const map = await response.json() as UrbanMap;
    return mapReady(map) ? map : null;
  } catch {
    return null;
  }
}

export async function loadUrbanMap(territory: Territory, muni: MuniMap | undefined, seed: number): Promise<UrbanMap> {
  const cached = await readCache(territory.id);
  if (cached && mapReady(cached)) return finishMap(cached, muni);
  const packed = await readStaticUrban(territory.id);
  if (packed) {
    await writeCache(packed);
    return finishMap(packed, muni);
  }
  const center = { lat: muni?.lat ?? territory.lat, lng: muni?.lng ?? territory.lon };
  const radiusM = radiusFor(territory);
  try {
    const osm = await fetchOsm(territory, center, radiusM, muni?.rings);
    if (osm.sparse && osm.roads.length < 8) {
      if (cached && cached.roads.length > 0 && cached.source === "osm") return finishMap(cached, muni);
      const approx = buildApproxMap(territory, muni, seed);
      await writeCache(approx);
      return clipUrbanMap(ensureApproxCivic(approx), muni?.rings);
    }
    if (osm.buildingsApprox && cached && cached.roads.length > 0 && !cached.buildingsApprox) return finishMap(cached, muni);
    await writeCache(osm);
    return finishMap(osm, muni);
  } catch {
    if (cached && cached.roads.length > 0) return finishMap(cached, muni);
    const approx = buildApproxMap(territory, muni, seed);
    await writeCache(approx);
    return clipUrbanMap(ensureApproxCivic(approx), muni?.rings);
  }
}

export function metersBetween(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const kx = 111320 * Math.cos((a.lat * Math.PI) / 180);
  const dx = (a.lng - b.lng) * kx;
  const dy = (a.lat - b.lat) * 110540;
  return Math.hypot(dx, dy);
}
