import type { UrbanRoad, UrbanWater } from "./osmUrban";
import { IGAC_LLUVIA } from "./igacLluvia";

export const IGAC_CREDIT = "Cartografía base 1:100.000 © IGAC, CC BY 4.0";
export const IGAC_NOTE = "Datos recortados por municipio y simplificados para este mapa.";

export interface IgacLine {
  n?: string;
  t?: string;
  c: [number, number][];
}

export interface IgacPoly {
  n?: string;
  t?: string;
  r: [number, number][][];
}

export interface IgacVia {
  e?: string;
  tv?: string;
  s?: string;
  a?: string;
  c: [number, number][];
}

export interface IgacName {
  n: string;
  t: string;
  p: [number, number];
}

export interface IgacPack {
  id: string;
  d: IgacLine[];
  dd: IgacPoly[];
  a: IgacPoly[];
  v: IgacVia[];
  g: IgacName[];
}

export interface ViaFicha {
  name: string;
  highway: string;
  igac: IgacVia | null;
}

const cache = new Map<string, Promise<IgacPack | null>>();
const CELL = 0.002;
const MATCH_M = 30;

function finitePair(value: unknown): value is [number, number] {
  return Array.isArray(value) && value.length >= 2 && Number.isFinite(value[0]) && Number.isFinite(value[1]);
}

function cleanLine(coords: unknown): [number, number][] | null {
  if (!Array.isArray(coords)) return null;
  const line = coords.filter(finitePair).map((pair) => [pair[0], pair[1]] as [number, number]);
  return line.length >= 2 ? line : null;
}

function cleanRing(coords: unknown): [number, number][] | null {
  if (!Array.isArray(coords)) return null;
  const ring = coords.filter(finitePair).map((pair) => [pair[0], pair[1]] as [number, number]);
  return ring.length >= 4 ? ring : null;
}

function asLines(rows: unknown): IgacLine[] {
  if (!Array.isArray(rows)) return [];
  const out: IgacLine[] = [];
  for (const row of rows) {
    if (!row || typeof row !== "object") continue;
    const item = row as IgacLine;
    const line = cleanLine(item.c);
    if (!line) continue;
    out.push({ c: line, n: item.n, t: item.t });
  }
  return out;
}

function asPolys(rows: unknown): IgacPoly[] {
  if (!Array.isArray(rows)) return [];
  const out: IgacPoly[] = [];
  for (const row of rows) {
    if (!row || typeof row !== "object") continue;
    const item = row as IgacPoly;
    const rings = Array.isArray(item.r) ? item.r.map(cleanRing).filter((ring): ring is [number, number][] => Boolean(ring)) : [];
    if (!rings.length) continue;
    out.push({ r: rings, n: item.n, t: item.t });
  }
  return out;
}

function asVias(rows: unknown): IgacVia[] {
  if (!Array.isArray(rows)) return [];
  const out: IgacVia[] = [];
  for (const row of rows) {
    if (!row || typeof row !== "object") continue;
    const item = row as IgacVia;
    const line = cleanLine(item.c);
    if (!line) continue;
    out.push({ c: line, e: item.e, tv: item.tv, s: item.s, a: item.a });
  }
  return out;
}

function asNames(rows: unknown): IgacName[] {
  if (!Array.isArray(rows)) return [];
  const out: IgacName[] = [];
  for (const row of rows) {
    if (!row || typeof row !== "object") continue;
    const item = row as IgacName;
    if (!item.n || !finitePair(item.p)) continue;
    out.push({ n: item.n, t: item.t || "Sitio", p: [item.p[0], item.p[1]] });
  }
  return out;
}

let indexPromise: Promise<Record<string, string>> | null = null;
const shardCache = new Map<string, Promise<Record<string, Partial<IgacPack>>>>();

function loadIndex() {
  if (!indexPromise) {
    indexPromise = fetch("/__cursor/assets/igac/index.json")
      .then(async (response) => (response.ok ? await response.json() as Record<string, string> : {}))
      .catch(() => ({}));
  }
  return indexPromise;
}

function loadShard(name: string) {
  const hit = shardCache.get(name);
  if (hit) return hit;
  const pending = fetch(`/__cursor/assets/igac/${name}.json`)
    .then(async (response) => (response.ok ? await response.json() as Record<string, Partial<IgacPack>> : {}))
    .catch(() => ({} as Record<string, Partial<IgacPack>>));
  shardCache.set(name, pending);
  return pending;
}

function readPack(divipola: string, raw: Partial<IgacPack> | undefined): IgacPack | null {
  if (!raw) return null;
  return {
    id: divipola,
    d: asLines(raw.d),
    dd: asPolys(raw.dd),
    a: asPolys(raw.a),
    v: asVias(raw.v),
    g: asNames(raw.g),
  };
}

