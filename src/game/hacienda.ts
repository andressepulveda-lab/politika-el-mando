import type { GameState, ProjectKind, Territory } from "../types";
import { projectShare } from "./agenda";
import { PROJECTS } from "./content";

export type FundId = "educacion" | "salud" | "agua" | "proposito" | "sgr" | "libre";

export interface FundLine {
  id: FundId;
  label: string;
  amount: number;
  spent: number;
  left: number;
  status: "oficial" | "estimado";
  source: string;
}

export interface CashClose {
  quarter: number;
  opening: number;
  income: { label: string; amount: number; source: string }[];
  detail: { label: string; amount: number; source: string }[];
  expense: { label: string; amount: number; source: string }[];
  closing: number;
  reconciled: boolean;
}

const SGP_2026 = {
  total: 88_352_506_170_320,
  educacion: 49_616_610_963_034,
  salud: 20_622_281_544_600,
  agua: 4_556_339_605_748,
  proposito: 9_787_692_486_422,
  source: "DNP SICODIS, distribución SGP vigencia 2026",
};

const WORK_FUND: Record<ProjectKind, FundId> = {
  colegio: "educacion",
  hospital: "salud",
  acueducto: "agua",
  ptar: "agua",
  placa: "proposito",
  parque: "proposito",
  cai: "proposito",
  camaras: "proposito",
  mercado: "libre",
  solar: "libre",
};

export function fundFor(kind: ProjectKind): FundId {
  return WORK_FUND[kind] ?? "libre";
}

export function fundLabel(id: FundId) {
  if (id === "educacion") return "SGP educación";
  if (id === "salud") return "SGP salud";
  if (id === "agua") return "SGP agua potable";
  if (id === "proposito") return "SGP propósito general";
  if (id === "sgr") return "Regalías SGR";
  return "Inversión libre e ICLD";
}

export function workCost(state: GameState, kind: ProjectKind, share?: number) {
  const spec = PROJECTS.find((item) => item.kind === kind);
  const base = share ?? spec?.share ?? 0.05;
  return Math.round(state.annualIncome * projectShare(state, kind, base));
}

export function methodLabel(method: string) {
  if (method === "licitacion") return "Licitación pública";
  if (method === "abreviada") return "Selección abreviada";
  if (method === "directa") return "Contratación directa";
  return method;
}

export function workTerm(method: string) {
  if (method === "directa") return 2;
  if (method === "abreviada") return 3;
  return 4;
}

