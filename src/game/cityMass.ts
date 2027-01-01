import type { Climate } from "./cityPaint";

export interface MassPoint {
  x: number;
  y: number;
}

export interface MassStyle {
  left: string;
  right: string;
  roof: string;
  edge: string;
}

const WALLS: Record<Climate, string[]> = {
  caliente: ["#f4efe4", "#f7f1e2", "#efe2cc", "#f3e6d2", "#e7d3b4"],
  montana: ["#f7f4ee", "#efe6d6", "#e7dcc8", "#f3efe6", "#ddd2c0"],
  costa: ["#f6e7c8", "#f3d7b0", "#efe0c4", "#f8efe0", "#e7c9a0"],
  pacifico: ["#d7c4a4", "#cbb892", "#e4d3b4", "#c4b08c", "#efe6d2"],
  llano: ["#f3ead4", "#efe0c0", "#f7f1e4", "#e6d3ae", "#f0e2c4"],
};

const ROOFS: Record<Climate, string[]> = {
  caliente: ["#b55232", "#a3442c", "#c4653c", "#8d4030", "#c47848"],
  montana: ["#a33d2c", "#8e3428", "#b55238", "#7a4034", "#c46a42"],
  costa: ["#8d4a38", "#a35a40", "#6e5344", "#b56a48", "#7a4638"],
  pacifico: ["#8a6a42", "#6f7d62", "#9a7a4c", "#5f6e58", "#b08958"],
  llano: ["#c4b08a", "#b7a078", "#d8c8a4", "#a89068", "#cfc0a0"],
};

function shade(hex: string, amount: number) {
  const n = hex.replace("#", "");
  const rgb = [0, 2, 4].map((i) => Math.max(0, Math.min(255, parseInt(n.slice(i, i + 2), 16) + amount)));
  return `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`;
}

export function massStyle(climate: Climate, use: string, kind: string, night: boolean, seed: number): MassStyle {
  const walls = WALLS[climate];
  const roofs = ROOFS[climate];
  let wall = walls[seed % walls.length];
  let roof = roofs[seed % roofs.length];
  if (kind === "church" || use === "church") {
    wall = climate === "pacifico" ? "#efe6d4" : "#f7f3ea";
    roof = climate === "costa" || climate === "llano" ? "#d8cbb4" : "#b55238";
  } else if (kind === "mercado") {
    wall = "#f0e2c4";
    roof = "#a34a32";
  } else if (kind === "alcaldia" || use === "civic") {
    wall = "#f3e2b8";
    roof = "#c4b49a";
  } else if (use === "commercial" || kind === "shop") {
    wall = walls[(seed + 2) % walls.length];
    roof = climate === "costa" || climate === "llano" ? "#b7aa96" : "#9a4634";
  } else if (use === "industrial") {
    wall = "#c8c2b6";
    roof = "#8d8a84";
  } else if (kind === "tower") {
    wall = climate === "montana" ? "#e4ddd2" : "#efe4d2";
    roof = "#8d8680";
  } else if (kind === "block") {
    wall = walls[(seed + 1) % walls.length];
    roof = roofs[(seed + 3) % roofs.length];
  }
  if (night) {
    wall = shade(wall, -78);
    roof = shade(roof, -62);
  }
  return {
    left: shade(wall, night ? -18 : -28),
    right: shade(wall, night ? -6 : -8),
    roof,
    edge: night ? "rgba(255, 214, 140, 0.18)" : "rgba(72, 42, 22, 0.28)",
  };
}

export function estimateHeightM(input: {
  heightM?: number;
  heightKnown?: boolean;
  levels: number;
  levelsKnown?: boolean;
  use: string;
  name: string | null;
  downtown: boolean;
  population: number;
  seed: number;
  urbanCore?: boolean;
}) {
  const tallEnough = Boolean(input.heightKnown && input.heightM && input.heightM >= 6.2)
    || Boolean(input.levelsKnown && input.levels >= 2);
  if (input.urbanCore && !tallEnough && input.use !== "church" && input.use !== "civic") {
    return 6.4 + (input.seed % 3) * 2.9;
  }
  if (input.heightKnown && input.heightM && input.heightM >= 2.4) return Math.min(48, input.heightM);
  if (input.levelsKnown && input.levels > 0) return Math.min(48, Math.max(3, input.levels * 3.05));
  const name = (input.name ?? "").toLowerCase();
  if (/torre/.test(name) && /catedral|iglesia|campanario/.test(name)) return 32;
  if (input.use === "church") return /catedral|bas[ií]lica/.test(name) ? 16 : 12;
  if (/mercado|galer/.test(name)) return 7.2;
  const city = input.population >= 80000;
  const town = input.population >= 18000;
  if (input.use === "industrial") return 7;
  if (input.use === "civic") return input.downtown ? 10 : 8;
  if (input.use === "commercial" || input.downtown) {
    if (city && input.downtown) return 9.2 + (input.seed % 3) * 3.05;
    if (town || input.downtown) return 6.4 + (input.seed % 2) * 3.05;
    return 6.2;
  }
  if (city) return input.downtown ? 6.2 + (input.seed % 3) * 3.05 : 5.6 + (input.seed % 2) * 2.4;
  if (town) return 3.6 + (input.seed % 2) * 2.8;
  return 3.3 + (input.seed % 2) * 0.6;
}

