import type { CrisisKind, Territory } from "../types";
import { loadIdentidad } from "./identidad";
import { loadMunicipiosDesafio, type MunicipioDesafio } from "./desafios";

export const RIESGOS_STORE_PATH = "/cursor/stores/store-5b664994-cf69-4065-b535-afad6c773813/politika-riesgos-reales/riesgos-municipios.json";
export const RIESGOS_PUBLIC_URL = "/data/riesgos-municipios.json";
export const UNGRD_FUENTE = "UNGRD, emergencias reportadas 2019-2025, datos.gov.co";

export interface RiskEvidence {
  kind: CrisisKind;
  veces: number;
  anios: number[];
  fuente: string;
  detalle: string;
  natural: boolean;
  peso: number;
  sinAntecedentes?: boolean;
}

export interface RiskProfile {
  divipola: string;
  origen: "archivo" | "ungrd" | "ficha";
  items: RiskEvidence[];
}

const NATURAL = new Set<CrisisKind>(["inundacion", "deslizamiento", "vendaval", "incendio"]);

const EVENT_KIND: Record<string, CrisisKind> = {
  inundacion: "inundacion",
  creciente_subita: "inundacion",
  movimiento_en_masa: "deslizamiento",
  avenida_torrencial: "deslizamiento",
  vendaval: "vendaval",
  temporal: "vendaval",
  incendio_forestal: "incendio",
  sequia_desabastecimiento: "agua",
};

const SOCIAL_KIND: Record<string, CrisisKind> = {
  irca_2025: "agua",
  cobertura_acueducto_censo_2018: "agua",
  cobertura_alcantarillado_censo_2018: "basuras",
  homicidios_tasa_2025: "inseguridad",
  hurto_personas_tasa_2025: "inseguridad",
  lesiones_personales_tasa_2025: "inseguridad",
  delitos_sexuales_policia_tasa_2025: "inseguridad",
  violencia_intrafamiliar_policia_tasa_2025: "inseguridad",
  ipm_censo_2018: "fiscal",
  nbi_2018: "fiscal",
  desercion_escolar_2024: "fiscal",
  cobertura_neta_educacion_2024: "fiscal",
  fecundidad_15_19_2023: "fiscal",
};

let filePromise: Promise<unknown | null> | null = null;

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

