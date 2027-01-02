import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const dir = process.argv[2] ?? "public/data/subdivisiones/barrios";
const TOLERANCE = 0.00008;

function roundCoord(value) {
  return Math.round(value * 1e5) / 1e5;
}

function dist2(a, b) {
  const dx = a[0] - b[0];
  const dy = a[1] - b[1];
  return dx * dx + dy * dy;
}

function perpendicular(point, start, end) {
  const dx = end[0] - start[0];
  const dy = end[1] - start[1];
  const length = dx * dx + dy * dy;
  if (length === 0) return Math.sqrt(dist2(point, start));
  const t = Math.max(0, Math.min(1, ((point[0] - start[0]) * dx + (point[1] - start[1]) * dy) / length));
  return Math.hypot(point[0] - (start[0] + t * dx), point[1] - (start[1] + t * dy));
}

function douglasPeucker(points, tolerance) {
  if (points.length <= 2) return points;
  let maxDist = 0;
  let index = 0;
  const last = points.length - 1;
  for (let i = 1; i < last; i++) {
    const dist = perpendicular(points[i], points[0], points[last]);
    if (dist > maxDist) {
      maxDist = dist;
      index = i;
    }
  }
  if (maxDist <= tolerance) return [points[0], points[last]];
  const left = douglasPeucker(points.slice(0, index + 1), tolerance);
  const right = douglasPeucker(points.slice(index), tolerance);
  return left.slice(0, -1).concat(right);
}

function simplifyRing(ring) {
  const rounded = [];
  for (const point of ring) {
    if (!Array.isArray(point) || point.length < 2) continue;
    const next = [roundCoord(point[0]), roundCoord(point[1])];
    const prev = rounded[rounded.length - 1];
    if (!prev || prev[0] !== next[0] || prev[1] !== next[1]) rounded.push(next);
  }
  if (rounded.length < 4) return rounded;
  const closed = rounded[0][0] === rounded[rounded.length - 1][0] && rounded[0][1] === rounded[rounded.length - 1][1];
  const open = closed ? rounded.slice(0, -1) : rounded;
  const simplified = douglasPeucker(open, TOLERANCE);
  if (simplified.length < 3) return rounded;
  const first = simplified[0];
  const last = simplified[simplified.length - 1];
  if (first[0] !== last[0] || first[1] !== last[1]) simplified.push([first[0], first[1]]);
  return simplified.length >= 4 ? simplified : rounded;
}

function simplifyCoords(type, coordinates) {
  if (type === "Point") {
    return [roundCoord(coordinates[0]), roundCoord(coordinates[1])];
  }
  if (type === "Polygon") return coordinates.map(simplifyRing);
  if (type === "MultiPolygon") return coordinates.map((polygon) => polygon.map(simplifyRing));
  return coordinates;
}

let files = 0;
let before = 0;
let after = 0;
for (const name of readdirSync(dir)) {
  if (!name.endsWith(".geojson")) continue;
  const file = path.join(dir, name);
  const raw = readFileSync(file, "utf8");
  before += raw.length;
  const geo = JSON.parse(raw);
  for (const feature of geo.features ?? []) {
    if (!feature.geometry?.type || feature.geometry.coordinates == null) continue;
    feature.geometry.coordinates = simplifyCoords(feature.geometry.type, feature.geometry.coordinates);
  }
  const next = JSON.stringify(geo);
  writeFileSync(file, next);
  after += next.length;
  files += 1;
}
console.log(JSON.stringify({ simplifyBarrios: "listo", files, before, after }));
