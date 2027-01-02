import { clamp, cop } from "../format";
import type { GameState, Project, ProjectKind, Territory } from "../types";
import { fiscalOver } from "./fiscal";
import { mandateScore } from "./score";
import { LIVING_BUILDINGS } from "./living";
import { PROJECTS } from "./content";
import type { IndicatorId } from "../types";

export const ALBUM_TOTAL = 1104;
const VISTOS = "politika-vistos-v1";
const EDIFICIOS = "politika-edificios-v1";
const INTENTOS = "politika-intentos-v1";
const SEMANA = "politika-semana-v1";
const RIVAL = "politika-rival-v1";

export type PactId = "gobernacion" | "regalias" | "cooperacion" | "app";
export type NeedId = "agua" | "empleo" | "salud" | "seguridad";
export type WeekTheme = "lluvias" | "fiestas" | "atipicas" | "nino";

export interface BarrioNeeds {
  agua: number;
  empleo: number;
  salud: number;
  seguridad: number;
  protest: boolean;
  note: string | null;
}

export interface PactCard {
  id: PactId;
  title: string;
  detail: string;
}

export interface WeekEvent {
  week: string;
  theme: WeekTheme;
  title: string;
  detail: string;
  left: string;
  right: string;
  done: boolean;
  pick: "left" | "right" | null;
}

const NEED_LABEL: Record<NeedId, string> = {
  agua: "Agua",
  empleo: "Empleo",
  salud: "Salud",
  seguridad: "Seguridad",
};

function store(): Storage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = store()?.getItem(key);
    return raw ? JSON.parse(raw) as T : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown) {
  try {
    store()?.setItem(key, JSON.stringify(value));
  } catch {
    /* el progreso de enganche queda en este navegador */
  }
}

export function markSeen(territoryId: string) {
  const seen = readJson<Record<string, number>>(VISTOS, {});
  if (!seen[territoryId]) {
    seen[territoryId] = Date.now();
    writeJson(VISTOS, seen);
  }
}

export function readSeen(): Record<string, number> {
  return readJson<Record<string, number>>(VISTOS, {});
}

export function noteBuilding(id: string) {
  const owned = readJson<Record<string, number>>(EDIFICIOS, {});
  if (!owned[id]) {
    owned[id] = Date.now();
    writeJson(EDIFICIOS, owned);
  }
}

export function readBuildings(): Record<string, number> {
  return readJson<Record<string, number>>(EDIFICIOS, {});
}

export function buildingAlbum() {
  const owned = readBuildings();
  return LIVING_BUILDINGS.map((item) => ({
    id: item.id,
    name: item.names[0],
    owned: Boolean(owned[item.id]),
  }));
}

export function readAttempts(territoryId: string) {
  const all = readJson<Record<string, number>>(INTENTOS, {});
  return all[territoryId] ?? 0;
}

export function bumpAttempts(territoryId: string) {
  const all = readJson<Record<string, number>>(INTENTOS, {});
  all[territoryId] = (all[territoryId] ?? 0) + 1;
  writeJson(INTENTOS, all);
  return all[territoryId];
}

