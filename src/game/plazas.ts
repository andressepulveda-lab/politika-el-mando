import type { RegionId, Territory } from "../types";

const MUNI: Record<string, { file: string; caption: string }> = {
  "76147": { file: "muni-cartago.webp", caption: "Parque de Bolívar · Cartago" },
  "11001": { file: "muni-bogota.webp", caption: "Plaza de Bolívar · Bogotá" },
  "05001": { file: "muni-medellin.webp", caption: "Plaza Botero · Medellín" },
  "76001": { file: "muni-cali.webp", caption: "Plaza de Cayzedo · Cali" },
  "08001": { file: "muni-barranquilla.webp", caption: "Catedral · Barranquilla" },
  "13001": { file: "muni-cartagena.webp", caption: "Torre del Reloj · Cartagena" },
  "76109": { file: "muni-buenaventura.webp", caption: "Malecón y puerto · Buenaventura" },
  "66001": { file: "muni-pereira.webp", caption: "Plaza de Bolívar · Pereira" },
  "68001": { file: "muni-bucaramanga.webp", caption: "Parque y catedral · Bucaramanga" },
  "27001": { file: "muni-quibdo.webp", caption: "Malecón del Atrato · Quibdó" },
};

const REGION_FILE: Record<RegionId, string> = {
  andino: "region-andina-cafetera.webp",
  cafetero: "region-andina-cafetera.webp",
  ciudad: "region-andina-cafetera.webp",
  caribe: "region-caribe.webp",
  pacifico: "region-pacifico.webp",
  llano: "region-llanos.webp",
  amazonia: "region-amazonia.webp",
};

const REGION_NAME: Record<RegionId, string> = {
  andino: "Andina y cafetera",
  cafetero: "Andina y cafetera",
  ciudad: "Andina y cafetera",
  caribe: "Caribe",
  pacifico: "Pacífico",
  llano: "Llanos",
  amazonia: "Amazonía",
};

const DEPTO_DEL = new Set(["Valle del Cauca", "Atlántico", "Chocó"]);

export interface PlazaScene {
  src: string;
  fallback: string;
  caption: string;
  photo?: string;
  viewLabel?: string;
}

interface PlazaEntry {
  divipola: string;
  nombre: string;
  departamento: string;
  foto: string | null;
  tipo: "plaza_o_parque_principal" | "foto_municipio" | "sin_foto_verificada";
}

interface PlazaIndex {
  municipios: Record<string, PlazaEntry>;
  por_nombre: Record<string, string[]>;
}

let indexPromise: Promise<PlazaIndex> | null = null;

export function foldName(value: string) {
  return value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
}

export function departmentSlug(territory: Pick<Territory, "id" | "name">) {
  const folded = foldName(territory.name);
  if (territory.id === "11" || folded.startsWith("bogota")) return "bogota-dc";
  if (territory.id === "88" || folded.includes("san andres")) return "san-andres";
  return folded.replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

function regionalFile(region: RegionId) {
  return REGION_FILE[region] ?? REGION_FILE.andino;
}

export function regionalScene(territory: Territory): PlazaScene {
  const fallback = `/plazas/${regionalFile(territory.region)}`;
  return {
    src: fallback,
    fallback,
    caption: territory.kind === "municipio" ? territory.name : `${REGION_NAME[territory.region]} · ${territory.name}`,
    viewLabel: `Escena regional · ${REGION_NAME[territory.region]}`,
  };
}

function departmentCaption(name: string) {
  if (DEPTO_DEL.has(name)) return `Referencias del ${name}`;
  return `Referencias de ${name}`;
}

export function plazaFor(territory: Territory): PlazaScene {
  const regional = regionalScene(territory);

  if (territory.kind === "nacion" || territory.id === "CO") {
    return {
      src: "/plazas/colombia-plaza.webp",
      fallback: regional.fallback,
      caption: "Panorámica de Colombia",
    };
  }

  if (territory.kind === "departamento") {
    const file = `depto-${departmentSlug(territory)}.webp`;
    return {
      src: `/plazas/${file}`,
      fallback: regional.fallback,
      caption: departmentCaption(territory.name),
    };
  }

  const flagship = MUNI[territory.id];
  if (flagship) {
    return {
      src: `/plazas/${flagship.file}`,
      fallback: regional.fallback,
      caption: flagship.caption,
    };
  }

  return regional;
}

export function loadPlazaIndex() {
  if (!indexPromise) {
    indexPromise = fetch("/data/politika-1103-plazas.json").then((response) => {
      if (!response.ok) throw new Error("No cargó el índice de plazas");
      return response.json() as Promise<PlazaIndex>;
    }).catch((error) => {
      indexPromise = null;
      throw error;
    });
  }
  return indexPromise;
}

function safePhoto(url: string | null | undefined) {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:") return null;
    if (parsed.hostname !== "commons.wikimedia.org" && parsed.hostname !== "upload.wikimedia.org" && parsed.hostname !== "thumb.wikimedia.org") return null;
    if (parsed.hostname === "commons.wikimedia.org" && parsed.pathname.includes("Special:FilePath")) {
      parsed.searchParams.set("width", "1600");
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

function entryFor(index: PlazaIndex, territory: Territory) {
  const direct = index.municipios[territory.id] ?? index.municipios[territory.id.padStart(5, "0")];
  if (direct) return direct;
  const codes = index.por_nombre[foldName(territory.name).replace(/[^a-z0-9]+/g, "")] ?? [];
  const matched = codes
    .map((code) => index.municipios[code])
    .filter((entry) => entry && foldName(entry.departamento) === foldName(territory.departmentName));
  return matched.length === 1 ? matched[0] : null;
}

export async function resolvePlaza(territory: Territory): Promise<PlazaScene> {
  const local = plazaFor(territory);
  if (territory.kind !== "municipio" || MUNI[territory.id]) return local;

  try {
    const index = await loadPlazaIndex();
    const entry = entryFor(index, territory);
    const photo = safePhoto(entry?.foto);
    if (!entry || !photo || entry.tipo === "sin_foto_verificada") return regionalScene(territory);
    const code = entry.divipola || territory.id;
    return {
      ...regionalScene(territory),
      caption: territory.name,
      photo,
      viewLabel: entry.tipo === "plaza_o_parque_principal"
        ? `Plaza principal real · DIVIPOLA ${code}`
        : `Vista real verificada · DIVIPOLA ${code}`,
    };
  } catch {
    return regionalScene(territory);
  }
}