function ringOf(points: MassPoint[]) {
  if (points.length < 3) return points;
  const first = points[0];
  const last = points[points.length - 1];
  if (Math.hypot(first.x - last.x, first.y - last.y) < 0.4) return points.slice(0, -1);
  return points;
}

export function drawMass(
  ctx: CanvasRenderingContext2D,
  ground: MassPoint[],
  lift: number,
  style: MassStyle,
  night: boolean,
  windows: boolean,
  seed: number,
  flat: boolean,
) {
  const ring = ringOf(ground);
  if (ring.length < 3) return;
  const ordered = ring;
  const midX = ordered.reduce((sum, point) => sum + point.x, 0) / ordered.length;
  const midY = ordered.reduce((sum, point) => sum + point.y, 0) / ordered.length;
  if (flat || lift < 2.2) {
    ctx.beginPath();
    ordered.forEach((point, index) => (index === 0 ? ctx.moveTo(point.x, point.y) : ctx.lineTo(point.x, point.y)));
    ctx.closePath();
    ctx.fillStyle = style.roof;
    ctx.fill();
    return;
  }
  for (let i = 0; i < ordered.length; i++) {
    const a = ordered[i];
    const b = ordered[(i + 1) % ordered.length];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    const outwardX = (a.x + b.x) / 2 - midX;
    const outwardY = (a.y + b.y) / 2 - midY;
    if (outwardY < 0.4) continue;
    const leftish = outwardX < 0;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.lineTo(b.x, b.y - lift);
    ctx.lineTo(a.x, a.y - lift);
    ctx.closePath();
    ctx.fillStyle = leftish ? style.left : style.right;
    ctx.fill();
    ctx.strokeStyle = style.edge;
    ctx.lineWidth = 0.6;
    ctx.stroke();
    if (night && lift > 3.2 && len > 4.5) {
      const floors = Math.max(1, Math.min(4, Math.round(lift / 6)));
      const cols = Math.max(1, Math.min(3, Math.floor(len / 6)));
      for (let floor = 0; floor < floors; floor++) {
        for (let col = 0; col < cols; col++) {
          const t = (col + 0.5) / cols;
          const x = a.x + dx * t;
          const y = a.y + dy * t - (floor + 0.55) * (lift / floors);
          const lit = (seed + floor * 13 + col * 7 + i) % 4 !== 0;
          ctx.fillStyle = lit ? "#f6d27a" : "#1b2834";
          ctx.fillRect(x - 1.1, y - 1.3, 2.2, 2.6);
        }
      }
    } else if (windows && lift > 8 && len > 7) {
      const floors = Math.max(1, Math.round(lift / 7));
      const cols = Math.max(1, Math.floor(len / 7));
      for (let floor = 0; floor < floors; floor++) {
        for (let col = 0; col < cols; col++) {
          const t = (col + 0.5) / cols;
          const x = a.x + dx * t;
          const y = a.y + dy * t - (floor + 0.55) * (lift / floors);
          ctx.fillStyle = "rgba(92, 132, 156, 0.72)";
          ctx.fillRect(x - 1.1, y - 1.4, 2.2, 2.8);
        }
      }
    }
  }
  ctx.beginPath();
  ordered.forEach((point, index) => {
    const y = point.y - lift;
    if (index === 0) ctx.moveTo(point.x, y);
    else ctx.lineTo(point.x, y);
  });
  ctx.closePath();
  ctx.fillStyle = style.roof;
  ctx.fill();
  ctx.strokeStyle = style.edge;
  ctx.lineWidth = 0.7;
  ctx.stroke();
}

export function pointInMass(lng: number, lat: number, ring: [number, number][]) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    const hit = yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / ((yj - yi) || 1e-12) + xi;
    if (hit) inside = !inside;
  }
  return inside;
}
