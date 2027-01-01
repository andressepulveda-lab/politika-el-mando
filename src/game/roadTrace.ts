import { isDrivable, metersBetween, type UrbanMap, type UrbanRoad } from "./osmUrban";
import type { CityState } from "./citySim";

export interface TracePoint {
  lat: number;
  lng: number;
}

export interface AlignedVia {
  points: TracePoint[];
  highway: string;
}

const RANK: Record<string, number> = {
  service: 0,
  living_street: 1,
  residential: 1,
  unclassified: 1,
  tertiary: 2,
  tertiary_link: 2,
  secondary: 3,
  secondary_link: 3,
  primary: 4,
  primary_link: 4,
  trunk: 5,
  trunk_link: 5,
  motorway: 5,
  motorway_link: 5,
};

const HIGHWAY_OF_RANK = ["residential", "residential", "tertiary", "secondary", "primary", "trunk"];

interface XY {
  x: number;
  y: number;
}

interface SnapHit {
  point: TracePoint;
  dist: number;
  highway: string;
}

function originOf(points: TracePoint[]) {
  return points[0] ?? { lat: 0, lng: 0 };
}

function toXY(point: TracePoint, origin: TracePoint): XY {
  const kx = 111320 * Math.cos((origin.lat * Math.PI) / 180);
  return { x: (point.lng - origin.lng) * kx, y: (point.lat - origin.lat) * 110540 };
}

function toLL(point: XY, origin: TracePoint): TracePoint {
  const kx = 111320 * Math.cos((origin.lat * Math.PI) / 180);
  return { lat: origin.lat + point.y / 110540, lng: origin.lng + point.x / kx };
}

function distXY(a: XY, b: XY) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function builtRoads(map: UrbanMap, traces: CityState["traces"] = []): UrbanRoad[] {
  const roads = map.roads.filter((road) => isDrivable(road.highway) && road.coords.length > 1);
  for (const trace of traces ?? []) {
    if (trace.kind !== "via" || trace.points.length < 2) continue;
    if (trace.startedAt && Date.now() < trace.startedAt + (trace.durationMs ?? 3200)) continue;
    roads.push({
      id: trace.id,
      name: "Vía trazada",
      highway: trace.highway ?? "residential",
      bridge: false,
      coords: trace.points.map((point) => [point.lng, point.lat]),
    });
  }
  return roads;
}

function nearestOnRoads(point: TracePoint, roads: UrbanRoad[]): SnapHit | null {
  let best: SnapHit | null = null;
  for (const road of roads) {
    for (let i = 1; i < road.coords.length; i++) {
      const a = { lng: road.coords[i - 1][0], lat: road.coords[i - 1][1] };
      const b = { lng: road.coords[i][0], lat: road.coords[i][1] };
      const hit = projectOnSegment(point, a, b);
      const dist = metersBetween(point, hit);
      if (!best || dist < best.dist) best = { point: hit, dist, highway: road.highway };
    }
  }
  return best;
}

function projectOnSegment(point: TracePoint, a: TracePoint, b: TracePoint): TracePoint {
  const origin = a;
  const p = toXY(point, origin);
  const end = toXY(b, origin);
  const len2 = end.x * end.x + end.y * end.y;
  const t = len2 < 1e-6 ? 0 : Math.max(0, Math.min(1, (p.x * end.x + p.y * end.y) / len2));
  return toLL({ x: end.x * t, y: end.y * t }, origin);
}

function dedupe(points: TracePoint[], minM: number) {
  const out: TracePoint[] = [];
  for (const point of points) {
    const last = out[out.length - 1];
    if (!last || metersBetween(last, point) >= minM) out.push(point);
  }
  const tail = points[points.length - 1];
  if (tail && out[out.length - 1] && metersBetween(out[out.length - 1], tail) > 1) out.push(tail);
  return out;
}

function chaikin(points: TracePoint[]) {
  if (points.length < 3) return points;
  const origin = originOf(points);
  const xy = points.map((point) => toXY(point, origin));
  const out: XY[] = [xy[0]];
  for (let i = 0; i < xy.length - 1; i++) {
    const a = xy[i];
    const b = xy[i + 1];
    out.push({ x: a.x * 0.75 + b.x * 0.25, y: a.y * 0.75 + b.y * 0.25 });
    out.push({ x: a.x * 0.25 + b.x * 0.75, y: a.y * 0.25 + b.y * 0.75 });
  }
  out.push(xy[xy.length - 1]);
  return out.map((point) => toLL(point, origin));
}

