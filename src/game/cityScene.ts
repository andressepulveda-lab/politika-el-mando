import type { CityState } from "./citySim";
import { nearestSector } from "./citySim";
import type { SpriteKind } from "./citySprites";
import { isDrivable, metersBetween, type UrbanMap } from "./osmUrban";

export interface SceneBuilding {
  id: string;
  lat: number;
  lng: number;
  kind: SpriteKind;
  variant: number;
  scale: number;
}

export interface SceneBlock {
  lat: number;
  lng: number;
  n: number;
  kind: SpriteKind;
  scale: number;
}

interface RoadPoint {
  lat: number;
  lng: number;
  dx: number;
  dy: number;
  half: number;
}

const CELL_M = 18;

function hash(text: string) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function centroid(coords: [number, number][]) {
  const n = Math.max(1, coords.length);
  return {
    lng: coords.reduce((s, p) => s + p[0], 0) / n,
    lat: coords.reduce((s, p) => s + p[1], 0) / n,
  };
}

function kindOf(use: UrbanMap["buildings"][number]["use"], levels: number): SpriteKind {
  if (use === "church") return "church";
  if (use === "civic") return "school";
  if (use === "commercial") return levels >= 4 ? "tower" : "shop";
  if (use === "industrial") return "tower";
  return levels >= 4 ? "tower" : "house";
}

function roadHalf(highway: string) {
  if (highway === "trunk" || highway === "primary") return 8;
  if (highway === "secondary" || highway === "tertiary") return 6.5;
  return 5.2;
}

function keyOf(lat: number, lng: number, originLat: number) {
  const kx = 111320 * Math.cos((originLat * Math.PI) / 180);
  const x = Math.floor((lng * kx) / CELL_M);
  const y = Math.floor((lat * 110540) / CELL_M);
  return `${x}:${y}`;
}

function buildRoadIndex(map: UrbanMap) {
  const index = new Map<string, RoadPoint[]>();
  for (const road of map.roads) {
    if (!isDrivable(road.highway) || road.coords.length < 2) continue;
    const half = roadHalf(road.highway);
    for (let i = 0; i < road.coords.length; i++) {
      const [lng, lat] = road.coords[i];
      const prev = road.coords[Math.max(0, i - 1)];
      const next = road.coords[Math.min(road.coords.length - 1, i + 1)];
      const point = { lat, lng, dx: next[0] - prev[0], dy: next[1] - prev[1], half };
      const key = keyOf(lat, lng, map.center.lat);
      const bucket = index.get(key);
      if (bucket) bucket.push(point);
      else index.set(key, [point]);
    }
  }
  return index;
}

function nearestRoad(index: Map<string, RoadPoint[]>, lat: number, lng: number, originLat: number) {
  const kx = 111320 * Math.cos((originLat * Math.PI) / 180);
  const cx = Math.floor((lng * kx) / CELL_M);
  const cy = Math.floor((lat * 110540) / CELL_M);
  let best: RoadPoint | null = null;
  let bestD = 56;
  for (let ix = cx - 2; ix <= cx + 2; ix++) {
    for (let iy = cy - 2; iy <= cy + 2; iy++) {
      const bucket = index.get(`${ix}:${iy}`);
      if (!bucket) continue;
      for (const point of bucket) {
        const d = metersBetween({ lat, lng }, point);
        if (d < bestD) {
          bestD = d;
          best = point;
        }
      }
    }
  }
  return best ? { point: best, dist: bestD } : null;
}

function offsetFromRoad(lat: number, hit: { point: RoadPoint; dist: number }, side: number, extra: number) {
  const kx = 111320 * Math.cos((lat * Math.PI) / 180);
  const mx = hit.point.dx * kx;
  const my = hit.point.dy * 110540;
  const len = Math.hypot(mx, my) || 1;
  const px = -my / len;
  const py = mx / len;
  const meters = hit.point.half + extra;
  const dLat = (py * meters) / 110540;
  const dLng = (px * meters) / kx;
  const sign = side >= 0 ? 1 : -1;
  return { lat: hit.point.lat + dLat * sign, lng: hit.point.lng + dLng * sign };
}

