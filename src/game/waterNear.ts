import type { UrbanMap } from "./osmUrban";

type WaterMode = "open" | "any";

interface Segment {
  ax: number;
  ay: number;
  bx: number;
  by: number;
}

interface WaterIndex {
  cell: number;
  buckets: Map<string, Segment[]>;
}

const CELL_M = 48;
const indexes = new WeakMap<UrbanMap, { open: WaterIndex; any: WaterIndex }>();

function openWater(waterway: string) {
  return waterway === "river" || waterway === "canal" || waterway === "coastline" || waterway === "water";
}

function buildIndex(map: UrbanMap, mode: WaterMode): WaterIndex {
  const kx = 111320 * Math.cos((map.center.lat * Math.PI) / 180);
  const buckets = new Map<string, Segment[]>();
  const stamp = (segment: Segment, x: number, y: number) => {
    const key = `${Math.floor(x / CELL_M)}:${Math.floor(y / CELL_M)}`;
    const list = buckets.get(key);
    if (list) list.push(segment);
    else buckets.set(key, [segment]);
  };
  for (const water of map.waters) {
    if (mode === "open" && !openWater(water.waterway)) continue;
    const coords = water.coords;
    for (let i = 1; i < coords.length; i++) {
      const segment = {
        ax: coords[i - 1][0] * kx,
        ay: coords[i - 1][1] * 110540,
        bx: coords[i][0] * kx,
        by: coords[i][1] * 110540,
      };
      const len = Math.hypot(segment.bx - segment.ax, segment.by - segment.ay);
      const steps = Math.max(1, Math.ceil(len / (CELL_M * 0.5)));
      for (let step = 0; step <= steps; step++) {
        const t = step / steps;
        stamp(segment, segment.ax + (segment.bx - segment.ax) * t, segment.ay + (segment.by - segment.ay) * t);
      }
    }
    if (coords.length === 1) {
      const segment = {
        ax: coords[0][0] * kx,
        ay: coords[0][1] * 110540,
        bx: coords[0][0] * kx,
        by: coords[0][1] * 110540,
      };
      stamp(segment, segment.ax, segment.ay);
    }
  }
  return { cell: CELL_M, buckets };
}

function indexFor(map: UrbanMap, mode: WaterMode) {
  let hit = indexes.get(map);
  if (!hit) {
    hit = { open: buildIndex(map, "open"), any: buildIndex(map, "any") };
    indexes.set(map, hit);
  }
  return mode === "open" ? hit.open : hit.any;
}

function segmentDistance(px: number, py: number, segment: Segment) {
  const dx = segment.bx - segment.ax;
  const dy = segment.by - segment.ay;
  const len = dx * dx + dy * dy;
  const t = len > 0 ? Math.max(0, Math.min(1, ((px - segment.ax) * dx + (py - segment.ay) * dy) / len)) : 0;
  return Math.hypot(px - (segment.ax + dx * t), py - (segment.ay + dy * t));
}

export function nearWater(map: UrbanMap, lat: number, lng: number, radiusM: number, mode: WaterMode = "any") {
  const index = indexFor(map, mode);
  const kx = 111320 * Math.cos((map.center.lat * Math.PI) / 180);
  const px = lng * kx;
  const py = lat * 110540;
  const reach = Math.ceil(radiusM / index.cell) + 1;
  const cx = Math.floor(px / index.cell);
  const cy = Math.floor(py / index.cell);
  const seen = new Set<Segment>();
  for (let dy = -reach; dy <= reach; dy++) {
    for (let dx = -reach; dx <= reach; dx++) {
      const list = index.buckets.get(`${cx + dx}:${cy + dy}`);
      if (!list) continue;
      for (const segment of list) {
        if (seen.has(segment)) continue;
        seen.add(segment);
        if (segmentDistance(px, py, segment) < radiusM) return true;
      }
    }
  }
  return false;
}
