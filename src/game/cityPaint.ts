import type { SpriteKind } from "./citySprites";

export type Climate = "caliente" | "montana" | "costa" | "pacifico" | "llano";

export interface PaintSprite {
  image: CanvasImageSource;
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}

export interface PaintPack {
  climate: Climate;
  houses: PaintSprite[];
  stilts: PaintSprite[];
  street: PaintSprite[];
  boats: PaintSprite[];
  civic: Partial<Record<SpriteKind, PaintSprite[]>>;
  vehicles: Record<string, PaintSprite>;
  people: PaintSprite[];
  obra: PaintSprite[];
  condor: PaintSprite | null;
  fondo: HTMLImageElement | null;
}

const PACIFIC = new Set([
  "76109", "52835", "52390", "52696", "52490", "52427", "52621", "52079",
  "19318", "19418", "19573", "19809", "19780", "19455", "27250", "27001",
  "27006", "27025", "27050", "27073", "27075", "27077", "27099", "27135",
  "27150", "27160", "27205", "27245", "27361", "27372", "27413", "27425",
  "27430", "27450", "27491", "27495", "27615", "27660", "27800", "27810",
]);

const HOUSES: Record<Climate, string[]> = {
  caliente: ["caliente-0", "caliente-1", "caliente-2", "caliente2-0", "caliente2-1", "caliente2-2"],
  montana: ["montana-0", "montana-1", "montana-2", "montana2-1", "montana2-2"],
  costa: ["costa-0", "costa-1", "costa-2", "costa2-0", "costa2-1", "costa2-2"],
  pacifico: ["pacifico-0", "pacifico-1", "pacifico-2", "pacifico2-0", "pacifico2-1", "pacifico2-2"],
  llano: ["llano3-0", "llano3-1", "llano3-2", "llano3-3", "llano2-1", "llano-0", "llano-1", "llano2-0"],
};

const BOATS: Record<Climate, string[]> = {
  caliente: ["costa-3"],
  montana: ["costa-3"],
  costa: ["costa-3"],
  pacifico: ["pacifico-3"],
  llano: ["costa-3"],
};

const FONDO: Record<Climate, string> = {
  caliente: "fondo-montana",
  montana: "fondo-montana",
  costa: "fondo-mar",
  pacifico: "fondo-pacifico",
  llano: "fondo-llano",
};

const CIVIC: Partial<Record<SpriteKind, string[]>> = {
  church: ["civic-0", "civic2-4"],
  alcaldia: ["civic-1", "civic3-0"],
  school: ["civic-2", "civic3-1"],
  hospital: ["civic-3", "civic3-3"],
  mercado: ["civic-4", "civic3-2"],
  coliseo: ["civic2-1"],
  tower: ["civic2-0", "tower-1"],
  parque: ["civic2-3"],
  shop: ["shop-0", "shop-1", "midrise-1"],
  block: ["midrise-0", "midrise-1", "midrise-2", "civic2-2"],
};

const VEHICLES: Record<string, string> = {
  bus: "vehicles-0",
  carro: "vehicles-1",
  moto: "vehicles-2",
  chiva: "vehicles-3",
  bomberos: "vehicles-4",
  ambulancia: "vehicles-5",
  patrulla: "vehicles-6",
  taxi: "vehicles2-1",
  camion: "vehicles2-4",
};

const PEOPLE = [
  "people-0", "people-1", "people-2", "people-3", "people-4", "people-5",
  "people2-0", "people2-1", "people2-2", "people2-3", "people2-4", "people2-5",
];

const OBRA = ["obra-0", "obra-1", "obra-2", "obra-3"];

const cache = new Map<Climate, Promise<PaintPack>>();
let sharedAtlas: Promise<AtlasFile | null> | null = null;

interface AtlasFrame {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface AtlasFile {
  image: HTMLImageElement;
  frames: Record<string, AtlasFrame>;
}

let boardClimate: Climate | null = null;

export function setBoardClimate(climate: Climate | null) {
  boardClimate = climate;
}

export function climateFor(id: string): Climate {
  if (boardClimate) return boardClimate;
  if (PACIFIC.has(id) || id.startsWith("27")) return "pacifico";
  const dep = id.slice(0, 2);
  if (dep === "08" || dep === "13" || dep === "20" || dep === "23" || dep === "44" || dep === "47" || dep === "70" || dep === "88") return "costa";
  if (dep === "50" || dep === "81" || dep === "85" || dep === "95" || dep === "99") return "llano";
  if (dep === "41" || dep === "73" || dep === "76" || dep === "91" || dep === "94" || dep === "97") return "caliente";
  return "montana";
}

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(src));
    img.src = src;
  });
}

