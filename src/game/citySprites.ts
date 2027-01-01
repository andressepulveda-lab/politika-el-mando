export type SpriteKind = "house" | "shop" | "tower" | "church" | "school" | "hospital" | "block" | "tree" | "alcaldia" | "mercado" | "coliseo" | "parque" | "boat";

export interface SpriteAtlas {
  canvas: HTMLCanvasElement;
  cell: number;
  index: Record<string, number>;
}

export const SPRITE_FOOT_M: Record<SpriteKind, number> = {
  house: 15,
  shop: 15,
  tower: 16,
  church: 28,
  school: 22,
  hospital: 22,
  block: 46,
  tree: 7,
  alcaldia: 24,
  mercado: 24,
  coliseo: 26,
  parque: 22,
  boat: 16,
};

const KINDS: SpriteKind[] = ["house", "shop", "tower", "church", "school", "hospital", "block", "tree", "alcaldia", "mercado", "coliseo", "parque", "boat"];
const CELL = 160;

function face(ctx: CanvasRenderingContext2D, pts: [number, number][], fill: string) {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

function iso(x: number, y: number, z: number) {
  return { x: (x - y) * 0.92, y: (x + y) * 0.5 - z };
}

function block(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  w: number,
  d: number,
  h: number,
  left: string,
  right: string,
  roof: string,
) {
  const p = (x: number, y: number, z: number) => {
    const q = iso(x, y, z);
    return [cx + q.x, cy + q.y] as [number, number];
  };
  face(ctx, [p(-w, d, 0), p(w, d, 0), p(w, d, h), p(-w, d, h)], left);
  face(ctx, [p(w, -d, 0), p(w, d, 0), p(w, d, h), p(w, -d, h)], right);
  face(ctx, [p(-w, -d, h), p(w, -d, h), p(w, d, h), p(-w, d, h)], roof);
  ctx.strokeStyle = "rgba(60, 36, 18, 0.18)";
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(...p(-w, d, 0));
  ctx.lineTo(...p(w, d, 0));
  ctx.lineTo(...p(w, d, h));
  ctx.stroke();
  return p;
}

function windows(
  ctx: CanvasRenderingContext2D,
  p: (x: number, y: number, z: number) => [number, number],
  night: boolean,
  w: number,
  d: number,
  h: number,
) {
  for (let z = 5; z < h - 3; z += 6) {
    for (let x = -w + 3; x < w - 2; x += 5.4) {
      const a = p(x, d + 0.2, z);
      ctx.fillStyle = night ? "#fde68a" : "#7eb6d6";
      ctx.fillRect(a[0], a[1], 2.6, 3);
      if (night) {
        ctx.fillStyle = "rgba(253, 224, 71, 0.35)";
        ctx.fillRect(a[0] - 0.6, a[1] - 0.4, 3.6, 3.8);
      }
    }
    for (let y = -d + 3; y < d - 2; y += 5.4) {
      const a = p(w + 0.2, y, z);
      ctx.fillStyle = night ? "#f6d56a" : "#5e97b8";
      ctx.fillRect(a[0], a[1], 2.3, 2.8);
    }
  }
}

function tiles(
  ctx: CanvasRenderingContext2D,
  a: [number, number],
  b: [number, number],
  c: [number, number],
  color: string,
) {
  ctx.strokeStyle = color;
  ctx.lineWidth = 0.7;
  for (let i = 1; i < 5; i++) {
    const t = i / 5;
    ctx.beginPath();
    ctx.moveTo(a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t);
    ctx.lineTo(b[0] + (c[0] - b[0]) * t, b[1] + (c[1] - b[1]) * t);
    ctx.stroke();
  }
}

function gable(
  ctx: CanvasRenderingContext2D,
  p: (x: number, y: number, z: number) => [number, number],
  w: number,
  d: number,
  h: number,
  peak: number,
  left: string,
  right: string,
  front: string,
) {
  const top = p(0, 0, peak);
  face(ctx, [p(-w, -d, h), p(w, -d, h), top], left);
  face(ctx, [p(w, -d, h), p(w, d, h), top], right);
  face(ctx, [p(-w, d, h), p(w, d, h), top], front);
  tiles(ctx, p(-w, d, h), p(w, d, h), top, "rgba(70, 24, 16, 0.28)");
}

function shadow(ctx: CanvasRenderingContext2D, cx: number, cy: number, night: boolean, wide: number) {
  ctx.fillStyle = night ? "rgba(0, 0, 0, 0.46)" : "rgba(78, 42, 14, 0.32)";
  ctx.beginPath();
  ctx.ellipse(cx + 14, cy + 10, wide * 1.08, wide * 0.36, -0.5, 0, Math.PI * 2);
  ctx.fill();
}

function palm(ctx: CanvasRenderingContext2D, cx: number, cy: number, night: boolean) {
  shadow(ctx, cx, cy, night, 18);
  ctx.strokeStyle = night ? "#6b4a28" : "#8a5a2b";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.quadraticCurveTo(cx + 3, cy - 16, cx - 1, cy - 30);
  ctx.stroke();
  ctx.strokeStyle = night ? "#1f5a38" : "#2f8a45";
  ctx.lineWidth = 2.2;
  for (const [dx, dy] of [[-16, -8], [-10, -16], [2, -18], [14, -12], [16, -2], [-18, 0]] as const) {
    ctx.beginPath();
    ctx.moveTo(cx - 1, cy - 30);
    ctx.quadraticCurveTo(cx + dx * 0.45, cy - 30 + dy * 0.2, cx + dx, cy - 30 + dy);
    ctx.stroke();
  }
}

function paint(ctx: CanvasRenderingContext2D, kind: SpriteKind, night: boolean, variant: number) {
  const cx = 80;
  const cy = 122;
  ctx.clearRect(0, 0, CELL, CELL);
  const drawn = kind === "alcaldia" ? "school" : kind === "mercado" || kind === "parque" ? "shop" : kind === "coliseo" || kind === "boat" ? "tower" : kind;

  if (drawn === "tree") {
    if (variant === 2) {
      palm(ctx, cx, cy, night);
      return;
    }
    shadow(ctx, cx, cy, night, 18);
    ctx.fillStyle = "#6b4423";
    ctx.fillRect(cx - 2, cy - 16, 5, 18);
    ctx.fillStyle = night ? "#1d4a30" : variant % 2 ? "#3d8a42" : "#2f7438";
    ctx.beginPath();
    ctx.ellipse(cx, cy - 26, 14, 16, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = night ? "#2c6844" : "#67b45c";
    ctx.beginPath();
    ctx.ellipse(cx - 5, cy - 30, 7, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  if (kind === "house") {
    shadow(ctx, cx, cy, night, 28);
    const wallL = night ? "#e8c49a" : "#f3c98a";
    const wallR = night ? "#8d5a38" : "#b56a3e";
    const p = block(ctx, cx, cy, 18, 13, 16, wallL, wallR, night ? "#6e3026" : "#b5523c");
    gable(ctx, p, 19, 14, 16, 30, night ? "#8d3c2c" : "#d4654a", night ? "#64281e" : "#9a3828", night ? "#743024" : "#c04a36");
    windows(ctx, p, night, 18, 13, 16);
    const door = p(-1, 13.2, 0);
    ctx.fillStyle = "#6b3f24";
    ctx.fillRect(door[0], door[1] - 8, 4.6, 8);
    return;
  }

  if (drawn === "shop") {
    shadow(ctx, cx, cy, night, 30);
    const p = block(ctx, cx, cy, 18, 13, 17, night ? "#e0ccae" : "#f7ead4", night ? "#a48b6c" : "#dfc29a", night ? "#6a645c" : "#efe6d8");
    windows(ctx, p, night, 18, 13, 13);
    const awning = ["#e11d48", "#0f766e", "#c2410c"][variant % 3];
    face(ctx, [p(-18, 13, 12), p(18, 13, 12), p(20, 19, 6), p(-20, 19, 6)], awning);
    ctx.fillStyle = night ? "#fde68a" : "#fff7ed";
    const stripe = p(0, 15, 8);
    ctx.fillRect(stripe[0] - 9, stripe[1], 18, 1.3);
    const door = p(2, 12.2, 0);
    ctx.fillStyle = night ? "#3f2a1c" : "#7c4a2d";
    ctx.fillRect(door[0], door[1] - 8, 5, 8);
    return;
  }

  if (drawn === "tower") {
    shadow(ctx, cx, cy, night, 26);
    const h = 32 + (variant % 3) * 6;
    const p = block(ctx, cx, cy, 13, 11, h, night ? "#e4c8a4" : "#f0d2a4", night ? "#8a6244" : "#c48458", night ? "#6a3a2c" : "#c45c42");
    windows(ctx, p, night, 13, 11, h);
    face(ctx, [p(-9, -7, h + 2), p(9, -7, h + 2), p(9, 7, h + 2), p(-9, 7, h + 2)], night ? "#5c4034" : "#e7c39a");
    ctx.strokeStyle = night ? "#d6b48a" : "#8a5a38";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(...p(-9, 7, h + 2));
    ctx.lineTo(...p(9, 7, h + 2));
    ctx.lineTo(...p(9, 7, h + 5));
    ctx.lineTo(...p(-9, 7, h + 5));
    ctx.closePath();
    ctx.stroke();
    return;
  }

  if (drawn === "church") {
    shadow(ctx, cx, cy, night, 48);
    const wallL = night ? "#f0e2c4" : "#fff8ea";
    const wallR = night ? "#b7a48a" : "#e4d0ae";
    const p = block(ctx, cx, cy + 4, 22, 16, 24, wallL, wallR, night ? "#7a382c" : "#c4523a");
    block(ctx, cx - 30, cy + 6, 8, 8, 56, wallL, wallR, night ? "#7a382c" : "#b4533c");
    block(ctx, cx + 30, cy + 8, 8, 8, 56, wallL, wallR, night ? "#7a382c" : "#b4533c");
    gable(ctx, p, 23, 17, 24, 42, night ? "#8a3828" : "#d4654a", night ? "#64281e" : "#9a3828", night ? "#743024" : "#c04a36");
    ctx.fillStyle = night ? "#fde68a" : "#7c4a2d";
    const door = p(0, 16.2, 1);
    ctx.fillRect(door[0] - 3.4, door[1] - 14, 6.8, 14);
    ctx.strokeStyle = night ? "#fde68a" : "#fff7ed";
    ctx.lineWidth = 1.6;
    for (const tx of [cx - 30, cx + 30]) {
      ctx.beginPath();
      ctx.moveTo(tx, cy - 62);
      ctx.lineTo(tx, cy - 48);
      ctx.moveTo(tx - 4.5, cy - 55);
      ctx.lineTo(tx + 4.5, cy - 55);
      ctx.stroke();
    }
    return;
  }

  if (drawn === "school") {
    shadow(ctx, cx, cy, night, 32);
    const p = block(ctx, cx, cy, 22, 14, 15, night ? "#d7e7a8" : "#f3f0c8", night ? "#7d8a52" : "#d2c98a", night ? "#3f6212" : "#efe4b0");
    block(ctx, cx + 16, cy + 6, 8, 7, 10, night ? "#d7e7a8" : "#f3f0c8", night ? "#7d8a52" : "#d2c98a", night ? "#3f6212" : "#efe4b0");
    windows(ctx, p, night, 22, 14, 15);
    ctx.fillStyle = "#166534";
    const sign = p(0, 13.4, 12);
    ctx.fillRect(sign[0] - 13, sign[1] - 6, 26, 7);
    ctx.fillStyle = "#ecfccb";
    ctx.font = "7px sans-serif";
    ctx.fillText("COLEGIO", sign[0] - 12, sign[1]);
    return;
  }

  if (drawn === "hospital") {
    shadow(ctx, cx, cy, night, 32);
    const p = block(ctx, cx, cy, 18, 12, 22, night ? "#f8d0d4" : "#fff4f2", night ? "#b07880" : "#efc4c8", night ? "#9f1239" : "#f8e4e2");
    block(ctx, cx - 16, cy + 8, 9, 8, 14, night ? "#f8d0d4" : "#fff4f2", night ? "#b07880" : "#efc4c8", night ? "#9f1239" : "#f8e4e2");
    windows(ctx, p, night, 18, 12, 22);
    ctx.fillStyle = "#e11d48";
    const cross = p(0, 0, 24);
    ctx.fillRect(cross[0] - 1.8, cross[1] - 8, 3.6, 12);
    ctx.fillRect(cross[0] - 6, cross[1] - 3, 12, 3.6);
    ctx.fillStyle = "#9f1239";
    const sign = p(0, 13.4, 9);
    ctx.fillRect(sign[0] - 14, sign[1] - 5, 28, 6);
    ctx.fillStyle = "#fff1f2";
    ctx.font = "6px sans-serif";
    ctx.fillText("HOSPITAL", sign[0] - 13, sign[1]);
    return;
  }

  shadow(ctx, cx, cy, night, 46);
  const wallL = night ? "#e0c09a" : "#f3d2a8";
  const wallR = night ? "#9a704c" : "#c48a5c";
  const roofL = night ? "#8a3828" : "#d4654a";
  const roofR = night ? "#64281e" : "#9a3828";
  const roofF = night ? "#743024" : "#c04a36";
  const spots: [number, number, number][] = [[-16, 8, 14], [14, 4, 16 + (variant % 3) * 3], [-2, -12, 18], [18, -10, 13]];
  for (const [dx, dy, h] of spots) {
    const p = block(ctx, cx + dx, cy + dy, 12, 9, h, wallL, wallR, night ? "#6e3026" : "#b5523c");
    gable(ctx, p, 13, 10, h, h + 10, roofL, roofR, roofF);
  }
}

export function buildAtlas(): SpriteAtlas {
  const canvas = document.createElement("canvas");
  canvas.width = CELL * 3;
  canvas.height = CELL * KINDS.length * 2;
  const ctx = canvas.getContext("2d");
  const index: Record<string, number> = {};
  if (!ctx) return { canvas, cell: CELL, index };
  let slot = 0;
  for (const night of [false, true]) {
    for (const kind of KINDS) {
      for (let variant = 0; variant < 3; variant++) {
        const col = slot % 3;
        const row = Math.floor(slot / 3);
        ctx.save();
        ctx.translate(col * CELL, row * CELL);
        paint(ctx, kind, night, variant);
        ctx.restore();
        index[`${kind}:${night ? 1 : 0}:${variant}`] = slot;
        slot += 1;
      }
    }
  }
  return { canvas, cell: CELL, index };
}

export function spriteSlot(atlas: SpriteAtlas, kind: SpriteKind, night: boolean, variant: number) {
  return atlas.index[`${kind}:${night ? 1 : 0}:${variant % 3}`] ?? 0;
}
