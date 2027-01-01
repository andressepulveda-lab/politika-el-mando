import { LANDMARKS } from "./cityLandmarks";
import { metersBetween, type UrbanBuilding, type UrbanMap } from "./osmUrban";

type SatSource = "google" | "microsoft";

interface SatFile {
  divipola: string;
  google: [string, [number, number][], number | null][];
  microsoft: [string, [number, number][], number | null][];
}

const cache = new Map<string, Promise<SatFile | null>>();

function centroid(ring: [number, number][]) {
  const n = Math.max(1, ring.length);
  return {
    lng: ring.reduce((sum, point) => sum + point[0], 0) / n,
    lat: ring.reduce((sum, point) => sum + point[1], 0) / n,
  };
}

function cellKey(lat: number, lng: number) {
  return `${Math.round(lat * 2000)}:${Math.round(lng * 2000)}`;
}

function loadSat(divipola: string) {
  const hit = cache.get(divipola);
  if (hit) return hit;
  const pending = fetch(`/__cursor/assets/huellas/${divipola}.json`)
    .then(async (response) => {
      if (!response.ok) return null;
      return await response.json() as SatFile;
    })
    .catch(() => null);
  cache.set(divipola, pending);
  return pending;
}

function indexBuildings(buildings: UrbanBuilding[]) {
  const buckets = new Map<string, UrbanBuilding[]>();
  for (const building of buildings) {
    if (building.coords.length < 3) continue;
    const c = centroid(building.coords);
    const key = cellKey(c.lat, c.lng);
    const list = buckets.get(key) ?? [];
    list.push(building);
    buckets.set(key, list);
  }
  return buckets;
}

function overlaps(buckets: Map<string, UrbanBuilding[]>, lat: number, lng: number) {
  const cy = Math.round(lat * 2000);
  const cx = Math.round(lng * 2000);
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const list = buckets.get(`${cy + dy}:${cx + dx}`);
      if (!list) continue;
      for (const building of list) {
        const c = centroid(building.coords);
        // OSM ya ocupa el lote. Entre huellas satelitales el casco urbano deja casas más juntas.
        const gap = !building.source || building.source === "osm" ? 9 : 4.8;
        if (metersBetween(c, { lat, lng }) < gap) return true;
      }
    }
  }
  return false;
}

function nearCenterCount(map: UrbanMap, radius: number, focus = map.center) {
  let n = 0;
  for (const building of map.buildings) {
    if (building.coords.length < 3) continue;
    if (metersBetween(centroid(building.coords), focus) < radius) n += 1;
  }
  return n;
}

function fillFocus(map: UrbanMap) {
  const marks = LANDMARKS.filter((item) => item.divipola === map.divipola);
  const church = marks.find((item) => /catedral|bas[ií]lica|iglesia|parroquia|templo/i.test(item.name));
  if (church && metersBetween(church, map.center) < 1800) return { lat: church.lat, lng: church.lng };
  return map.center;
}

function toBuilding(divipola: string, source: SatSource, ring: [number, number][], height: number | null, index: number): UrbanBuilding {
  const known = typeof height === "number" && height >= 2.4;
  return {
    id: `${source}-${divipola}-${index}`,
    coords: ring,
    levels: known ? Math.max(1, Math.min(16, Math.round(height / 3))) : 1,
    levelsKnown: known,
    heightM: known ? Math.min(48, height) : 0,
    heightKnown: known,
    use: "residential",
    name: null,
    source,
  };
}