export function loadIgac(divipola: string): Promise<IgacPack | null> {
  const hit = cache.get(divipola);
  if (hit) return hit;
  const pending = loadIndex()
    .then(async (index) => {
      const shard = index[divipola];
      if (!shard) return null;
      const pack = await loadShard(shard);
      return readPack(divipola, pack[divipola]);
    })
    .catch(() => null);
  cache.set(divipola, pending);
  return pending;
}

interface Seg {
  a: [number, number];
  b: [number, number];
}

export interface WaterIndex {
  cells: Map<string, Seg[]>;
  rings: [number, number][][];
}

function addSeg(index: WaterIndex, a: [number, number], b: [number, number]) {
  const minLng = Math.min(a[0], b[0]);
  const maxLng = Math.max(a[0], b[0]);
  const minLat = Math.min(a[1], b[1]);
  const maxLat = Math.max(a[1], b[1]);
  const x0 = Math.floor(minLng / CELL);
  const x1 = Math.floor(maxLng / CELL);
  const y0 = Math.floor(minLat / CELL);
  const y1 = Math.floor(maxLat / CELL);
  for (let x = x0; x <= x1; x++) {
    for (let y = y0; y <= y1; y++) {
      const key = `${x}:${y}`;
      const list = index.cells.get(key);
      if (list) list.push({ a, b });
      else index.cells.set(key, [{ a, b }]);
    }
  }
}

export function indexOsmWaters(waters: UrbanWater[], includeStreams: boolean): WaterIndex {
  const index: WaterIndex = { cells: new Map(), rings: [] };
  for (const water of waters) {
    if (water.coords.length < 2) continue;
    const kind = water.waterway;
    if (!includeStreams && (kind === "stream" || kind === "drain")) continue;
    if (kind === "water") index.rings.push(water.coords);
    for (let i = 1; i < water.coords.length; i++) addSeg(index, water.coords[i - 1], water.coords[i]);
  }
  return index;
}

function distToSeg(lng: number, lat: number, seg: Seg) {
  const kx = 111320 * Math.cos(lat * Math.PI / 180);
  const ax = (seg.a[0] - lng) * kx;
  const ay = (seg.a[1] - lat) * 110540;
  const bx = (seg.b[0] - lng) * kx;
  const by = (seg.b[1] - lat) * 110540;
  const dx = bx - ax;
  const dy = by - ay;
  const length = dx * dx + dy * dy;
  if (length === 0) return Math.hypot(ax, ay);
  const t = Math.max(0, Math.min(1, (-ax * dx - ay * dy) / length));
  return Math.hypot(ax + t * dx, ay + t * dy);
}

export function nearOsmWater(index: WaterIndex, lng: number, lat: number, limit = MATCH_M) {
  const cx = Math.floor(lng / CELL);
  const cy = Math.floor(lat / CELL);
  for (let x = cx - 1; x <= cx + 1; x++) {
    for (let y = cy - 1; y <= cy + 1; y++) {
      const list = index.cells.get(`${x}:${y}`);
      if (!list) continue;
      for (const seg of list) {
        if (distToSeg(lng, lat, seg) <= limit) return true;
      }
    }
  }
  return false;
}

function pointInRing(lng: number, lat: number, ring: [number, number][]) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0];
    const yi = ring[i][1];
    const xj = ring[j][0];
    const yj = ring[j][1];
    const hit = ((yi > lat) !== (yj > lat)) && (lng < ((xj - xi) * (lat - yi)) / ((yj - yi) || 1e-12) + xi);
    if (hit) inside = !inside;
  }
  return inside;
}

export function osmHasWaterBody(index: WaterIndex, ring: [number, number][]) {
  if (ring.length < 4) return false;
  let lng = 0;
  let lat = 0;
  for (const point of ring) {
    lng += point[0];
    lat += point[1];
  }
  lng /= ring.length;
  lat /= ring.length;
  for (const osm of index.rings) {
    if (pointInRing(lng, lat, osm)) return true;
  }
  return nearOsmWater(index, lng, lat, 40);
}

/** Parte el trazo IGAC y deja solo los tramos a más de 30 m del agua que OSM ya dibuja. */
export function complementLines(lines: IgacLine[], index: WaterIndex | null): IgacLine[] {
  if (!index || index.cells.size === 0) return lines;
  const out: IgacLine[] = [];
  for (const line of lines) {
    let run: [number, number][] = [];
    const flush = () => {
      if (run.length >= 2) out.push({ c: run, n: line.n, t: line.t });
      run = [];
    };
    for (let i = 1; i < line.c.length; i++) {
      const a = line.c[i - 1];
      const b = line.c[i];
      const midLng = (a[0] + b[0]) / 2;
      const midLat = (a[1] + b[1]) / 2;
      if (nearOsmWater(index, midLng, midLat)) {
        flush();
        continue;
      }
      if (!run.length) run.push(a);
      run.push(b);
    }
    flush();
  }
  return out;
}