async function loadAtlas(name: string): Promise<AtlasFile | null> {
  try {
    const res = await fetch(`/sprites/${name}.json`);
    if (!res.ok) return null;
    const data = await res.json() as { image: string; frames: Record<string, AtlasFrame> };
    const image = await loadImage(`/sprites/${data.image}`);
    return { image, frames: data.frames };
  } catch {
    return null;
  }
}

function frameOf(atlas: AtlasFile | null, name: string): PaintSprite | null {
  const frame = atlas?.frames[name];
  if (!atlas || !frame) return null;
  return { image: atlas.image, sx: frame.x, sy: frame.y, sw: frame.w, sh: frame.h };
}

async function spriteOf(atlas: AtlasFile | null, name: string): Promise<PaintSprite | null> {
  const hit = frameOf(atlas, name);
  if (hit) return hit;
  try {
    const image = await loadImage(`/sprites/${name}.webp`);
    return { image, sx: 0, sy: 0, sw: image.width, sh: image.height };
  } catch {
    return null;
  }
}

async function many(atlas: AtlasFile | null, names: string[]) {
  const loaded = await Promise.all(names.map((name) => spriteOf(atlas, name)));
  return loaded.filter((item): item is PaintSprite => Boolean(item));
}

export function loadFondo(name: string) {
  return loadImage(`/sprites/${name}.webp`).catch(() => null);
}

export function loadPaint(climate: Climate): Promise<PaintPack> {
  const hit = cache.get(climate);
  if (hit) return hit;
  const pending = (async () => {
    if (!sharedAtlas) sharedAtlas = loadAtlas("atlas-comun");
    const [housesAtlas, shared, fondo] = await Promise.all([
      loadAtlas(`atlas-${climate}`),
      sharedAtlas,
      loadImage(`/sprites/${FONDO[climate]}.webp`).catch(() => null),
    ]);
    const stiltNames = climate === "costa"
      ? ["costa-0", "costa-1", "costa-2"]
      : climate === "pacifico"
        ? ["pacifico-0", "pacifico-1", "pacifico-2", "pacifico2-0", "pacifico2-1", "pacifico2-2"]
        : [];
    const streetNames = climate === "costa"
      ? ["costa2-0", "costa2-1", "costa2-2"]
      : climate === "pacifico"
        ? ["pacifico2-0", "pacifico2-1", "pacifico2-2"]
        : HOUSES[climate];
    const [houses, stilts, street, boats, people, obra] = await Promise.all([
      many(housesAtlas, HOUSES[climate]),
      many(housesAtlas, stiltNames),
      many(housesAtlas, streetNames),
      many(housesAtlas, BOATS[climate]),
      many(shared, PEOPLE),
      many(shared, OBRA),
    ]);
    const civic: PaintPack["civic"] = {};
    await Promise.all(Object.entries(CIVIC).map(async ([kind, names]) => {
      civic[kind as SpriteKind] = await many(shared, names ?? []);
    }));
    const vehicles: Record<string, PaintSprite> = {};
    await Promise.all(Object.entries(VEHICLES).map(async ([kind, name]) => {
      const sprite = await spriteOf(shared, name);
      if (sprite) vehicles[kind] = sprite;
    }));
    const condor = await spriteOf(shared, "condor-0");
    return { climate, houses: street.length ? [...street, ...stilts] : houses, stilts, street, boats, civic, vehicles, people, obra, condor, fondo };
  })();
  cache.set(climate, pending);
  return pending;
}

export function paintImage(pack: PaintPack | null, kind: SpriteKind, variant: number, shore = false): PaintSprite | null {
  if (!pack) return null;
  if (kind === "house") {
    if (shore && pack.stilts.length) return pack.stilts[variant % pack.stilts.length] ?? null;
    const street = pack.street.length ? pack.street : pack.houses;
    return street[variant % Math.max(1, street.length)] ?? null;
  }
  if (kind === "boat") return pack.boats[variant % Math.max(1, pack.boats.length)] ?? null;
  const pool = pack.civic[kind];
  if (pool?.length) return pool[variant % pool.length] ?? null;
  if (kind === "tree") return null;
  return pack.houses[variant % Math.max(1, pack.houses.length)] ?? null;
}

export function drawPainted(
  ctx: CanvasRenderingContext2D,
  sprite: PaintSprite,
  x: number,
  y: number,
  size: number,
) {
  const ratio = sprite.sw / Math.max(1, sprite.sh);
  const h = size;
  const w = size * ratio;
  ctx.drawImage(sprite.image, sprite.sx, sprite.sy, sprite.sw, sprite.sh, x - w * 0.5, y - h * 0.9, w, h);
}