export function buildScene(map: UrbanMap, city: CityState | null | undefined) {
  const roads = buildRoadIndex(map);
  const buildings: SceneBuilding[] = [];
  const occupied = new Set<string>();

  const remember = (lat: number, lng: number) => {
    occupied.add(keyOf(lat, lng, map.center.lat));
  };
  const taken = (lat: number, lng: number) => occupied.has(keyOf(lat, lng, map.center.lat));

  const waterCells = new Set<string>();
  for (const water of map.waters) {
    for (const [lng, lat] of water.coords) {
      const key = keyOf(lat, lng, map.center.lat);
      waterCells.add(key);
      const [x, y] = key.split(":").map(Number);
      waterCells.add(`${x + 1}:${y}`);
      waterCells.add(`${x - 1}:${y}`);
      waterCells.add(`${x}:${y + 1}`);
      waterCells.add(`${x}:${y - 1}`);
    }
  }

  const push = (item: SceneBuilding, force = false, roadside = false) => {
    const hit = nearestRoad(roads, item.lat, item.lng, map.center.lat);
    let lat = item.lat;
    let lng = item.lng;
    const civic = item.kind === "church" || item.kind === "school" || item.kind === "hospital";
    if (!roadside && hit && hit.dist < hit.point.half + 7 && !civic) {
      const moved = offsetFromRoad(item.lat, hit, hash(item.id) % 2 === 0 ? 1 : -1, 10);
      lat = moved.lat;
      lng = moved.lng;
    }
    if (!force && (taken(lat, lng) || waterCells.has(keyOf(lat, lng, map.center.lat)))) return false;
    if (!civic && hit && metersBetween({ lat, lng }, hit.point) < hit.point.half + 6) return false;
    buildings.push({ ...item, lat, lng });
    remember(lat, lng);
    return true;
  };

  if (!map.buildingsApprox && map.buildings.length >= 36) {
    for (const building of map.buildings) {
      const c = centroid(building.coords);
      const sector = city ? nearestSector(city, c.lat, c.lng) : null;
      const kind = kindOf(building.use, building.levels + (sector && sector.level > 3 ? 1 : 0));
      push({
        id: building.id,
        lat: c.lat,
        lng: c.lng,
        kind,
        variant: hash(building.id) % 3,
        scale: kind === "church" ? 2.35 : 1.12 + Math.min(0.34, building.levels * 0.05),
      }, true);
    }
  }

  let n = hash(map.divipola);
  const next = () => {
    n ^= n << 13;
    n ^= n >>> 17;
    n ^= n << 5;
    return (n >>> 0) / 4294967296;
  };

  const focus = buildings.length
    ? {
        lat: buildings.reduce((sum, item) => sum + item.lat, 0) / buildings.length,
        lng: buildings.reduce((sum, item) => sum + item.lng, 0) / buildings.length,
      }
    : map.pois.find((poi) => poi.kind === "square") ?? map.center;

  const churches = map.pois.filter((poi) => poi.kind === "church");
  const namedChurch = churches.filter((poi) => /catedral|bas[ií]lica|parroquia/i.test(poi.name));
  const churchPool = namedChurch.length ? namedChurch : churches;
  const church = [...churchPool].sort((a, b) => metersBetween(a, focus) - metersBetween(b, focus))[0];
  const civic = church && metersBetween(church, focus) < 1800
    ? { lat: church.lat, lng: church.lng }
    : focus;

  const large = map.buildings.length > 700;
  const cap = large ? 6400 : 5600;
  const reach = large ? 3800 : Math.max(3200, map.radiusM);
  let placed = 0;
  const ordered = [...map.roads].sort((a, b) => {
    const am = a.coords[Math.floor(a.coords.length / 2)];
    const bm = b.coords[Math.floor(b.coords.length / 2)];
    return metersBetween(focus, { lat: am[1], lng: am[0] }) - metersBetween(focus, { lat: bm[1], lng: bm[0] });
  });
  for (const road of ordered) {
    if (!isDrivable(road.highway) || road.coords.length < 2) continue;
    if (road.highway === "motorway" || road.highway === "trunk") continue;
    const mid = road.coords[Math.floor(road.coords.length / 2)];
    if (metersBetween(focus, { lat: mid[1], lng: mid[0] }) > reach) continue;
    for (let i = 0; i < road.coords.length - 1 && placed < cap; i++) {
      const a = road.coords[i];
      const b = road.coords[i + 1];
      const span = metersBetween({ lat: a[1], lng: a[0] }, { lat: b[1], lng: b[0] });
      const steps = Math.max(1, Math.floor(span / 12));
      for (let s = 0; s < steps && placed < cap; s++) {
        const t = (s + 0.5) / steps;
        const lat = a[1] + (b[1] - a[1]) * t;
        const lng = a[0] + (b[0] - a[0]) * t;
        const hit = {
          point: { lat, lng, dx: b[0] - a[0], dy: b[1] - a[1], half: roadHalf(road.highway) },
          dist: 0,
        };
        for (const side of [1, -1]) {
          if (placed >= cap) break;
          const roll = next();
          for (const row of [0, 1]) {
            if (placed >= cap) break;
            const spot = offsetFromRoad(lat, hit, side, 14 + row * 13);
            const near = nearestRoad(roads, spot.lat, spot.lng, map.center.lat);
            if (near && near.dist < near.point.half + 6) continue;
            if (taken(spot.lat, spot.lng) || waterCells.has(keyOf(spot.lat, spot.lng, map.center.lat))) continue;
            const downtown = metersBetween(spot, civic) < 360;
            const ok = push({
              id: `infill-${road.id}-${i}-${s}-${side}-${row}`,
              lat: spot.lat,
              lng: spot.lng,
              kind: downtown
                ? (roll > 0.58 ? "shop" : roll > 0.34 ? "tower" : "house")
                : roll > 0.86 ? "shop" : roll > 0.78 ? "tower" : "house",
              variant: Math.floor(next() * 3),
              scale: 1.12 + next() * 0.14,
            }, false, true);
            if (ok) placed += 1;
          }
        }
      }
    }
  }

  const outer = [...ordered].reverse();
  for (const road of outer) {
    if (!isDrivable(road.highway) || road.coords.length < 2) continue;
    if (road.highway === "motorway" || road.highway === "trunk") continue;
    const mid = road.coords[Math.floor(road.coords.length / 2)];
    const dist = metersBetween(focus, { lat: mid[1], lng: mid[0] });
    if (dist < 700 || dist > reach) continue;
    for (let i = 0; i < road.coords.length - 1; i++) {
      const a = road.coords[i];
      const b = road.coords[i + 1];
      const span = metersBetween({ lat: a[1], lng: a[0] }, { lat: b[1], lng: b[0] });
      const steps = Math.max(1, Math.floor(span / 28));
      for (let s = 0; s < steps; s++) {
        const t = (s + 0.5) / steps;
        const lat = a[1] + (b[1] - a[1]) * t;
        const lng = a[0] + (b[0] - a[0]) * t;
        const hit = {
          point: { lat, lng, dx: b[0] - a[0], dy: b[1] - a[1], half: roadHalf(road.highway) },
          dist: 0,
        };
        for (const side of [1, -1]) {
          const spot = offsetFromRoad(lat, hit, side, 15);
          const near = nearestRoad(roads, spot.lat, spot.lng, map.center.lat);
          if (near && near.dist < near.point.half + 6) continue;
          if (taken(spot.lat, spot.lng) || waterCells.has(keyOf(spot.lat, spot.lng, map.center.lat))) continue;
          push({
            id: `edge-${road.id}-${i}-${s}-${side}`,
            lat: spot.lat,
            lng: spot.lng,
            kind: next() > 0.84 ? "shop" : "house",
            variant: Math.floor(next() * 3),
            scale: 1.1 + next() * 0.12,
          }, false, true);
        }
      }
    }
  }

  for (const poi of map.pois) {
    const kind = poi.kind === "clinic" ? "hospital" : poi.kind;
    if (kind !== "church" && kind !== "school" && kind !== "hospital") continue;
    const existing = buildings.find((item) => metersBetween(item, poi) < 42 && (item.kind === kind || item.kind === "house" || item.kind === "shop"));
    if (existing) {
      existing.kind = kind;
      existing.lat = poi.lat;
      existing.lng = poi.lng;
      existing.scale = Math.max(existing.scale, kind === "church" ? 2.35 : 1.28);
      continue;
    }
    if (kind === "church" && buildings.some((item) => item.kind === "church" && metersBetween(item, poi) < 72)) continue;
    push({
      id: `poi-${poi.id}`,
      lat: poi.lat,
      lng: poi.lng,
      kind,
      variant: 0,
      scale: kind === "church" ? 2.35 : 1.28,
    }, true);
  }

  const kept: SceneBuilding[] = [];
  for (const building of buildings) {
    if (building.kind === "church") {
      const twin = kept.find((item) => item.kind === "church" && metersBetween(item, building) < 72);
      if (twin) {
        if (building.scale >= twin.scale) {
          twin.lat = building.lat;
          twin.lng = building.lng;
          twin.scale = building.scale;
        }
        continue;
      }
    }
    kept.push(building);
  }
  buildings.length = 0;
  buildings.push(...kept);

  const blocks = new Map<string, SceneBlock>();
  for (const building of buildings) {
    const key = `${Math.round(building.lat * 980)}:${Math.round(building.lng * 980)}`;
    const cell = blocks.get(key) ?? { lat: 0, lng: 0, n: 0, kind: building.kind, scale: 1 };
    cell.lat += building.lat;
    cell.lng += building.lng;
    cell.n += 1;
    cell.scale = Math.max(cell.scale, 1.15 + Math.min(0.7, cell.n * 0.05));
    if (building.kind === "church" || building.kind === "hospital" || building.kind === "school") cell.kind = building.kind;
    blocks.set(key, cell);
  }

  const trees: SceneBuilding[] = [];
  if (church && metersBetween(church, focus) < 1800) {
    for (let i = 0; i < 12; i++) {
      const ang = (i / 12) * Math.PI * 2;
      const ring = i % 2 === 0 ? 0.00034 : 0.00052;
      trees.push({
        id: `civic-palm-${i}`,
        lat: church.lat + Math.sin(ang) * ring,
        lng: church.lng + Math.cos(ang) * ring,
        kind: "tree",
        variant: 2,
        scale: 1.28,
      });
    }
  }
  for (const land of map.landuses) {
    if (land.kind !== "park" || land.coords.length < 3) continue;
    const c = centroid(land.coords);
    trees.push({ id: `park-${land.id}`, lat: c.lat, lng: c.lng, kind: "tree", variant: hash(land.id) % 3, scale: 1 });
    trees.push({ id: `park-b-${land.id}`, lat: c.lat + 0.00008, lng: c.lng - 0.00006, kind: "tree", variant: 1, scale: 0.86 });
  }
  const river = map.waters.find((water) => water.waterway === "river") ?? map.waters[0];
  if (river) {
    for (let i = 0; i < river.coords.length; i += 2) {
      const [lng, lat] = river.coords[i];
      trees.push({ id: `river-${i}`, lat: lat + 0.0001, lng: lng + 0.00007, kind: "tree", variant: i % 3, scale: 0.9 });
    }
  }

  for (let i = 0; i < buildings.length && trees.length < 220; i += 17) {
    const host = buildings[i];
    trees.push({
      id: `yard-${host.id}`,
      lat: host.lat + 0.00007,
      lng: host.lng - 0.00005,
      kind: "tree",
      variant: hash(host.id) % 3,
      scale: 0.92,
    });
  }

  return {
    focus,
    civic,
    buildings,
    blocks: [...blocks.values()].map((cell) => ({ ...cell, lat: cell.lat / cell.n, lng: cell.lng / cell.n })),
    trees: trees.slice(0, 280),
  };
}