export function complementPolys(polys: IgacPoly[], index: WaterIndex | null): IgacPoly[] {
  if (!index || (index.cells.size === 0 && index.rings.length === 0)) return polys;
  return polys.filter((poly) => poly.r.some((ring) => !osmHasWaterBody(index, ring)));
}

function distToLine(lng: number, lat: number, line: [number, number][]) {
  let best = Infinity;
  for (let i = 1; i < line.length; i++) {
    best = Math.min(best, distToSeg(lng, lat, { a: line[i - 1], b: line[i] }));
  }
  return best;
}

export function nearestRoad(roads: UrbanRoad[], lat: number, lng: number, limit = 28): UrbanRoad | null {
  let best: UrbanRoad | null = null;
  let bestD = limit;
  for (const road of roads) {
    if (road.coords.length < 2) continue;
    const dist = distToLine(lng, lat, road.coords);
    if (dist < bestD) {
      bestD = dist;
      best = road;
    }
  }
  return best;
}

export function matchVia(road: UrbanRoad, vias: IgacVia[]): IgacVia | null {
  if (!vias.length || road.coords.length < 2) return null;
  const samples = [
    road.coords[0],
    road.coords[Math.floor(road.coords.length / 2)],
    road.coords[road.coords.length - 1],
  ];
  let best: IgacVia | null = null;
  let bestHits = 0;
  let bestD = MATCH_M + 10;
  for (const via of vias) {
    let hits = 0;
    let dist = 0;
    for (const sample of samples) {
      const d = distToLine(sample[0], sample[1], via.c);
      dist += d;
      if (d <= 40) hits += 1;
    }
    if (hits > bestHits || (hits === bestHits && hits > 0 && dist < bestD)) {
      bestHits = hits;
      bestD = dist;
      best = via;
    }
  }
  return bestHits >= 2 ? best : null;
}

export function viaSufreLluvia(via: IgacVia | null) {
  if (!via) return false;
  return via.s === "Sin pavimentar" || via.a === "Transitable en tiempo seco";
}

export function textoVia(ficha: ViaFicha) {
  const partes = [ficha.name || "Vía sin nombre en OSM", `OSM: ${ficha.highway}`];
  if (!ficha.igac) {
    partes.push("La capa IGAC 1:100.000 no tiene una vía coincidente en este punto.");
    return partes.join(" · ");
  }
  if (ficha.igac.e) partes.push(ficha.igac.e);
  if (ficha.igac.tv) partes.push(ficha.igac.tv);
  if (ficha.igac.s) partes.push(ficha.igac.s === "Sin pavimentar" ? "Destapada" : ficha.igac.s);
  if (ficha.igac.a) partes.push(ficha.igac.a);
  partes.push(IGAC_CREDIT);
  return partes.join(" · ");
}

export function lluviaIgac(divipola: string) {
  return IGAC_LLUVIA[divipola] ?? null;
}

export function textoLluviaIgac(divipola: string) {
  const row = lluviaIgac(divipola);
  if (!row) return null;
  const partes: string[] = [];
  if (row.sinPavimentar > 0) {
    partes.push(`${row.sinPavimentar} ${row.sinPavimentar === 1 ? "tramo" : "tramos"} sin pavimentar`);
  }
  if (row.soloSeco > 0) {
    partes.push(`${row.soloSeco} ${row.soloSeco === 1 ? "tramo transitable" : "tramos transitables"} solo en tiempo seco`);
  }
  if (!partes.length) return null;
  const ejes = row.ejes.length ? ` Ejes: ${row.ejes.join(", ")}.` : "";
  return `IGAC 1:100.000 registra ${partes.join(" y ")}.${ejes}`;
}

export function lineMid(line: [number, number][]) {
  const point = line[Math.floor(line.length / 2)] ?? line[0];
  return { lng: point[0], lat: point[1] };
}

export interface IgacDraw {
  drains: IgacLine[];
  agua: IgacPoly[];
  doble: IgacPoly[];
}

const drawCache = new WeakMap<IgacPack, { waters: UrbanWater[] | null; streams: boolean; draw: IgacDraw }>();

/** Deja solo el agua IGAC que el mapa todavía no dibuja con OSM. Se calcula una vez por carga. */
export function igacComplement(pack: IgacPack, waters: UrbanWater[] | null, includeStreams: boolean): IgacDraw {
  const hit = drawCache.get(pack);
  if (hit && hit.waters === waters && hit.streams === includeStreams) return hit.draw;
  const osm = waters ? indexOsmWaters(waters, includeStreams) : null;
  const draw = {
    drains: complementLines(pack.d, osm),
    agua: complementPolys(pack.a, osm),
    doble: complementPolys(pack.dd, osm),
  };
  drawCache.set(pack, { waters, streams: includeStreams, draw });
  return draw;
}
