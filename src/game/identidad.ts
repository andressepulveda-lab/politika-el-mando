export type PisoTermico = "cálido" | "templado" | "frío" | "páramo";
export type ProductoTipo = "cafe" | "cana" | "platano" | "arroz" | "papa" | "maiz" | "cacao" | "palma" | "cultivo" | "ganaderia";
export type RiesgoTipo = "inundacion" | "avalancha" | "derrumbe" | "sequia";

export interface Identidad {
  altitudM: number | null;
  altitudFuente: string;
  piso: PisoTermico | null;
  pisoFuente: string;
  pisoEstimado: boolean;
  temperaturaC: number | null;
  temperaturaFuente: string | null;
  producto: {
    nombre: string;
    tipo: ProductoTipo;
    toneladas?: number;
    cabezas?: number;
    fuente: string;
    estimado: boolean;
  } | null;
  reses: number | null;
  resesFuente: string | null;
  rios: string[];
  riosFuente: string | null;
  fiesta: {
    nombre: string;
    mes: number | null;
    frase: string;
    fuente: string;
  } | null;
  plaza: {
    tipo: string | null;
    foto: string | null;
    archivo: string | null;
    fuente: string | null;
  };
  riesgos: { tipo: RiesgoTipo; eventos: number; fuente: string }[];
}

interface Pack {
  municipios: Record<string, Identidad>;
}

let pending: Promise<Pack | null> | null = null;

export function loadIdentidadPack() {
  if (!pending) {
    pending = fetch("/data/identidad.json")
      .then(async (response) => (response.ok ? await response.json() as Pack : null))
      .catch(() => null);
  }
  return pending;
}

export async function loadIdentidad(divipola: string) {
  const pack = await loadIdentidadPack();
  return pack?.municipios[divipola] ?? null;
}

export function quarterOfMonth(month: number) {
  return Math.min(4, Math.max(1, Math.ceil(month / 3)));
}

export function festivalQuarter(id: string, fiesta: Identidad["fiesta"]) {
  if (!fiesta) return null;
  // Una frase de fundación no es una fiesta del trimestre, aunque nombre al patrono.
  if (/^\s*Fue fundad[oa]\b/i.test(fiesta.frase)) return null;
  if (fiesta.mes) return { quarter: quarterOfMonth(fiesta.mes), mesEstimado: false };
  let hash = 2166136261;
  for (let i = 0; i < id.length; i++) {
    hash ^= id.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return { quarter: (hash >>> 0) % 4 + 1, mesEstimado: true };
}