export function isoWeek(date = new Date()) {
  const utc = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const day = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  const week = Math.ceil((((utc.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
  return `${utc.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}

export function weekTheme(date = new Date()): WeekTheme {
  const month = date.getMonth() + 1;
  const week = Number(isoWeek(date).slice(-2));
  if (month === 3 || month === 4 || month === 5 || month === 10 || month === 11) return week % 2 === 0 ? "lluvias" : "nino";
  if (month === 12 || month === 1) return "fiestas";
  if (month === 6 || month === 7) return "nino";
  return week % 2 === 0 ? "atipicas" : "lluvias";
}

const WEEK_COPY: Record<WeekTheme, Omit<WeekEvent, "week" | "theme" | "done" | "pick">> = {
  lluvias: {
    title: "Temporada de lluvias",
    detail: "El reto de esta semana pide mirar drenajes y vías antes de la creciente. Es una situación de juego, no un parte del IDEAM para tu municipio.",
    left: "Revisar drenajes y puntos críticos",
    right: "Dejar el tema para después",
  },
  fiestas: {
    title: "Fiestas patronales",
    detail: "En muchos municipios las fiestas mueven la plaza. El reto pide orden, baños y seguridad. La fecha real de cada fiesta sale de la ficha del territorio, si existe.",
    left: "Armar un plan corto de plaza",
    right: "No preparar la plaza",
  },
  atipicas: {
    title: "Elecciones atípicas",
    detail: "Una elección atípica la organiza la Registraduría cuando queda una falta absoluta. La alcaldía informa y garantiza logística, no nombra al reemplazo.",
    left: "Informar el calendario y los puestos",
    right: "No explicar quién organiza la elección",
  },
  nino: {
    title: "Fenómeno de El Niño",
    detail: "Si hay El Niño, baja la lluvia y sube la presión sobre el acueducto. El reto es de juego: no afirma que el fenómeno esté activo hoy en tu municipio.",
    left: "Cuidar el acueducto y avisar el ahorro",
    right: "Esperar a que baje el caudal",
  },
};

export function readWeek(date = new Date()): WeekEvent {
  const week = isoWeek(date);
  const theme = weekTheme(date);
  const saved = readJson<WeekEvent | null>(SEMANA, null);
  if (saved?.week === week && saved.theme === theme) return saved;
  return { week, theme, ...WEEK_COPY[theme], done: false, pick: null };
}

export function resolveWeek(pick: "left" | "right", date = new Date()): WeekEvent {
  const current = readWeek(date);
  if (current.done) return current;
  const next = { ...current, done: true, pick };
  writeJson(SEMANA, next);
  return next;
}

export function applyWeekChoice(state: GameState, pick: "left" | "right"): GameState {
  const next = structuredClone(state);
  const event = resolveWeek(pick);
  if (pick === "right") {
    next.indicators.confianza = clamp(next.indicators.confianza - 1);
    next.log.unshift(`Evento de la semana, ${event.title}: se dejó pasar. La confianza bajó un punto. Es un efecto de juego.`);
    return next;
  }
  if (event.theme === "lluvias") next.indicators.clima = clamp(next.indicators.clima + 2);
  if (event.theme === "fiestas") next.indicators.seguridad = clamp(next.indicators.seguridad + 1);
  if (event.theme === "atipicas") next.indicators.transparencia = clamp(next.indicators.transparencia + 2);
  if (event.theme === "nino") next.indicators.agua = clamp(next.indicators.agua + 1);
  next.log.unshift(`Evento de la semana, ${event.title}: la decisión quedó tomada. El efecto es pequeño y de juego.`);
  return next;
}

export function pactMilestone(state: GameState) {
  if (state.mode === "explorador" || state.kind !== "municipio") return false;
  if (state.mandateSpan === 4) return state.quarter === 3;
  return state.quarter === 5 || state.quarter === 9 || state.quarter === 13;
}

export function pactPending(state: GameState) {
  return Boolean(state.pactOffer?.length && !state.pactPick);
}

export function offerPacts(state: GameState, t: Territory) {
  if (!pactMilestone(state) || state.pactPick || state.pactOffer?.length) return;
  const regalias = t.facts.oec?.regalias ?? 0;
  const third: PactId = state.quarter === 9 ? "app" : regalias > 0 ? "regalias" : "app";
  const pool: PactId[] = state.quarter === 13
    ? ["app", regalias > 0 ? "regalias" : "gobernacion", "cooperacion"]
    : ["gobernacion", "cooperacion", third];
  state.pactOffer = [...new Set(pool)].slice(0, 3);
  if (state.pactOffer.length < 3) {
    for (const id of ["gobernacion", "cooperacion", "app", "regalias"] as PactId[]) {
      if (state.pactOffer.length >= 3) break;
      if (id === "regalias" && !(regalias > 0)) continue;
      if (!state.pactOffer.includes(id)) state.pactOffer.push(id);
    }
  }
}

export function pactCards(state: GameState, t: Territory): PactCard[] {
  const regalias = t.facts.oec?.regalias ?? 0;
  const cofin = t.facts.oec?.cofinanciacion ?? 0;
  const cards: Record<PactId, PactCard> = {
    gobernacion: {
      id: "gobernacion",
      title: "Alianza con la gobernación",
      detail: cofin > 0
        ? `La ficha registra cofinanciación. El juego suma una ayuda chica de caja y baja 2 puntos la relación con el concejo, porque la agenda se comparte.`
        : "La ficha no trae cofinanciación. La alianza suma confianza y baja 2 puntos la relación con el concejo. No se inventó un giro.",
    },
    regalias: {
      id: "regalias",
      title: "Regalías de la ficha",
      detail: regalias > 0
        ? `Regalías registradas: ${cop(regalias)}. El juego habilita una porción chica para obra, marcada como estimación. Si no se abre obra este año, el alivio se pierde.`
        : "La ficha no registra regalías. Esta mejora no se ofrece.",
    },
    cooperacion: {
      id: "cooperacion",
      title: "Cooperación internacional",
      detail: "Suma transparencia por el reporte que pide el cooperante y gasta 1 de Capital Político en esa gestión. No trae una cifra oficial de convenio.",
    },
    app: {
      id: "app",
      title: "Asociación público-privada",
      detail: "La Ley 1508 permite una APP. En el juego, la siguiente obra grande avanza un trimestre antes y la caja paga una cuota chica cada trimestre. No es un contrato real.",
    },
  };
  return (state.pactOffer ?? []).map((id) => cards[id]);
}

export function choosePact(state: GameState, t: Territory, id: PactId): GameState {
  const next = structuredClone(state);
  if (!next.pactOffer?.includes(id) || next.pactPick) return next;
  next.pactPick = id;
  if (id === "gobernacion") {
    const cofin = t.facts.oec?.cofinanciacion ?? 0;
    if (cofin > 0) {
      const help = Math.min(Math.round(cofin * 0.02), Math.round(next.annualIncome * 0.01));
      next.treasury += help;
      next.quarterLogros = (next.quarterLogros ?? 0) + help;
      next.log.unshift(`Alianza con la gobernación en ${t.name}. Entró una ayuda de juego de ${cop(help)}, calculada como porción de la cofinanciación de la ficha. El concejo queda 2 puntos más lejos.`);
    } else {
      next.indicators.confianza = clamp(next.indicators.confianza + 2);
      next.log.unshift(`Alianza con la gobernación en ${t.name}. La ficha no trae cofinanciación, así que no entró plata. Sube la confianza. El concejo queda 2 puntos más lejos.`);
    }
    next.relations.concejo = clamp((next.relations.concejo ?? 50) - 2);
  }
  if (id === "regalias") {
    const regalias = t.facts.oec?.regalias ?? 0;
    if (regalias > 0) {
      const help = Math.min(Math.round(regalias * 0.05), Math.round(next.annualIncome * 0.015));
      next.treasury += help;
      next.quarterLogros = (next.quarterLogros ?? 0) + help;
      next.pactRegalias = true;
      next.log.unshift(`Regalías de la ficha en ${t.name}: ${cop(regalias)}. El juego habilita ${cop(help)} como estimación para obra. No es un giro nuevo del SGR.`);
    }
  }
  if (id === "cooperacion") {
    next.indicators.transparencia = clamp(next.indicators.transparencia + 2);
    next.politicalCapital = Math.max(0, (next.politicalCapital ?? 0) - 1);
    next.log.unshift(`Cooperación internacional en ${t.name}. Sube la transparencia por el reporte y se gasta 1 de Capital Político. No se inventó el valor del convenio.`);
  }
  if (id === "app") {
    next.pactApp = true;
    next.log.unshift(`APP en ${t.name}, al modo de la Ley 1508. La siguiente obra grande puede avanzar antes y la caja paga una cuota de juego cada trimestre.`);
  }
  const titles: Record<PactId, string> = {
    gobernacion: "alianza con la gobernación",
    regalias: "regalías de la ficha",
    cooperacion: "cooperación internacional",
    app: "asociación público-privada",
  };
  const lost = (next.pactOffer ?? []).filter((item) => item !== id).map((item) => titles[item]);
  next.log.unshift(`Elegiste una mejora. Quedaron fuera: ${lost.join(", ")}.`);
  return next;
}

export function payPactApp(state: GameState) {
  if (!state.pactApp) return;
  const fee = Math.round(state.annualIncome * 0.002);
  state.treasury -= fee;
  state.log.unshift(`Cuota de juego de la APP: ${cop(fee)}. No es un pago contractual real.`);
}

export function applyAppSpeed(state: GameState, kind: ProjectKind, speed: number) {
  if (!state.pactApp) return speed;
  const heavy = kind === "hospital" || kind === "ptar" || kind === "acueducto";
  if (!heavy) return speed;
  state.pactApp = false;
  return Math.max(2, speed - 1);
}

const COMBOS: { id: string; title: string; ready: (state: GameState) => boolean; apply: (state: GameState) => void }[] = [
  {
    id: "agua-saneamiento",
    title: "Acueducto y alcantarillado",
    ready: (state) => done(state, "acueducto") && done(state, "ptar"),
    apply: (state) => {
      state.indicators.agua = clamp(state.indicators.agua + 4);
      state.indicators.salud = clamp(state.indicators.salud + 2);
    },
  },
  {
    id: "colegio-transporte",
    title: "Colegio y transporte escolar",
    ready: (state) => done(state, "colegio") && Boolean(state.social?.transporte),
    apply: (state) => {
      state.indicators.educacion = clamp(state.indicators.educacion + 3);
      state.indicators.equidad = clamp(state.indicators.equidad + 3);
    },
  },
  {
    id: "via-acopio",
    title: "Vía terciaria y centro de acopio",
    ready: (state) => done(state, "placa") && done(state, "mercado"),
    apply: (state) => {
      state.indicators.vias = clamp(state.indicators.vias + 3);
      state.indicators.empleo = clamp(state.indicators.empleo + 3);
    },
  },
];

function done(state: GameState, kind: ProjectKind) {
  return state.projects.some((project) => project.kind === kind && project.stage === "terminada");
}

export function applyCombos(state: GameState) {
  state.combos ??= [];
  for (const combo of COMBOS) {
    if (state.combos.includes(combo.id) || !combo.ready(state)) continue;
    combo.apply(state);
    state.combos.push(combo.id);
    state.comboFlash = combo.title;
    state.log.unshift(`Combo de política pública: ${combo.title}. El agua tratada, la ruta escolar o la vía al acopio rinden más juntos que por separado. El efecto es de juego.`);
  }
}

export function seedBarrioNeeds(state: GameState): BarrioNeeds {
  return {
    agua: clamp(state.indicators.agua),
    empleo: clamp(state.indicators.empleo),
    salud: clamp(state.indicators.salud),
    seguridad: clamp(state.indicators.seguridad),
    protest: false,
    note: null,
  };
}

export function lowestNeed(needs: BarrioNeeds): NeedId {
  const ids: NeedId[] = ["agua", "empleo", "salud", "seguridad"];
  return ids.slice().sort((a, b) => needs[a] - needs[b])[0];
}

export function tickBarrioNeeds(state: GameState) {
  if (state.kind !== "municipio") return;
  const needs = state.barrioNeeds ?? seedBarrioNeeds(state);
  for (const id of ["agua", "empleo", "salud", "seguridad"] as NeedId[]) {
    needs[id] = Math.max(18, needs[id] - 2);
  }
  const low = lowestNeed(needs);
  needs.protest = needs[low] <= 28;
  needs.note = needs.protest
    ? `${NEED_LABEL[low]} está en rojo. El barrio protesta y pide atención. No desaparece.`
    : `${NEED_LABEL[low]} pide atención este trimestre.`;
  if (needs.protest && state.mood === "calma") state.mood = "tension";
  state.barrioNeeds = needs;
}

export function attendBarrioNeed(state: GameState, t: Territory, id: NeedId): GameState {
  const next = structuredClone(state);
  if (next.kind !== "municipio") return next;
  const needs = next.barrioNeeds ?? seedBarrioNeeds(next);
  const cost = Math.round(next.annualIncome * 0.002);
  if (next.treasury < cost) {
    next.log.unshift(`No hay caja para atender ${NEED_LABEL[id].toLowerCase()} en el barrio. El costo de juego es ${cop(cost)}.`);
    return next;
  }
  next.treasury -= cost;
  needs[id] = clamp(needs[id] + 10);
  const low = lowestNeed(needs);
  needs.protest = needs[low] <= 28;
  needs.note = `${NEED_LABEL[id]} del barrio subió. Costo de juego ${cop(cost)}. El dato de partida sale de los indicadores del municipio, no de un censo del barrio.`;
  next.barrioNeeds = needs;
  next.indicators[id] = clamp(next.indicators[id] + 1);
  next.log.unshift(`${t.name}: ${needs.note}`);
  return next;
}

export function needLabel(id: NeedId) {
  return NEED_LABEL[id];
}

const BIG: ProjectKind[] = ["hospital", "ptar", "acueducto", "colegio", "placa"];

export function canWaitReal(kind: ProjectKind) {
  return BIG.includes(kind);
}

export function armRealWait(state: GameState, projectId: string, minutes: 2 | 20): GameState {
  const next = structuredClone(state);
  const project = next.projects.find((item) => item.id === projectId);
  if (!project || !canWaitReal(project.kind) || project.stage === "terminada" || project.stage === "elefante") return next;
  project.waitMin = minutes;
  project.readyAt = Date.now() + minutes * 60_000;
  next.log.unshift(`${project.name} tiene entrega opcional en ${minutes} minutos reales. Puedes seguir gobernando. El plazo en trimestres sigue igual si no esperas.`);
  return next;
}

export function deliverReadyWorks(state: GameState, now = Date.now()): GameState {
  const due = state.projects.filter((project) => project.readyAt && project.readyAt <= now && project.stage !== "terminada" && project.stage !== "elefante" && !project.realDelivered);
  if (!due.length) return state;
  const next = structuredClone(state);
  for (const project of next.projects) {
    if (!project.readyAt || project.readyAt > now || project.stage === "terminada" || project.stage === "elefante" || project.realDelivered) continue;
    finishEarly(next, project);
  }
  applyCombos(next);
  return next;
}

function finishEarly(state: GameState, project: Project) {
  project.stage = "terminada";
  project.progress = 100;
  project.quartersLeft = 0;
  project.realDelivered = true;
  const spec = PROJECTS.find((item) => item.kind === project.kind);
  if (spec) {
    for (const [key, delta] of Object.entries(spec.effect)) {
      const id = key as IndicatorId;
      if (id in state.indicators) state.indicators[id] = clamp(state.indicators[id] + (delta ?? 0));
    }
  }
  state.inauguration = project.name;
  state.log.unshift(`${project.name} se entregó al cumplirse el tiempo real opcional. El mandato siguió abierto mientras tanto.`);
}

export function pendingRealWorks(state: GameState, now = Date.now()) {
  return state.projects.filter((project) => project.readyAt && project.readyAt > now && project.stage !== "terminada" && project.stage !== "elefante");
}

export function closeShortfalls(game: GameState) {
  const score = mandateScore(game).total;
  const approval = Math.round(game.indicators.aprobacion);
  const lines: string[] = [];
  const gates = [
    { at: 350, name: "salir de En apuros" },
    { at: 500, name: "Gestor Sólido y la lámina del álbum" },
    { at: 700, name: "Referente Territorial" },
    { at: 850, name: "Estadista Histórico" },
  ];
  const next = gates.find((gate) => score < gate.at);
  if (next) {
    const miss = next.at - score;
    lines.push(miss === 1 ? `Te faltó 1 punto para ${next.name}.` : `Te faltaron ${miss} puntos para ${next.name}.`);
  }
  if (approval < 75) {
    const miss = 75 - approval;
    lines.push(miss === 1 ? "Te faltó 1 punto de aprobación para la medalla Cuatrienio Histórico." : `Te faltaron ${miss} puntos de aprobación para la medalla Cuatrienio Histórico.`);
  }
  if (game.treasury < 0) lines.push("La caja cerró bajo cero, y eso también deja la lámina sin ganar.");
  if (fiscalOver(game)) lines.push(game.kind === "nacion" ? "La regla fiscal quedó por fuera." : "La Ley 617 quedó por fuera, y eso también deja la lámina sin ganar.");
  lines.push("En Colombia no hay reelección inmediata de alcaldes y gobernadores. El cierre es rendición de cuentas.");
  return lines;
}

export function readRival(territoryId: string) {
  const all = readJson<Record<string, number>>(RIVAL, {});
  return all[territoryId] ?? null;
}

export function rememberRival(territoryId: string, place: number) {
  const all = readJson<Record<string, number>>(RIVAL, {});
  const previous = all[territoryId] ?? null;
  all[territoryId] = place;
  writeJson(RIVAL, all);
  return previous;
}

export function streakLine(state: GameState) {
  const streak = state.streak ?? 0;
  if (streak <= 0) return "Racha de trimestres: 0. Un cierre flojo la reinicia.";
  if (streak === 1) return "Racha de trimestres: 1. El siguiente cierre bueno ya suma un bono chico.";
  const bonus = Math.min(3, 1 + Math.floor((streak - 2) / 2));
  return `Racha de trimestres: ${streak}. Bono visible: +${bonus} de aprobación. Es chico y no decide el mandato.`;
}

export function streakApprovalBonus(state: GameState) {
  const streak = state.streak ?? 0;
  if (streak < 2) return 0;
  return Math.min(3, 1 + Math.floor((streak - 2) / 2));
}
