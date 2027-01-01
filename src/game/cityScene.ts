import type { CityState } from "./citySim";
import type { SpriteKind } from "./citySprites";
import { estimateHeightM } from "./cityMass";
import { isDrivable, metersBetween, type UrbanMap } from "./osmUrban";
import { nearWater } from "./waterNear";

export interface SceneBuilding {
  id: string;
  lat: number;
  lng: number;
  kind: SpriteKind;
  variant: number;
  scale: number;
  shore?: boolean;
  coords: [number, number][];
  heightM: number;
  levels: number;
  name: string | null;
  use: UrbanMap["buildings"][number]["use"];
  approx?: boolean;
  source?: "osm" | "google" | "microsoft";
  heightEstimated?: boolean;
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
  highway: string;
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

function centroid(coords: [number, number][]) {
  const n = Math.max(1, coords.length);
  return {
    lng: coords.reduce((s, p) => s + p[0], 0) / n,
    lat: coords.reduce((s, p) => s + p[1], 0) / n,
  };
}

export function footprintsNear(map: UrbanMap, point: { lat: number; lng: number }, radius: number) {
  let n = 0;
  for (const building of map.buildings) {
    if (building.coords.length < 3) continue;
    if (metersBetween(centroid(building.coords), point) < radius) n += 1;
  }
  return n;
}

export function fabricPoint(map: UrbanMap) {
  const cell = 160;
  const kx = 111320 * Math.cos((map.center.lat * Math.PI) / 180);
  const buckets = new Map<string, { lat: number; lng: number; n: number }>();
  for (const building of map.buildings) {
    if (building.coords.length < 3) continue;
    const c = centroid(building.coords);
    if (metersBetween(c, map.center) > 1800) continue;
    const x = Math.round(((c.lng - map.center.lng) * kx) / cell);
    const y = Math.round(((c.lat - map.center.lat) * 110540) / cell);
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
  if (!best || best.n < 10) return map.center;
  return { lat: best.lat / best.n, lng: best.lng / best.n };
}

export function civicFocus(map: UrbanMap, marks: { name: string; lat: number; lng: number }[] = []) {
  const squares = map.pois.filter((poi) => poi.kind === "square");
  const churches = map.pois.filter((poi) => poi.kind === "church");
  const cathedral = [...churches]
    .filter((poi) => /catedral|bas[ií]lica/i.test(poi.name) && metersBetween(poi, map.center) < 1800)
    .sort((a, b) => metersBetween(a, map.center) - metersBetween(b, map.center))[0];
  const nearestChurch = cathedral ?? [...churches]
    .filter((poi) => metersBetween(poi, map.center) < 650)
    .sort((a, b) => metersBetween(a, map.center) - metersBetween(b, map.center))[0];
  // En Ibagué la iglesia más cercana al centro OSM queda en un borde flojo. Si el casco es grande, se abre sobre la iglesia con más huellas cerca.
  const denserChurch = map.buildings.length > 2500 && nearestChurch && footprintsNear(map, nearestChurch, 260) < 90
    ? [...churches]
      .filter((poi) => metersBetween(poi, map.center) < 900)
      .sort((a, b) => footprintsNear(map, b, 260) - footprintsNear(map, a, 260) || metersBetween(a, map.center) - metersBetween(b, map.center))[0]
    : null;
  const church = denserChurch && nearestChurch && footprintsNear(map, denserChurch, 260) >= footprintsNear(map, nearestChurch, 260) + 80
    ? denserChurch
    : nearestChurch;
  const plaza = church
    ? [...squares].sort((a, b) => metersBetween(a, church) - metersBetween(b, church))[0]
    : [...squares].sort((a, b) => metersBetween(a, map.center) - metersBetween(b, map.center))[0];
  const fabric = fabricPoint(map);
  const fabricNear = footprintsNear(map, fabric, 260);
  const churchNear = church ? footprintsNear(map, church, 260) : 0;
  const largeCity = map.buildings.length > 2500;
  const churchWins = Boolean(church) && (largeCity ? churchNear >= 16 : churchNear >= 3 || Boolean(cathedral));
  // En Quibdó la catedral queda sobre el malecón y el casco denso está tierra adentro.
  const fabricDenser = Boolean(church) && fabricNear >= churchNear + 36 && metersBetween(fabric, church!) < 1400;
  const civicChurch = churchWins && !fabricDenser ? church : null;
  const civicPlaza = civicChurch
    ? [...squares].sort((a, b) => metersBetween(a, civicChurch) - metersBetween(b, civicChurch))[0]
    : plaza;
  const focus = civicChurch && civicPlaza && metersBetween(civicPlaza, civicChurch) < 240
    ? { lat: civicPlaza.lat, lng: civicPlaza.lng }
    : civicChurch
      ? { lat: civicChurch.lat, lng: civicChurch.lng }
      : fabricNear >= 10
        ? fabric
        : map.center;
  const civic = civicChurch && metersBetween(civicChurch, focus) < 280
    ? { lat: civicChurch.lat, lng: civicChurch.lng }
    : focus;
  const ranked = [...marks].sort((a, b) => {
    const rank = (name: string) => (/catedral|bas[ií]lica/i.test(name) ? 0 : /parroquia|iglesia/i.test(name) ? 1 : /plaza|alcald/i.test(name) ? 2 : 3);
    return rank(a.name) - rank(b.name) || metersBetween(a, map.center) - metersBetween(b, map.center);
  });
  const mark = ranked[0];
  if (mark && metersBetween(mark, focus) > 280) {
    const nearSquare = [...squares].sort((a, b) => metersBetween(a, mark) - metersBetween(b, mark))[0];
    const markFocus = nearSquare && metersBetween(nearSquare, mark) < 180
      ? { lat: nearSquare.lat, lng: nearSquare.lng }
      : { lat: mark.lat, lng: mark.lng };
    return { focus: markFocus, civic: { lat: mark.lat, lng: mark.lng }, fabric };
  }
  return { focus, civic, fabric };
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
      const point = { lat, lng, dx: next[0] - prev[0], dy: next[1] - prev[1], half, highway: road.highway };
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

function metersToSegment(lat: number, lng: number, a: [number, number], b: [number, number]) {
  const kx = 111320 * Math.cos((lat * Math.PI) / 180);
  const px = lng * kx;
  const py = lat * 110540;
  const ax = a[0] * kx;
  const ay = a[1] * 110540;
  const bx = b[0] * kx;
  const by = b[1] * 110540;
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
  return Math.hypot(px - (ax + dx * t), py - (ay + dy * t));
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

export function buildScene(map: UrbanMap, city: CityState | null | undefined, population = 0) {
  void city;
  const buildings: SceneBuilding[] = [];
  const { focus, civic } = civicFocus(map);

  const kindFor = (building: UrbanMap["buildings"][number], heightM: number): SpriteKind => {
    const name = building.name ?? "";
    if (building.use === "church" || building.building === "church" || building.building === "cathedral") return "church";
    if (building.amenity === "marketplace" || /mercado|galer/i.test(name)) return "mercado";
    if (building.amenity === "townhall" || /alcald/i.test(name)) return "alcaldia";
    if (building.amenity === "hospital" || building.building === "hospital") return "hospital";
    if (building.amenity === "school" || building.building === "school") return "school";
    if (building.use === "commercial" || building.shop || building.amenity === "pharmacy" || building.amenity === "bank") return "shop";
    if (heightM >= 21) return "tower";
    if (heightM >= 11) return "block";
    return "house";
  };

  const addMass = (item: SceneBuilding) => {
    buildings.push(item);
  };

  if (map.buildings.length > 0) {
    for (const building of map.buildings) {
      if (building.coords.length < 3) continue;
      const c = centroid(building.coords);
      const seed = hash(building.id);
      const downtown = metersBetween(c, civic) < 520 || metersBetween(c, map.center) < 520;
      const heightM = estimateHeightM({
        heightM: building.heightM,
        heightKnown: building.heightKnown,
        levels: building.levels,
        levelsKnown: building.levelsKnown,
        use: building.use,
        name: building.name,
        downtown,
        population,
        seed,
        urbanCore: population >= 80000 && downtown,
      });
      addMass({
        id: building.id,
        lat: c.lat,
        lng: c.lng,
        kind: kindFor(building, heightM),
        variant: seed % 12,
        scale: 1,
        coords: building.coords,
        heightM,
        levels: Math.max(1, Math.round(heightM / 3.05)),
        name: building.name,
        use: building.use,
        shore: nearWater(map, c.lat, c.lng, 34, "open"),
        source: building.source ?? "osm",
        heightEstimated: !building.heightKnown && !building.levelsKnown,
      });
    }
  }

  if (map.divipola === "76147") {
    const peada = { lat: 4.74934, lng: -75.91336 };
    const host = buildings.find((item) => metersBetween(item, peada) < 36);
    if (host) {
      host.name = "Edificio Peada";
      host.kind = "tower";
      host.use = "commercial";
      if (host.heightEstimated) {
        host.heightM = 27;
        host.levels = 9;
        host.heightEstimated = true;
      }
    } else {
      const dLat = 9 / 110540;
      const dLng = 12 / (111320 * Math.cos((peada.lat * Math.PI) / 180));
      addMass({
        id: "cartago-peada-masa",
        lat: peada.lat,
        lng: peada.lng,
        kind: "tower",
        variant: 2,
        scale: 1,
        coords: [
          [peada.lng - dLng, peada.lat - dLat],
          [peada.lng + dLng, peada.lat - dLat],
          [peada.lng + dLng, peada.lat + dLat],
          [peada.lng - dLng, peada.lat + dLat],
        ],
        heightM: 27,
        levels: 9,
        name: "Edificio Peada",
        use: "commercial",
        heightEstimated: true,
      });
    }
  }

  const covered = (lat: number, lng: number) => buildings.some((item) => metersBetween(item, { lat, lng }) < 16);

  for (const poi of map.pois) {
    if (poi.kind !== "pharmacy" && poi.kind !== "bank" && poi.kind !== "supermarket" && poi.kind !== "station") continue;
    if (covered(poi.lat, poi.lng)) {
      const host = buildings.find((item) => metersBetween(item, poi) < 16);
      if (host && !host.name) host.name = poi.name;
      if (host && host.kind === "house") host.kind = "shop";
      continue;
    }
    const kx = 111320 * Math.cos((poi.lat * Math.PI) / 180);
    const dLat = 5 / 110540;
    const dLng = 6 / kx;
    addMass({
      id: `poi-${poi.id}`,
      lat: poi.lat,
      lng: poi.lng,
      kind: "shop",
      variant: hash(poi.id) % 12,
      scale: 1,
      coords: [
        [poi.lng - dLng, poi.lat - dLat],
        [poi.lng + dLng, poi.lat - dLat],
        [poi.lng + dLng, poi.lat + dLat],
        [poi.lng - dLng, poi.lat + dLat],
      ],
      heightM: 4.2,
      levels: 1,
      name: poi.name,
      use: "commercial",
    });
  }

  const markets = [
    ...buildings.filter((item) => item.kind === "mercado" || /mercado|galer/i.test(item.name ?? "")),
    ...map.pois.filter((poi) => poi.kind === "market").map((poi) => ({ lat: poi.lat, lng: poi.lng, coords: [] as [number, number][] })),
  ];
  const parks = map.landuses.filter((land) => land.kind === "park" && land.coords.length >= 3);
  // Si OSM ya trajo la ciudad, no se inventan casas en los lotes vacíos.
  // En Puerto Carreño el casco sí se completa, y cada casa de relleno queda marcada como aproximada.
  const cascoFill = map.divipola === "99001";
  const gapFill = map.buildingsApprox || map.buildings.length < 36 || cascoFill;
  if (gapFill) {
    const roads = buildRoadIndex(map);
    const occupied = new Map<string, { lat: number; lng: number }[]>();
    const remember = (lat: number, lng: number) => {
      const key = keyOf(lat, lng, map.center.lat);
      const list = occupied.get(key) ?? [];
      list.push({ lat, lng });
      occupied.set(key, list);
    };
    for (const item of buildings) remember(item.lat, item.lng);
    const taken = (lat: number, lng: number, gap: number) => {
      const kx = 111320 * Math.cos((map.center.lat * Math.PI) / 180);
      const cx = Math.floor((lng * kx) / CELL_M);
      const cy = Math.floor((lat * 110540) / CELL_M);
      for (let ix = cx - 2; ix <= cx + 2; ix++) {
        for (let iy = cy - 2; iy <= cy + 2; iy++) {
          const list = occupied.get(`${ix}:${iy}`);
          if (!list) continue;
          for (const point of list) {
            if (metersBetween(point, { lat, lng }) < gap) return true;
          }
        }
      }
      return false;
    };
    let n = hash(map.divipola);
    const next = () => {
      n ^= n << 13;
      n ^= n >>> 17;
      n ^= n << 5;
      return (n >>> 0) / 4294967296;
    };
    let placed = 0;
    const fillCap = cascoFill ? 5200 : 180;
    const roadCap = cascoFill ? 1800 : fillCap;
    const skip = cascoFill ? 0.08 : 0.38;
    const cascoM = cascoFill ? 2200 : 820;
    const ordered = [...map.roads].sort((a, b) => {
      const am = a.coords[Math.floor(a.coords.length / 2)];
      const bm = b.coords[Math.floor(b.coords.length / 2)];
      return metersBetween(focus, { lat: am[1], lng: am[0] }) - metersBetween(focus, { lat: bm[1], lng: bm[0] });
    });
    for (const road of ordered) {
      if (!isDrivable(road.highway) || road.coords.length < 2) continue;
      if (road.highway === "motorway" || road.highway === "trunk") continue;
      for (let i = 0; i < road.coords.length - 1 && placed < roadCap; i++) {
        const a = road.coords[i];
        const b = road.coords[i + 1];
        const span = metersBetween({ lat: a[1], lng: a[0] }, { lat: b[1], lng: b[0] });
        const steps = Math.max(1, Math.floor(span / 22));
        for (let s = 0; s < steps && placed < roadCap; s++) {
          const t = (s + 0.5) / steps;
          const lat = a[1] + (b[1] - a[1]) * t;
          const lng = a[0] + (b[0] - a[0]) * t;
          const hit = {
            point: { lat, lng, dx: b[0] - a[0], dy: b[1] - a[1], half: roadHalf(road.highway), highway: road.highway },
            dist: 0,
          };
          for (const side of [1, -1]) {
            if (placed >= roadCap) break;
            if (next() < skip) continue;
            const curb = 14 + (hash(`${road.id}-${s}-${side}`) % 5);
            const spot = offsetFromRoad(lat, hit, side, curb);
            if (cascoFill ? taken(spot.lat, spot.lng, 13) : covered(spot.lat, spot.lng)) continue;
            if (!cascoFill && buildings.some((item) => !item.approx && metersBetween(item, spot) < 20)) continue;
            if (!cascoFill && buildings.some((item) => !item.approx && item.coords.length >= 3 && pointInRing(spot.lng, spot.lat, item.coords))) continue;
            if (markets.some((market) => metersBetween(market, spot) < 52 || (market.coords.length >= 3 && pointInRing(spot.lng, spot.lat, market.coords)))) continue;
            if (parks.some((park) => pointInRing(spot.lng, spot.lat, park.coords))) continue;
            if (map.pois.some((poi) => (poi.kind === "square" || poi.kind === "park" || poi.kind === "church" || poi.kind === "townhall") && metersBetween(poi, spot) < 28)) continue;
            if (nearWater(map, spot.lat, spot.lng, 26, "open")) continue;
            if (metersBetween(spot, map.center) > cascoM && metersBetween(spot, focus) > cascoM) continue;
            const near = nearestRoad(roads, spot.lat, spot.lng, map.center.lat);
            if (near && near.dist < near.point.half + 3) continue;
            const kx = 111320 * Math.cos((spot.lat * Math.PI) / 180);
            const seed = hash(`approx-${road.id}-${i}-${s}-${side}`);
            const wide = 4.2 + (seed % 6) * 0.85;
            const deep = 3.4 + ((seed >> 3) % 5) * 0.7;
            const dLat = deep / 110540;
            const dLng = wide / kx;
            const downtown = metersBetween(spot, civic) < 520 || metersBetween(spot, map.center) < 520;
            const heightM = estimateHeightM({
              levels: 1,
              use: seed % 7 === 0 ? "commercial" : "residential",
              name: null,
              downtown,
              population,
              seed,
              urbanCore: population >= 80000 && downtown,
            });
            remember(spot.lat, spot.lng);
            addMass({
              id: `approx-${road.id}-${i}-${s}-${side}`,
              lat: spot.lat,
              lng: spot.lng,
              kind: heightM >= 11 ? "block" : seed % 7 === 0 ? "shop" : "house",
              variant: seed % 12,
              scale: 1,
              coords: [
                [spot.lng - dLng, spot.lat - dLat],
                [spot.lng + dLng * (0.72 + (seed % 4) * 0.06), spot.lat - dLat * 0.92],
                [spot.lng + dLng, spot.lat + dLat * (0.78 + (seed % 3) * 0.08)],
                [spot.lng - dLng * (0.8 + (seed % 3) * 0.05), spot.lat + dLat],
              ],
              heightM,
              levels: Math.max(1, Math.round(heightM / 3.05)),
              name: null,
              use: seed % 7 === 0 ? "commercial" : "residential",
              approx: true,
            });
            placed += 1;
            if (cascoFill && placed < roadCap) {
              const inner = offsetFromRoad(lat, hit, side, curb + 18 + (seed % 6));
              if (!taken(inner.lat, inner.lng, 13) && !nearWater(map, inner.lat, inner.lng, 26, "open") && !parks.some((park) => pointInRing(inner.lng, inner.lat, park.coords)) && metersBetween(inner, map.center) <= cascoM) {
                const innerSeed = hash(`approx-in-${road.id}-${i}-${s}-${side}`);
                const innerWide = 4.2 + (innerSeed % 6) * 0.85;
                const innerDeep = 3.4 + ((innerSeed >> 3) % 5) * 0.7;
                const innerDLat = innerDeep / 110540;
                const innerDLng = innerWide / kx;
                remember(inner.lat, inner.lng);
                addMass({
                  id: `approx-in-${road.id}-${i}-${s}-${side}`,
                  lat: inner.lat,
                  lng: inner.lng,
                  kind: innerSeed % 7 === 0 ? "shop" : "house",
                  variant: innerSeed % 12,
                  scale: 1,
                  coords: [
                    [inner.lng - innerDLng, inner.lat - innerDLat],
                    [inner.lng + innerDLng, inner.lat - innerDLat],
                    [inner.lng + innerDLng, inner.lat + innerDLat],
                    [inner.lng - innerDLng, inner.lat + innerDLat],
                  ],
                  heightM: 3.6,
                  levels: 1,
                  name: null,
                  use: "residential",
                  approx: true,
                });
                placed += 1;
              }
            }
          }
        }
      }
    }
    // Donde el casco de Puerto Carreño sigue vacío junto a una vía, se completa con casas aproximadas.
    if (cascoFill && placed < fillCap) {
      const stepM = 14;
      const kx0 = 111320 * Math.cos((map.center.lat * Math.PI) / 180);
      const cells: { lat: number; lng: number; dist: number }[] = [];
      for (let lat = map.center.lat - cascoM / 110540; lat <= map.center.lat + cascoM / 110540; lat += stepM / 110540) {
        for (let lng = map.center.lng - cascoM / kx0; lng <= map.center.lng + cascoM / kx0; lng += stepM / kx0) {
          const dist = metersBetween({ lat, lng }, focus);
          if (metersBetween({ lat, lng }, map.center) > cascoM && dist > cascoM) continue;
          cells.push({ lat, lng, dist });
        }
      }
      cells.sort((a, b) => a.dist - b.dist);
      for (const cell of cells) {
        if (placed >= fillCap) break;
        const seed = hash(`approx-grid-${cell.lat.toFixed(5)}-${cell.lng.toFixed(5)}`);
        const lat = cell.lat + (((seed % 5) - 2) * 1.1) / 110540;
        const lng = cell.lng + ((((seed >> 3) % 5) - 2) * 1.1) / kx0;
        if (taken(lat, lng, 12)) continue;
        let roadDist = 80;
        let roadHalfM = 5.2;
        for (const road of map.roads) {
          if (!isDrivable(road.highway) || road.coords.length < 2) continue;
          if (road.highway === "motorway" || road.highway === "trunk") continue;
          for (let i = 0; i < road.coords.length - 1; i++) {
            const dist = metersToSegment(lat, lng, road.coords[i], road.coords[i + 1]);
            if (dist < roadDist) {
              roadDist = dist;
              roadHalfM = roadHalf(road.highway);
            }
          }
        }
        if (roadDist < roadHalfM + 5 || roadDist > 118) continue;
        if (markets.some((market) => metersBetween(market, { lat, lng }) < 52 || (market.coords.length >= 3 && pointInRing(lng, lat, market.coords)))) continue;
        if (parks.some((park) => pointInRing(lng, lat, park.coords))) continue;
        if (map.pois.some((poi) => (poi.kind === "square" || poi.kind === "park" || poi.kind === "church" || poi.kind === "townhall") && metersBetween(poi, { lat, lng }) < 28)) continue;
        if (nearWater(map, lat, lng, 26, "open")) continue;
        const wide = 4.2 + (seed % 6) * 0.85;
        const deep = 3.4 + ((seed >> 3) % 5) * 0.7;
        const dLat = deep / 110540;
        const dLng = wide / kx0;
        remember(lat, lng);
        addMass({
          id: `approx-grid-${lat.toFixed(5)}-${lng.toFixed(5)}`,
          lat,
          lng,
          kind: seed % 7 === 0 ? "shop" : "house",
          variant: seed % 12,
          scale: 1,
          coords: [
            [lng - dLng, lat - dLat],
            [lng + dLng, lat - dLat],
            [lng + dLng, lat + dLat],
            [lng - dLng, lat + dLat],
          ],
          heightM: 3.6,
          levels: 1,
          name: null,
          use: seed % 7 === 0 ? "commercial" : "residential",
          approx: true,
        });
        placed += 1;
      }
    }
  }

  const trees: SceneBuilding[] = [];
  for (const land of map.landuses) {
    if (land.kind !== "park" || land.coords.length < 3) continue;
    const c = centroid(land.coords);
    trees.push({
      id: `park-${land.id}`,
      lat: c.lat,
      lng: c.lng,
      kind: "tree",
      variant: hash(land.id) % 3,
      scale: 1,
      coords: [],
      heightM: 0,
      levels: 0,
      name: null,
      use: "residential",
    });
  }

  return { focus, civic, buildings, blocks: [] as SceneBlock[], trees };
}