export async function mergeSatellite(map: UrbanMap): Promise<UrbanMap> {
  if (map.source !== "osm") return map;
  const osmCount = map.buildings.filter((building) => !building.source || building.source === "osm").length;
  const focus = fillFocus(map);
  const centerCount = nearCenterCount(map, 280, focus);
  const civicCount = nearCenterCount(map, 280, map.center);
  const dense = osmCount >= 36 && centerCount >= 160 && civicCount >= 160;
  const file = await loadSat(map.divipola);
  if (!file) {
    return { ...map, footprints: { osm: osmCount, google: 0, microsoft: 0 } };
  }
  if (dense) {
    const kept: UrbanBuilding[] = map.buildings.map((building) => ({ ...building, source: building.source ?? "osm" }));
    const buckets = indexBuildings(kept);
    let google = 0;
    let microsoft = 0;
    const absorbNear = (rows: SatFile["google"], source: SatSource, around: { lat: number; lng: number }, civic = false) => {
      for (let index = 0; index < rows.length; index++) {
        const ring = rows[index][1];
        if (!ring || ring.length < 3) continue;
        const c = centroid(ring);
        if (metersBetween(c, around) > 700) continue;
        if (kept.length >= 18000 && !(civic && kept.length < 19600)) break;
        if (overlaps(buckets, c.lat, c.lng)) continue;
        const building = toBuilding(map.divipola, source, ring, rows[index][2], index);
        kept.push(building);
        const key = cellKey(c.lat, c.lng);
        const list = buckets.get(key) ?? [];
        list.push(building);
        buckets.set(key, list);
        if (source === "google") google += 1;
        else microsoft += 1;
      }
    };
    absorbNear(file.google ?? [], "google", map.center);
    absorbNear(file.microsoft ?? [], "microsoft", map.center);
    if (metersBetween(focus, map.center) > 180) {
      absorbNear(file.google ?? [], "google", focus, true);
      absorbNear(file.microsoft ?? [], "microsoft", focus, true);
    }
    if (!google && !microsoft) {
      return { ...map, footprints: { osm: osmCount, google: 0, microsoft: 0 } };
    }
    return {
      ...map,
      buildings: kept,
      buildingsFound: Math.max(map.buildingsFound, kept.length),
      footprints: { osm: osmCount, google, microsoft },
      attribution: `${map.attribution}. Huellas satelitales: Google Open Buildings v3 y Microsoft Global ML Building Footprints, solo donde OSM no se traslapa`,
    };
  }
  const kept: UrbanBuilding[] = map.buildings.map((building) => ({ ...building, source: building.source ?? "osm" }));
  const buckets = indexBuildings(kept);
  let google = 0;
  let microsoft = 0;
  const cap = 18000;
  // Puerto Carreño: el casco y su borde llegan más lejos que el radio de dibujo.
  const reach = map.divipola === "99001" ? Math.max(map.radiusM + 200, 3600) : map.radiusM + 200;

  let civicFilled = civicCount;
  const absorb = (rows: SatFile["google"], source: SatSource, around: { lat: number; lng: number }, boxM = reach) => {
    const ranked = rows
      .map((row, index) => ({ row, index, c: row[1] && row[1].length >= 3 ? centroid(row[1]) : null }))
      .filter((item) => item.c)
      .sort((a, b) => metersBetween(a.c!, around) - metersBetween(b.c!, around));
    for (const item of ranked) {
      const ring = item.row[1];
      const c = item.c!;
      const civicDist = metersBetween(c, map.center);
      const aroundDist = metersBetween(c, around);
      if (aroundDist > boxM) continue;
      if (civicDist > reach && metersBetween(c, focus) > 900) continue;
      if (kept.length >= cap && !(civicFilled < 220 && civicDist < 700) && !(aroundDist < 700 && kept.length < cap + 1600)) continue;
      if (kept.length >= cap + 1600) continue;
      if (overlaps(buckets, c.lat, c.lng)) continue;
      const building = toBuilding(map.divipola, source, ring, item.row[2], item.index);
      kept.push(building);
      if (civicDist < 280) civicFilled += 1;
      const key = cellKey(c.lat, c.lng);
      const list = buckets.get(key) ?? [];
      list.push(building);
      buckets.set(key, list);
      if (source === "google") google += 1;
      else microsoft += 1;
    }
  };

  absorb(file.google ?? [], "google", map.center, 800);
  absorb(file.microsoft ?? [], "microsoft", map.center, 800);
  if (metersBetween(focus, map.center) > 180) {
    absorb(file.google ?? [], "google", focus, 800);
    absorb(file.microsoft ?? [], "microsoft", focus, 800);
  }
  absorb(file.google ?? [], "google", map.center);
  absorb(file.microsoft ?? [], "microsoft", map.center);

  return {
    ...map,
    buildings: kept,
    buildingsFound: Math.max(map.buildingsFound, kept.length),
    buildingsApprox: kept.length < 36,
    footprints: { osm: osmCount, google, microsoft },
    attribution: `${map.attribution}. Huellas satelitales: Google Open Buildings v3 y Microsoft Global ML Building Footprints, solo donde OSM no se traslapa`,
  };
}