function factNumber(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function envelope(t: Territory) {
  const transfers = t.facts.oec?.transferenciasNacionCapital ?? 0;
  const share = (part: number) => Math.round(transfers * (part / SGP_2026.total));
  const inversion = factNumber(t.facts.oec?.inversion);
  return {
    educacion: share(SGP_2026.educacion),
    salud: share(SGP_2026.salud),
    agua: share(SGP_2026.agua),
    proposito: share(SGP_2026.proposito),
    sgr: t.facts.oec?.regalias ?? 0,
    libre: inversion ?? Math.round((t.facts.oec?.ingresosTotales ?? 0) * 0.18),
  };
}

export function fundSheet(state: GameState, t: Territory): FundLine[] {
  const amounts = envelope(t);
  const spent = state.fundSpent ?? {};
  const rows: { id: FundId; label: string; status: "oficial" | "estimado"; source: string }[] = [
    { id: "educacion", label: "SGP educación", status: "estimado", source: `Estimado: transferencias de capital OEC 2024 por la participación nacional de educación. ${SGP_2026.source}. No es la asignación municipal SICODIS.` },
    { id: "salud", label: "SGP salud", status: "estimado", source: `Estimado con la participación nacional de salud. ${SGP_2026.source}.` },
    { id: "agua", label: "SGP agua potable", status: "estimado", source: `Estimado con la participación nacional de agua potable. ${SGP_2026.source}.` },
    { id: "proposito", label: "SGP propósito general", status: "estimado", source: `Estimado con la participación nacional de propósito general. ${SGP_2026.source}.` },
    { id: "sgr", label: "Regalías SGR", status: t.facts.oec?.regalias != null ? "oficial" : "faltante" as "estimado", source: t.facts.oec?.source ?? "Sin dato OEC" },
    { id: "libre", label: "Inversión OEC", status: factNumber(t.facts.oec?.inversion) != null ? "oficial" : "estimado", source: t.facts.oec?.source ?? "Estimado de juego" },
  ];
  return rows.map((row) => {
    const amount = amounts[row.id];
    const used = spent[row.id] ?? 0;
    return { ...row, amount, spent: used, left: Math.max(0, amount - used), status: row.status === "oficial" ? "oficial" : "estimado" };
  });
}

export function chargeFund(state: GameState, t: Territory, kind: ProjectKind, cost: number): string | null {
  if (t.kind !== "municipio") return null;
  if ((state.carreraUnlocks ?? []).includes("regalias") && (t.facts.oec?.regalias ?? 0) > 0) {
    const sgr = fundSheet(state, t).find((item) => item.id === "sgr");
    if (sgr && sgr.left >= cost) {
      state.fundSpent = { ...(state.fundSpent ?? {}), sgr: (state.fundSpent?.sgr ?? 0) + cost };
      state.log.unshift(`Regalías desbloqueadas: la obra se carga al SGR de la ficha, ${t.facts.oec?.source ?? "OEC"}. Quedan ${(sgr.left - cost).toLocaleString("es-CO")} pesos en esa fuente.`);
      return null;
    }
  }
  const id = fundFor(kind);
  const line = fundSheet(state, t).find((item) => item.id === id);
  if (!line) return null;
  if (id === "libre" || id === "sgr" || line.amount <= 0) {
    state.fundSpent = { ...(state.fundSpent ?? {}), [id]: (state.fundSpent?.[id] ?? 0) + cost };
    return null;
  }
  if (line.status === "oficial" && line.left < cost) {
    return `${fundLabel(id)} tiene destinación específica. Quedan ${line.left.toLocaleString("es-CO")} pesos y la obra pide ${cost.toLocaleString("es-CO")}. No se puede pagar con otra fuente.`;
  }
  state.fundSpent = { ...(state.fundSpent ?? {}), [id]: (state.fundSpent?.[id] ?? 0) + cost };
  if (line.status === "estimado" && line.left < cost) {
    state.log.unshift(`${fundLabel(id)} es una cifra estimada. El compromiso supera ese saldo, y la obra se paga con esa destinación, no con otra fuente.`);
  }
  return null;
}

export function icldExplanation(t: Territory, icld: number, changed: boolean) {
  const certified = t.facts.ley617?.icld;
  const predial = t.facts.oec?.predial;
  const ica = t.facts.oec?.ica;
  const year = t.facts.ley617?.year;
  const parts = [
    certified
      ? `ICLD certificado ${year ?? ""}: ${certified.toLocaleString("es-CO")} pesos. Fuente: ${t.facts.ley617?.source}.`
      : `ICLD estimado: la certificación Ley 617 no trae la cifra de este municipio. Fuente: ${t.facts.ley617?.source ?? "sin certificación"}.`,
    predial != null && ica != null
      ? `Predial ${predial.toLocaleString("es-CO")} e ICA ${ica.toLocaleString("es-CO")} son recaudo OEC ${t.facts.oec?.year}. No se suman para obtener el ICLD: el ICLD descuenta destinaciones y puede ser de otro año.`
      : "Predial e ICA no están en la ficha OEC.",
  ];
  if (changed) parts.push(`El ICLD de juego quedó en ${icld.toLocaleString("es-CO")} pesos después de una decisión del mandato. Esa cifra es estimada, no una nueva certificación.`);
  return parts.join(" ");
}

function quarterPart(value: number | null | undefined) {
  return typeof value === "number" && Number.isFinite(value) ? Math.max(0, Math.round(value / 4)) : 0;
}

/** Margen de juego para decidir obras. El resto del ingreso queda en sostenimiento, para que la caja no se infle ni se agote sola. */
export function quarterlyMargin(state: GameState, incomeQ: number, operatingQ: number, debtQ: number) {
  const room = Math.max(0, incomeQ - operatingQ - debtQ);
  const typical = Math.round(state.annualIncome * 0.06);
  const margin = Math.min(room, Math.max(Math.round(typical * 0.55), Math.round(state.annualIncome * 0.012)));
  return { margin, continuity: Math.max(0, room - margin) };
}

function incomeLines(t: Territory, incomeQ: number) {
  const source = t.facts.oec?.source ?? t.facts.pgn?.source ?? "Presupuesto de referencia";
  if (t.kind === "nacion") {
    return [{ label: "Ingreso del PGN", amount: incomeQ, source }];
  }
  const taxes = quarterPart(t.facts.oec?.tributarios);
  const transfers = quarterPart((t.facts.oec?.transferenciasNacionCapital ?? 0) + (t.facts.oec?.transferenciasCorrientes ?? 0));
  const royalties = quarterPart(t.facts.oec?.regalias);
  const raw = [
    { label: "Impuestos", amount: taxes, source: t.facts.oec?.tributarios != null ? source : "Sin dato de impuestos en la ficha" },
    { label: "Transferencias de la Nación", amount: transfers, source },
    { label: "Regalías", amount: royalties, source: t.facts.oec?.regalias != null ? source : "Sin dato de regalías en la ficha" },
  ];
  const known = raw.reduce((sum, line) => sum + line.amount, 0);
  if (known > incomeQ && known > 0) {
    let used = 0;
    const scaled = raw.map((line, index) => {
      const amount = index === raw.length - 1 ? Math.max(0, incomeQ - used) : Math.round(line.amount * (incomeQ / known));
      used += amount;
      return { ...line, amount, source: `${line.source}. Desglose proporcional del ingreso trimestral.` };
    });
    return scaled;
  }
  const other = Math.max(0, incomeQ - known);
  return [...raw, { label: "Otros ingresos de la ficha", amount: other, source }];
}

export function buildCashClose(state: GameState, t: Territory, opening: number, incomeQ: number, operatingQ: number, debtQ: number, continuityQ: number): CashClose {
  const income = incomeLines(t, incomeQ);
  const works = Math.max(0, state.quarterWorks ?? 0);
  const logros = Math.max(0, state.quarterLogros ?? 0);
  const transfers = Math.round((t.facts.oec?.transferenciasNacionCapital ?? 0) / 4);
  const detail = t.kind === "municipio" ? sgpDetail(t, Math.min(incomeQ, Math.max(0, transfers))) : [];
  const known = operatingQ + debtQ + continuityQ + works;
  const residual = opening + incomeQ + logros - known - state.treasury;
  const expense = [
    { label: "Nómina y funcionamiento", amount: operatingQ, source: "Gasto de funcionamiento del mandato, un cuarto del año" },
    { label: "Servicio de deuda", amount: debtQ, source: t.facts.oec?.source ?? t.facts.pgn?.source ?? "Crédito de la ficha" },
    { label: "Mantenimiento y servicios en curso", amount: continuityQ, source: "Cifra de juego: deja margen para decidir obras. No es una partida oficial." },
    { label: "Obras del trimestre", amount: works, source: "Obras abiertas en este trimestre, con la fuente de cada una" },
    { label: "Crisis y otros movimientos", amount: Math.max(0, residual), source: "Crisis, pautas y otros movimientos de caja del trimestre, conciliados con el saldo" },
  ];
  if (logros > 0) income.push({ label: "Logros del mandato", amount: logros, source: "Premio de juego por una medalla. No es un giro oficial." });
  if (residual < 0) income.push({ label: "Otros ingresos del trimestre", amount: -residual, source: "Movimientos de caja del trimestre, conciliados con el saldo" });
  const incomeTotal = income.reduce((sum, line) => sum + line.amount, 0);
  const expenseTotal = expense.reduce((sum, line) => sum + line.amount, 0);
  const closing = opening + incomeTotal - expenseTotal;
  return {
    quarter: state.quarter,
    opening,
    income,
    detail,
    expense,
    closing,
    reconciled: closing === state.treasury,
  };
}

function sgpDetail(_t: Territory, transferQ: number) {
  if (transferQ <= 0) return [];
  const parts = [
    { label: "Giro estimado SGP educación", share: SGP_2026.educacion },
    { label: "Giro estimado SGP salud", share: SGP_2026.salud },
    { label: "Giro estimado SGP agua potable", share: SGP_2026.agua },
    { label: "Giro estimado SGP propósito general", share: SGP_2026.proposito },
  ];
  const lines = parts.map((part) => ({
    label: part.label,
    amount: Math.round(transferQ * (part.share / SGP_2026.total)),
    source: `Estimado: el giro trimestral de transferencias de capital se reparte con la participación nacional. ${SGP_2026.source}. No es el giro SICODIS de este municipio.`,
  }));
  const used = lines.reduce((sum, line) => sum + line.amount, 0);
  lines.push({
    label: "Otras transferencias de capital",
    amount: Math.max(0, transferQ - used),
    source: "Resto del giro trimestral de transferencias de capital OEC, después del desglose estimado del SGP.",
  });
  return lines;
}

export function makePlan(state: GameState, t: Territory) {
  const mdm = t.facts.mdm?.value ?? 55;
  return {
    status: "pendiente" as const,
    mdmBaseline: mdm,
    mdmSource: t.facts.mdm?.source ?? "MDM sin fuente",
    goals: [
      { id: "agua", label: "Subir agua potable", indicator: "agua", baseline: Math.round(state.indicators.agua), target: Math.min(100, Math.max(Math.round(state.indicators.agua), Math.round(state.indicators.agua) + 8)), work: "acueducto" },
      { id: "educacion", label: "Mejorar sedes educativas", indicator: "educacion", baseline: Math.round(state.indicators.educacion), target: Math.min(100, Math.max(Math.round(state.indicators.educacion), Math.round(state.indicators.educacion) + 8)), work: "colegio" },
      { id: "salud", label: "Acercar el puesto de salud", indicator: "salud", baseline: Math.round(state.indicators.salud), target: Math.min(100, Math.max(Math.round(state.indicators.salud), Math.round(state.indicators.salud) + 8)), work: "hospital" },
      { id: "vias", label: "Sacar la vía terciaria del barro", indicator: "vias", baseline: Math.round(state.indicators.vias), target: Math.min(100, Math.max(Math.round(state.indicators.vias), Math.round(state.indicators.vias) + 8)), work: "placa" },
    ],
  };
}
