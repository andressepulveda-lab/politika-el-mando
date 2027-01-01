import { clamp } from "../format";
import type { GameState, Territory } from "../types";

export interface PolicyCard {
  id: string;
  title: string;
  detail: string;
}

export const POLICY_CARDS: PolicyCard[] = [
  { id: "agua", title: "Agua primero", detail: "El acueducto y la PTAR de este trimestre cuestan 12% menos. El resto de obras no cambia." },
  { id: "pliego", title: "Pliego limpio", detail: "Si licitas, la obra avanza un trimestre más rápido. La contratación directa no recibe ese alivio." },
  { id: "caja", title: "Caja quieta", detail: "Al cierre, el funcionamiento baja 1,5%. Docentes y hogares cobran el recorte en confianza." },
  { id: "barrio", title: "Barrio completo", detail: "Si agua, salud y colegio ya están entregados, la sinergia de este trimestre se duplica." },
  { id: "alerta", title: "Consejo de riesgo", detail: "Atiendes la alerta climática sin gastar capital político. Sin alerta, solo suma un punto de gestión del riesgo." },
  { id: "empleo", title: "Plaza viva", detail: "La plaza de mercado rinde más caja al cosechar. No mueve la aprobación por sí sola." },
];

function draw(state: GameState) {
  let x = state.rng || 1;
  x ^= x << 13;
  x ^= x >>> 17;
  x ^= x << 5;
  state.rng = x >>> 0;
  return state.rng;
}

export function dealCards(state: GameState) {
  const pool = [...POLICY_CARDS];
  const picked: PolicyCard[] = [];
  while (picked.length < 3 && pool.length) {
    const index = draw(state) % pool.length;
    picked.push(pool.splice(index, 1)[0]);
  }
  state.cards = picked;
  state.cardPick = null;
}

export function chooseCard(state: GameState, id: string): GameState {
  const next = structuredClone(state);
  if (next.phase !== "briefing" || next.cardPick) return next;
  if (!next.cards?.some((card) => card.id === id)) return next;
  next.cardPick = id;
  if (id === "caja") {
    next.operatingSpend = Math.round(next.operatingSpend * 0.985);
    next.groups.docentes = clamp(next.groups.docentes - 2);
    next.indicators.confianza = clamp(next.indicators.confianza - 1);
  }
  if (id === "alerta") {
    next.indicators.clima = clamp(next.indicators.clima + (next.forecast && next.forecast !== "neutro" ? 3 : 1));
    next.forecastReady = true;
  }
  next.log.unshift(`Programa del trimestre: ${POLICY_CARDS.find((card) => card.id === id)?.title}.`);
  return next;
}

export function projectShare(state: GameState, kind: string, share: number) {
  if (state.cardPick === "agua" && (kind === "acueducto" || kind === "ptar")) return share * 0.88;
  return share;
}

export function projectSpeed(state: GameState, method: string, speed: number) {
  if (state.cardPick === "pliego" && method === "licitacion") return Math.max(2, speed - 1);
  return speed;
}

export function setForecast(state: GameState) {
  const roll = (draw(state) % 10000) / 10000;
  state.forecast = roll > 0.82 ? "nina" : roll < 0.16 ? "nino" : "neutro";
  if (state.forecast === "nina") state.forecastNote = "Próximo trimestre: IDEAM anticipa La Niña, con lluvias, crecientes y vías en riesgo.";
  else if (state.forecast === "nino") state.forecastNote = "Próximo trimestre: IDEAM anticipa El Niño, con sequía y presión sobre acueductos.";
  else if (state.utilities?.protest) state.forecastNote = "Próximo trimestre: hay voces de paro tarifario. Puede abrir con protesta si la tarifa sigue alta.";
  else state.forecastNote = null;
}

export function takeForecast(state: GameState): "neutro" | "nina" | "nino" | null {
  const forecast = state.forecast ?? null;
  state.forecast = null;
  return forecast;
}

export function offerRescue(state: GameState) {
  state.rescueOffer = null;
  const early = state.kind === "nacion" || state.mandateSpan === 4;
  if (state.rescueUsed || state.quarter < (early ? 2 : 5)) return;
  if (state.indicators.aprobacion < 44 || state.treasury < 0) {
    state.rescueOffer = state.treasury < 0 ? "findeter" : "cofinanciacion";
  }
}

export function acceptRescue(state: GameState, t: Territory): GameState {
  const next = structuredClone(state);
  if (!next.rescueOffer || next.rescueUsed) return next;
  next.rescueUsed = true;
  if (next.rescueOffer === "findeter") {
    const credit = Math.round(next.annualIncome * 0.045);
    next.treasury += credit;
    next.rescueDebt = Math.round(next.annualIncome * 0.006);
    next.indicators.confianza = clamp(next.indicators.confianza - 2);
    next.log.unshift(`Crédito Findeter por caja estrecha en ${t.name}. Entra caja ahora y se paga cada trimestre. No asegura el mandato.`);
  } else {
    next.treasury += Math.round(next.annualIncome * 0.02);
    next.indicators.confianza = clamp(next.indicators.confianza + 1);
    next.log.unshift(`Cofinanciación de rescate en ${t.name}. Alcanza para una obra chica, no para ganar sola.`);
  }
  next.rescueOffer = null;
  return next;
}

export function payRescueDebt(state: GameState) {
  if (!state.rescueDebt) return;
  state.treasury -= state.rescueDebt;
  state.log.unshift("Se pagó la cuota del crédito de rescate.");
}

export function applySynergy(state: GameState) {
  const done = new Set(state.projects.filter((project) => project.stage === "terminada").map((project) => project.kind));
  if (!(done.has("acueducto") && done.has("hospital") && done.has("colegio"))) return;
  const bonus = state.cardPick === "barrio" ? 2 : 1;
  if (state.synergyOn) {
    state.indicators.salud = clamp(state.indicators.salud + bonus);
    return;
  }
  state.synergyOn = true;
  state.indicators.salud = clamp(state.indicators.salud + 3 * bonus);
  state.indicators.equidad = clamp(state.indicators.equidad + 2 * bonus);
  state.indicators.educacion = clamp(state.indicators.educacion + bonus);
  state.log.unshift("Sinergia de barrio: acueducto, puesto de salud y colegio entregados se refuerzan entre sí.");
}

export function nearMissText(state: GameState) {
  const vote = state.vote;
  if (vote?.done && vote.passed === false) {
    const yes = vote.results.filter((item) => item === "si").length;
    const need = Math.floor(vote.seats / 2) + 1;
    const miss = need - yes;
    if (miss > 0 && miss <= 2) return `Te faltaron ${miss} voto${miss === 1 ? "" : "s"} para ${vote.title}.`;
  }
  return null;
}

export function rankGapText(score: number) {
  const gates = [
    { at: 500, name: "Gestor Sólido" },
    { at: 700, name: "Referente Territorial" },
    { at: 850, name: "Estadista Histórico" },
  ];
  const next = gates.find((gate) => score < gate.at);
  if (!next) return "Ya estás en el rango más alto del mandato.";
  const gap = next.at - score;
  if (gap <= 12) return `El puntaje quedó a ${gap} puntos de ${next.name}.`;
  return `Faltan ${gap} puntos para ${next.name}.`;
}
