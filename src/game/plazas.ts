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

const DEPTO: Record<string, { file: string; caption: string }> = {
  "76": { file: "depto-valle-del-cauca.webp", caption: "Referencias del Valle del Cauca" },
  "05": { file: "depto-antioquia.webp", caption: "Referencias de Antioquia" },
  "25": { file: "depto-cundinamarca.webp", caption: "Referencias de Cundinamarca" },
  "13": { file: "depto-bolivar.webp", caption: "Referencias de Bolívar" },
  "08": { file: "depto-atlantico.webp", caption: "Referencias del Atlántico" },
  "68": { file: "depto-santander.webp", caption: "Referencias de Santander" },
  "52": { file: "depto-narino.webp", caption: "Referencias de Nariño" },
  "44": { file: "depto-la-guajira.webp", caption: "Referencias de La Guajira" },
  "27": { file: "depto-choco.webp", caption: "Referencias del Chocó" },
  "88": { file: "depto-san-andres.webp", caption: "Referencias de San Andrés" },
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

const REGION_CAPTION: Record<RegionId, string> = {
  andino: "Plaza andina y cafetera",
  cafetero: "Plaza andina y cafetera",
  ciudad: "Plaza andina y cafetera",
  caribe: "Plaza del Caribe",
  pacifico: "Plaza del Pacífico",
  llano: "Plaza de los Llanos",
  amazonia: "Plaza de la Amazonía",
};

export interface PlazaScene {
  src: string;
  fallback: string;
  caption: string;
}

export function plazaFor(territory: Territory): PlazaScene {
  const fallbackFile = REGION_FILE[territory.region] ?? REGION_FILE.andino;
  const fallback = `/images/plazas/${fallbackFile}`;

  if (territory.kind === "nacion" || territory.id === "CO") {
    return {
      src: "/images/plazas/colombia-plaza.webp",
      fallback,
      caption: "Panorámica de Colombia",
    };
  }

  if (territory.kind === "departamento") {
    const exact = DEPTO[territory.id];
    if (exact) {
      return { src: `/images/plazas/${exact.file}`, fallback, caption: exact.caption };
    }
    return {
      src: fallback,
      fallback,
      caption: `${REGION_CAPTION[territory.region]} · ${territory.name}`,
    };
  }

  const exact = MUNI[territory.id];
  if (exact) {
    return { src: `/images/plazas/${exact.file}`, fallback, caption: exact.caption };
  }
  return {
    src: fallback,
    fallback,
    caption: `${REGION_CAPTION[territory.region]} · ${territory.name}`,
  };
}