function simplify(points: TracePoint[], toleranceM: number) {
  if (points.length < 3) return points;
  const origin = originOf(points);
  const xy = points.map((point) => toXY(point, origin));
  const keep = new Array(xy.length).fill(false);
  keep[0] = true;
  keep[xy.length - 1] = true;
  const stack: [number, number][] = [[0, xy.length - 1]];
  while (stack.length) {
    const [start, end] = stack.pop()!;
    let maxD = 0;
    let index = start;
    const a = xy[start];
    const b = xy[end];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    for (let i = start + 1; i < end; i++) {
      const d = Math.abs((xy[i].x - a.x) * dy - (xy[i].y - a.y) * dx) / len;
      if (d > maxD) {
        maxD = d;
        index = i;
      }
    }
    if (maxD > toleranceM) {
      keep[index] = true;
      stack.push([start, index], [index, end]);
    }
  }
  return points.filter((_, index) => keep[index]);
}

function dominantAngle(points: TracePoint[], roads: UrbanRoad[]) {
  const mid = points[Math.floor(points.length / 2)] ?? points[0];
  let sx = 0;
  let sy = 0;
  for (const road of roads) {
    for (let i = 1; i < road.coords.length; i++) {
      const a = { lng: road.coords[i - 1][0], lat: road.coords[i - 1][1] };
      const b = { lng: road.coords[i][0], lat: road.coords[i][1] };
      if (metersBetween(mid, a) > 220 && metersBetween(mid, b) > 220) continue;
      const pa = toXY(a, mid);
      const pb = toXY(b, mid);
      const ang = Math.atan2(pb.y - pa.y, pb.x - pa.x);
      const weight = Math.hypot(pb.x - pa.x, pb.y - pa.y);
      sx += Math.cos(ang * 2) * weight;
      sy += Math.sin(ang * 2) * weight;
    }
  }
  if (Math.hypot(sx, sy) < 1) return 0;
  return Math.atan2(sy, sx) / 2;
}

function rotate(point: XY, angle: number): XY {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return { x: point.x * c - point.y * s, y: point.x * s + point.y * c };
}

function orthogonalize(points: TracePoint[], angle: number) {
  if (points.length < 2) return points;
  const origin = originOf(points);
  const local = points.map((point) => rotate(toXY(point, origin), -angle));
  const out: XY[] = [local[0]];
  for (let i = 1; i < local.length; i++) {
    const prev = out[out.length - 1];
    const target = local[i];
    const dx = target.x - prev.x;
    const dy = target.y - prev.y;
    if (Math.hypot(dx, dy) < 4) continue;
    const next = Math.abs(dx) >= Math.abs(dy) ? { x: target.x, y: prev.y } : { x: prev.x, y: target.y };
    if (distXY(prev, next) >= 4) out.push(next);
  }
  const end = local[local.length - 1];
  const last = out[out.length - 1];
  if (distXY(last, end) > 2) {
    const elbow = Math.abs(end.x - last.x) >= Math.abs(end.y - last.y)
      ? { x: end.x, y: last.y }
      : { x: last.x, y: end.y };
    if (distXY(last, elbow) > 2) out.push(elbow);
    out.push(end);
  } else {
    out[out.length - 1] = end;
  }
  return out.map((point) => toLL(rotate(point, angle), origin));
}

function chamfer(points: TracePoint[], radiusM: number) {
  if (points.length < 3) return points;
  const origin = originOf(points);
  const xy = points.map((point) => toXY(point, origin));
  const out: XY[] = [xy[0]];
  for (let i = 1; i < xy.length - 1; i++) {
    const prev = xy[i - 1];
    const cur = xy[i];
    const next = xy[i + 1];
    const inLen = distXY(prev, cur) || 1;
    const outLen = distXY(cur, next) || 1;
    const cut = Math.min(radiusM, inLen * 0.35, outLen * 0.35);
    out.push({
      x: cur.x - ((cur.x - prev.x) / inLen) * cut,
      y: cur.y - ((cur.y - prev.y) / inLen) * cut,
    });
    out.push({
      x: cur.x + ((next.x - cur.x) / outLen) * cut,
      y: cur.y + ((next.y - cur.y) / outLen) * cut,
    });
  }
  out.push(xy[xy.length - 1]);
  return out.map((point) => toLL(point, origin));
}

