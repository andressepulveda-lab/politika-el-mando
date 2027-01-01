export interface IndicadorMeta {
  nombre: string;
  unidad: string;
  fuente: string;
  url?: string;
  anio?: number | string;
  cobertura_municipios?: number;
  nota?: string;
}

export interface MunicipioDesafio {
  nombre: string;
  departamento: string;
  [key: string]: string | number | boolean | null;
}

export interface OpcionDesafio {
  opcion: string;
  descripcion: string;
  costo_estimado_cop: { min: number; max: number; nota: string };
  efecto_esperado_en_el_juego: string;
}

export interface Desafio {
  id: string;
  titulo: string;
  problema: string;
  problema_ninos?: string;
  indicadores: string[];
  nota_indicadores?: string;
  opciones: OpcionDesafio[];
  actores: string[];
  marco_legal: string[];
  casos_exito: { lugar: string; caso: string; resultado: string; url: string }[];
}

export interface CatalogoDesafios {
  meta: { nota_costos: string };
  desafios: Desafio[];
}

export interface PaqueteDesafios {
  meta: Record<string, IndicadorMeta>;
  municipios: Record<string, MunicipioDesafio>;
}

export interface AnoSimulado {
  ano: number;
  indice: number;
  nota: string;
}

let catalogoPromise: Promise<CatalogoDesafios> | null = null;
let paquetePromise: Promise<PaqueteDesafios> | null = null;

export function loadCatalogoDesafios() {
  catalogoPromise ??= fetch("/data/desafios/catalogo.json").then((res) => {
    if (!res.ok) throw new Error("No cargó el catálogo de desafíos.");
    return res.json() as Promise<CatalogoDesafios>;
  });
  return catalogoPromise;
}

export function loadMunicipiosDesafio() {
  paquetePromise ??= fetch("/data/desafios/municipios.json").then((res) => {
    if (!res.ok) throw new Error("No cargaron los indicadores municipales.");
    return res.json() as Promise<PaqueteDesafios>;
  });
  return paquetePromise;
}

export function formatIndicador(value: string | number | boolean | null | undefined, unidad: string) {
  if (value == null || value === "") return "Sin dato publicado";
  if (typeof value === "boolean") return value ? "Sí" : "No";
  if (typeof value === "number") {
    const shown = Number.isInteger(value) ? value.toLocaleString("es-CO") : value.toLocaleString("es-CO", { maximumFractionDigits: 2 });
    return `${shown} ${unidad}`.trim();
  }
  return String(value);
}

/** Índice de juego 0-100. No es el indicador oficial: resume si el dato real se ve mejor o peor. */
export function indiceInicial(desafio: Desafio, municipio: MunicipioDesafio) {
  const rates = desafio.indicadores
    .map((key) => municipio[key])
    .filter((value): value is number => typeof value === "number");
  if (!rates.length) return 50;
  const avg = rates.reduce((sum, value) => sum + value, 0) / rates.length;
  const key = desafio.indicadores.find((item) => typeof municipio[item] === "number") ?? "";
  const higherIsWorse = /tasa|casos|desercion|fecundidad|homicid|hurto|irca|ipm|nbi|emergenc|victima/.test(key);
  const scaled = higherIsWorse ? 78 - Math.min(50, avg / (avg > 40 ? 8 : 1.4)) : Math.min(82, Math.max(28, avg));
  return Math.round(Math.max(18, Math.min(86, scaled)));
}

export function simularCuatrienio(inicio: number, opciones: OpcionDesafio[], aliados: number): AnoSimulado[] {
  const fuerza = opciones.reduce((sum, opcion) => sum + Math.min(8, Math.round((opcion.costo_estimado_cop.max || 1) / 180_000_000) + 2), 0);
  const apoyo = Math.min(6, aliados * 2);
  const years: AnoSimulado[] = [];
  let indice = inicio;
  for (let ano = 1; ano <= 4; ano++) {
    const avance = Math.max(2, Math.round((fuerza + apoyo) / 2) - (ano === 1 ? 1 : 0));
    indice = Math.min(92, indice + avance);
    years.push({
      ano,
      indice,
      nota: ano === 1
        ? "Primer año: la política arranca y el dato del juego se mueve despacio."
        : `Año ${ano}: el índice del juego llega a ${indice}. Es una simulación, no una proyección oficial.`,
    });
  }
  return years;
}

export const RUTA_VIOLENCIA = [
  "Línea 155: orientación gratuita, 24 horas, para mujeres víctimas de violencia. No reemplaza la emergencia.",
  "Si hay peligro inmediato, línea 123.",
  "Comisaría de Familia: medidas de protección.",
  "Fiscalía y Policía: denuncia. La Personería orienta y vigila la ruta.",
  "Salud: atención médica y valoración. No se pide a la víctima que resuelva sola.",
];