function num(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function yearsBetween(start: unknown, end: unknown) {
  const a = num(start);
  const b = num(end);
  if (a == null && b == null) return [];
  if (a != null && b != null && a !== b) return [a, b];
  return [a ?? b ?? 0].filter((year) => year > 0);
}

export function loadRiesgosMunicipios() {
  if (!filePromise) {
    filePromise = fetch(RIESGOS_PUBLIC_URL)
      .then(async (response) => {
        if (!response.ok) return null;
        const type = response.headers.get("content-type") ?? "";
        if (type.includes("text/html")) return null;
        return response.json() as Promise<unknown>;
      })
      .catch(() => null);
  }
  return filePromise;
}

function municipalityNode(file: unknown, divipola: string): Record<string, unknown> | null {
  const root = asRecord(file);
  if (!root) return null;
  const bag = asRecord(root.municipios) ?? root;
  return asRecord(bag[divipola]);
}

function pushEvidence(items: RiskEvidence[], next: RiskEvidence) {
  const prev = items.find((item) => item.kind === next.kind);
  if (!prev) {
    items.push(next);
    return;
  }
  prev.veces += next.veces;
  prev.peso += next.peso;
  prev.anios = [...new Set([...prev.anios, ...next.anios])].sort((a, b) => a - b);
  prev.detalle = `${prev.detalle}; ${next.detalle}`;
  prev.natural = prev.natural || next.natural;
  if (next.veces > 0) prev.sinAntecedentes = false;
}

function ingestFile(file: unknown, divipola: string): RiskProfile | null {
  const node = municipalityNode(file, divipola);
  if (!node) return null;
  const items: RiskEvidence[] = [];
  const emergencias = asRecord(node.emergencias);
  const principales = new Map<string, number>();
  if (Array.isArray(node.riesgos_principales)) {
    for (const entry of node.riesgos_principales) {
      const row = asRecord(entry);
      if (typeof row?.tipo === "string") principales.set(row.tipo, num(row.peso) ?? 0);
    }
  }
  if (emergencias) {
    for (const [tipo, raw] of Object.entries(emergencias)) {
      const kind = EVENT_KIND[tipo];
      const row = asRecord(raw);
      const conteo = num(row?.conteo) ?? 0;
      if (!kind || conteo <= 0) continue;
      const pesoPrincipal = principales.get(tipo);
      pushEvidence(items, {
        kind,
        veces: conteo,
        anios: yearsBetween(row?.primer_anio, row?.ultimo_anio),
        fuente: UNGRD_FUENTE,
        detalle: `${tipo.replaceAll("_", " ")}: ${conteo}`,
        natural: NATURAL.has(kind),
        peso: Math.max(conteo, pesoPrincipal ? Math.round(pesoPrincipal * 10) : conteo),
      });
    }
  }
  if (Array.isArray(node.problemas_sociales_top)) {
    for (const entry of node.problemas_sociales_top) {
      const row = asRecord(entry);
      const campo = typeof row?.campo === "string" ? row.campo : "";
      const kind = SOCIAL_KIND[campo];
      if (!kind || !row) continue;
      const valor = num(row.valor);
      const percentil = num(row.percentil_gravedad) ?? 0.5;
      const nombre = typeof row.nombre === "string" ? row.nombre : campo;
      pushEvidence(items, {
        kind,
        veces: 0,
        anios: num(row.anio) ? [num(row.anio)!] : [],
        fuente: typeof row.fuente_indicador === "string" ? row.fuente_indicador : "Indicador municipal",
        detalle: `${nombre}: ${valor == null ? "sin dato" : valor.toLocaleString("es-CO")}`,
        natural: false,
        peso: Math.max(1, Math.round(percentil * 3)),
      });
    }
  }
  return { divipola, origen: "archivo", items };
}

function fromIdentidad(divipola: string, riesgos: { tipo: string; eventos: number; fuente: string }[]): RiskProfile {
  const items: RiskEvidence[] = [];
  for (const risk of riesgos) {
    const kind = EVENT_KIND[risk.tipo] ?? (risk.tipo === "derrumbe" || risk.tipo === "avalancha" ? "deslizamiento" : risk.tipo === "sequia" ? "agua" : null);
    if (!kind || risk.eventos <= 0) continue;
    pushEvidence(items, {
      kind,
      veces: risk.eventos,
      anios: [],
      fuente: risk.fuente,
      detalle: `${risk.eventos} ${risk.eventos === 1 ? "emergencia" : "emergencias"} de ${risk.tipo}`,
      natural: NATURAL.has(kind),
      peso: risk.eventos,
    });
  }
  return { divipola, origen: "ungrd", items };
}

function fromFicha(territory: Territory, row: MunicipioDesafio | null): RiskEvidence[] {
  const items: RiskEvidence[] = [];
  const irca = row?.irca_2025 ?? territory.facts.irca?.value ?? null;
  if (typeof irca === "number" && irca > 5) {
    items.push({
      kind: "agua",
      veces: 0,
      anios: [2025],
      fuente: territory.facts.irca?.source || "INS, IRCA",
      detalle: `IRCA ${irca.toLocaleString("es-CO")}`,
      natural: false,
      peso: 1,
    });
  }
  const gasto = territory.facts.ley617?.gfSobreIcldPct ?? territory.facts.ley617?.value ?? null;
  if (gasto != null) {
    items.push({
      kind: "fiscal",
      veces: 0,
      anios: territory.facts.ley617?.year ? [territory.facts.ley617.year] : [],
      fuente: territory.facts.ley617?.source || "Contraloría, Ley 617",
      detalle: `Gasto de funcionamiento ${gasto.toLocaleString("es-CO")}% de ICLD`,
      natural: false,
      peso: 1,
    });
  }
  return items;
}

export async function loadRiskProfile(territory: Territory): Promise<RiskProfile> {
  const file = await loadRiesgosMunicipios();
  const fromFile = file ? ingestFile(file, territory.id) : null;
  if (fromFile) return fromFile;
  const identidad = await loadIdentidad(territory.id);
  const base = fromIdentidad(territory.id, identidad?.riesgos ?? []);
  let row: MunicipioDesafio | null = null;
  try {
    const pack = await loadMunicipiosDesafio();
    row = pack.municipios[territory.id] ?? null;
  } catch {
    row = null;
  }
  const items = [...base.items];
  for (const extra of fromFicha(territory, row)) {
    if (items.some((item) => item.kind === extra.kind)) continue;
    items.push(extra);
  }
  return { divipola: territory.id, origen: base.items.length ? "ungrd" : "ficha", items };
}

export function evidenceFor(profile: RiskProfile | null | undefined, kind: CrisisKind) {
  return profile?.items.find((item) => item.kind === kind) ?? null;
}

export function eligibleFromProfile(profile: RiskProfile): CrisisKind[] {
  return profile.items
    .filter((item) => !item.sinAntecedentes)
    .filter((item) => item.natural ? item.veces > 0 : Boolean(item.detalle))
    .map((item) => item.kind);
}

export function pickFromProfile(seed: number, profile: RiskProfile): CrisisKind {
  const eligible = eligibleFromProfile(profile);
  if (!eligible.length) return "fiscal";
  const bag: CrisisKind[] = [];
  for (const kind of eligible) {
    const item = evidenceFor(profile, kind);
    const weight = Math.max(1, Math.round(item?.peso ?? item?.veces ?? 1));
    for (let i = 0; i < weight; i++) bag.push(kind);
  }
  return bag[Math.abs(seed) % bag.length] ?? eligible[0];
}

export function factsOnlyProfile(territory: Territory): RiskProfile {
  return { divipola: territory.id, origen: "ficha", items: fromFicha(territory, null) };
}

export function crisisEvidenceLine(crisis: { kind: CrisisKind; fuente: string | null; veces: number | null; anios?: number[]; evidencia: string | null }) {
  if (!crisis.fuente) return "Sin fuente de riesgo cargada para esta situación.";
  if (NATURAL.has(crisis.kind) && (crisis.veces ?? 0) > 0) {
    const n = crisis.veces ?? 0;
    const years = crisis.anios?.length ? ` · años ${crisis.anios.join("–")}` : "";
    const detail = crisis.evidencia ? ` · ${crisis.evidencia}` : "";
    return `UNGRD 2019-2025: ${n} ${n === 1 ? "evento" : "eventos"} · Fuente: ${crisis.fuente}${years}${detail}.`;
  }
  const years = crisis.anios?.length ? ` · ${crisis.anios.join(", ")}` : "";
  return `Fuente: ${crisis.fuente}${years}${crisis.evidencia ? ` · ${crisis.evidencia}` : ""}.`;
}