function resample(points: TracePoint[], stepM: number) {
  if (points.length < 2) return points;
  const out: TracePoint[] = [points[0]];
  let carry = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const span = metersBetween(a, b);
    if (span < 0.2) continue;
    let walked = stepM - carry;
    while (walked < span) {
      const t = walked / span;
      out.push({ lat: a.lat + (b.lat - a.lat) * t, lng: a.lng + (b.lng - a.lng) * t });
      walked += stepM;
    }
    carry = span - (walked - stepM);
  }
  const tail = points[points.length - 1];
  if (metersBetween(out[out.length - 1], tail) > 0.8) out.push(tail);
  else out[out.length - 1] = tail;
  return out;
}

function highwayFor(start: SnapHit | null, end: SnapHit | null) {
  const ranks = [start, end]
    .filter((hit): hit is SnapHit => Boolean(hit && hit.dist <= 72))
    .map((hit) => RANK[hit.highway] ?? 1);
  if (!ranks.length) return "residential";
  const rank = Math.min(...ranks);
  return HIGHWAY_OF_RANK[Math.max(0, Math.min(HIGHWAY_OF_RANK.length - 1, rank))] ?? "residential";
}

export function alignVia(map: UrbanMap, raw: TracePoint[], traces: CityState["traces"] = []): AlignedVia {
  const roads = builtRoads(map, traces);
  let points = dedupe(raw, 6);
  if (points.length < 2) return { points: raw, highway: "residential" };
  points = simplify(chaikin(points), 7);
  const startSnap = nearestOnRoads(points[0], roads);
  const endSnap = nearestOnRoads(points[points.length - 1], roads);
  if (startSnap && startSnap.dist <= 72) points[0] = startSnap.point;
  if (endSnap && endSnap.dist <= 72) points[points.length - 1] = endSnap.point;
  points = points.map((point, index) => {
    if (index === 0 || index === points.length - 1) return point;
    const hit = nearestOnRoads(point, roads);
    return hit && hit.dist <= 16 ? hit.point : point;
  });
  const angle = dominantAngle(points, roads);
  points = orthogonalize(points, angle);
  if (startSnap && startSnap.dist <= 72) points[0] = startSnap.point;
  if (endSnap && endSnap.dist <= 72) points[points.length - 1] = endSnap.point;
  points = chamfer(dedupe(points, 3), 5);
  points = resample(points, 10);
  if (startSnap && startSnap.dist <= 72) points[0] = startSnap.point;
  if (endSnap && endSnap.dist <= 72) points[points.length - 1] = endSnap.point;
  return { points, highway: highwayFor(startSnap, endSnap) };
}

export function traceProgress(trace: { startedAt?: number; durationMs?: number }, now = Date.now()) {
  if (!trace.startedAt) return 1;
  return Math.max(0, Math.min(1, (now - trace.startedAt) / (trace.durationMs ?? 3200)));
}

export function prefixPoints(points: TracePoint[], t: number) {
  if (points.length < 2 || t >= 1) return points;
  if (t <= 0) return points.slice(0, 1);
  let total = 0;
  for (let i = 1; i < points.length; i++) total += metersBetween(points[i - 1], points[i]);
  const target = total * t;
  const out: TracePoint[] = [points[0]];
  let walked = 0;
  for (let i = 1; i < points.length; i++) {
    const span = metersBetween(points[i - 1], points[i]);
    if (walked + span >= target) {
      const u = span < 0.01 ? 1 : (target - walked) / span;
      out.push({
        lat: points[i - 1].lat + (points[i].lat - points[i - 1].lat) * u,
        lng: points[i - 1].lng + (points[i].lng - points[i - 1].lng) * u,
      });
      return out;
    }
    out.push(points[i]);
    walked += span;
  }
  return out;
}

export function pointAlong(points: TracePoint[], t: number) {
  const prefix = prefixPoints(points, t);
  return prefix[prefix.length - 1] ?? points[0];
}
