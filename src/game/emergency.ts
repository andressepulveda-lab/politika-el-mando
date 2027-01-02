import type {
  AttemptSnapshot,
  CrisisKind,
  DivertSide,
  EmergencyPlan,
  EmergencyState,
  GameState,
  Territory,
} from "../types";
import { noteQuarterWork } from "./quarter";
import { fitShelter, type UrbanMap, type UrbanPoi } from "./osmUrban";
import { buildSituation, eligibleSituations, orderSynonyms, pickSituation } from "./situations";
import { evidenceFor, factsOnlyProfile, type RiskProfile } from "./riesgosReales";
import { buildOptions, legalFinding, routeFor } from "./ruta";
import {
  astar,
  buildGraph,
  minutesFor,
  pathMeters,
  routeVia,
  sidePoint,
  snapRoute,
} from "./urbanGraph";

export const RULES_VERSION = "emergencia-r11-4";

const CAT_MUL: Record<string, number> = {
  Especial: 1.35,
  "1 Especial": 1.35,
  Primera: 1.22,
  "1": 1.22,
  Segunda: 1.12,
  "2": 1.12,
  Tercera: 1.05,
  "3": 1.05,
  Cuarta: 1,
  "4": 1,
  Quinta: 0.82,
  "5": 0.82,
  Sexta: 0.68,
  "6": 0.68,
};

export function hashSeed(text: string) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function emergencySeed(code: string, divipola: string) {
  return hashSeed(`${code}|${divipola}|${RULES_VERSION}`);
}

function nextRng(state: EmergencyState) {
  let x = state.rng || 1;
  x ^= x << 13;
  x ^= x >>> 17;
  x ^= x << 5;
  state.rng = x >>> 0;
  return (state.rng % 10000) / 10000;
}

export function emergencyBudget(t: Territory) {
  const pop = t.facts.population.value ?? 20_000;
  const cat = String(t.facts.ley617?.categoria ?? "Cuarta");
  const mul = CAT_MUL[cat] ?? 1;
  const raw = (220_000_000 + pop * 4370) * mul;
  return Math.max(180_000_000, Math.round(raw / 1_000_000) * 1_000_000);
}

function emptyPlan(): EmergencyPlan {
  return {
    closeRisk: false,
    shelterId: null,
    shelterName: null,
    route: [],
    divert: null,
    vehiclesNegotiated: false,
    source: "mapa",
    actions: [],
    marks: [],
  };
}

export function createEmergency(game: GameState, t: Territory): EmergencyState {
  const code = game.challengeCode || `RET-${t.id}-2026`;
  const seed = emergencySeed(code, t.id);
  const budget = emergencyBudget(t);
  return {
    rulesVersion: RULES_VERSION,
    challengeCode: code,
    territoryId: t.id,
    quarter: game.quarter,
    seed,
    rng: seed || 1,
    budgetStart: budget,
    budget,
    population: t.facts.population.value ?? 8000,
    approval: 62,
    day: 42,
    minute: 17 * 60 + 30,
    paused: false,
    speed: 1,
    step: "detectar",
    mapSource: "cargando",
    mapNote: "Cargando cabecera…",
    fetchedAt: null,
    crisis: null,
    pendingKind: null,
    situationChoice: "semilla",
    eligible: [],
    riskProfile: null,
    plan: emptyPlan(),
    estimate: null,
    routeDone: [],
    options: [],
    chosenOption: null,
    legalFinding: null,
    attempts: [],
    decisionLog: [],
    charged: false,
    delayed: false,
    routeCut: false,
    familiesArrived: 0,
    promise: null,
    pressAsked: false,
    pressAnswer: null,
    rectorAsked: false,
    report: null,
    orders: [],
    log: [`Piloto de emergencia en ${t.name}. Cifras del escenario: ficticias.`],
    eventSeq: ["crecida-o-cierre", "corte-si-aplaza", "prensa-clases", "promesa-rectora", "informe"],
    fired: [],
    open: true,
    completed: false,
    lastOrderHint: null,
    mapBefore: null,
    mapAfter: null,
  };
}

function cloneEmergency(game: GameState): { next: GameState; em: EmergencyState } {
  const next = structuredClone(game);
  if (!next.emergency) throw new Error("Sin piloto de emergencia");
  const em = next.emergency;
  em.routeDone = em.routeDone ?? [];
  em.options = em.options ?? [];
  em.chosenOption = em.chosenOption ?? null;
  em.legalFinding = em.legalFinding ?? null;
  em.attempts = em.attempts ?? [];
  em.decisionLog = em.decisionLog ?? [];
  em.population = em.population || 8000;
  return { next, em };
}

function note(em: EmergencyState, text: string) {
  em.decisionLog.push({ day: em.day, minute: em.minute, text });
  em.log.unshift(text);
}

function fold(text: string) {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

function schoolOf(map: UrbanMap) {
  const fit = map.pois.filter((poi) => fitShelter(poi));
  return fit.find((poi) => poi.kind === "school" && !poi.name.includes("sin nombre"))
    ?? fit.find((poi) => poi.kind === "school")
    ?? fit[0]
    ?? null;
}

function namedShelter(map: UrbanMap, text: string) {
  const flat = text.replace(/\s+/g, " ");
  return map.pois
    .filter((poi) => fitShelter(poi) && poi.name.trim().length > 4 && flat.includes(fold(poi.name).replace(/\s+/g, " ")))
    .sort((a, b) => b.name.length - a.name.length)[0] ?? null;
}

function hospitalOf(map: UrbanMap) {
  return map.pois.find((poi) => poi.kind === "hospital")
    ?? map.pois.find((poi) => poi.kind === "clinic")
    ?? null;
}

export function attachMap(game: GameState, t: Territory, map: UrbanMap, profile?: RiskProfile | null): GameState {
  const { next, em } = cloneEmergency(game);
  em.mapSource = map.source;
  em.fetchedAt = map.fetchedAt;
  em.mapNote = map.source === "osm"
    ? `${map.attribution}${map.osmTimestamp ? ` · OSM ${map.osmTimestamp.slice(0, 10)}` : ""}`
    : "Mapa aproximado";
  const risk = profile ?? em.riskProfile ?? factsOnlyProfile(t);
  em.riskProfile = risk;
  em.eligible = eligibleSituations(t, map, risk);
  const requested = em.pendingKind ?? em.crisis?.kind ?? null;
  const kind = requested && em.eligible.includes(requested) ? requested : pickSituation(em.seed, t, map, risk);
  em.situationChoice = em.pendingKind && em.eligible.includes(em.pendingKind) ? "jugador" : em.situationChoice;
  em.pendingKind = null;
  em.crisis = buildSituation(kind, t, map, em.seed, evidenceFor(risk, kind));
  em.plan = emptyPlan();
  em.routeDone = [];
  em.options = [];
  em.chosenOption = null;
  em.legalFinding = null;
  note(em, em.crisis.title);
  return next;
}

export function chooseSituation(game: GameState, t: Territory, map: UrbanMap | null, kind: CrisisKind) {
  const { next, em } = cloneEmergency(game);
  if (em.charged || em.completed) return next;
  if (!map) {
    em.pendingKind = kind;
    em.situationChoice = "jugador";
    return next;
  }
  const risk = em.riskProfile ?? factsOnlyProfile(t);
  em.eligible = eligibleSituations(t, map, risk);
  if (!em.eligible.includes(kind)) {
    em.pendingKind = null;
    return next;
  }
  em.pendingKind = null;
  em.situationChoice = "jugador";
  em.crisis = buildSituation(kind, t, map, em.seed, evidenceFor(risk, kind));
  em.plan = emptyPlan();
  em.estimate = null;
  em.routeDone = [];
  em.options = [];
  em.chosenOption = null;
  em.legalFinding = null;
  em.step = "detectar";
  em.pendingKind = null;
  note(em, `Situación elegida: ${em.crisis.title}`);
  return next;
}

export function markRouteStep(game: GameState, stepId: string) {
  const { next, em } = cloneEmergency(game);
  if (em.charged || em.completed) return next;
  const step = routeFor(em.crisis?.kind ?? "inundacion").find((item) => item.id === stepId);
  if (!step) return next;
  if (!em.routeDone.includes(stepId)) {
    em.routeDone.push(stepId);
    note(em, `Ruta: ${step.label}. ${step.norm}.`);
  }
  em.options = [];
  em.chosenOption = null;
  return next;
}

export function completeRoute(game: GameState) {
  const { next, em } = cloneEmergency(game);
  if (em.charged || em.completed || !em.crisis) return next;
  for (const step of routeFor(em.crisis.kind)) {
    if (!em.routeDone.includes(step.id)) em.routeDone.push(step.id);
  }
  note(em, "Se completó la ruta institucional del ensayo antes de firmar.");
  em.options = [];
  em.chosenOption = null;
  return next;
}

function mark(em: EmergencyState, poi: UrbanPoi | null, role: string) {
  if (!poi) return;
  em.plan.marks = em.plan.marks.filter((item) => item.role !== role);
  em.plan.marks.push({ id: poi.id, name: poi.name, lat: poi.lat, lng: poi.lng, role });
}

export function takeAction(game: GameState, map: UrbanMap, actionId: string) {
  const { next, em } = cloneEmergency(game);
  if (!em.plan.actions.includes(actionId)) em.plan.actions.push(actionId);
  if (["cerrar", "bloquear", "marcar-via", "fuente", "plaza", "patrulla"].includes(actionId)) em.plan.closeRisk = true;
  if (["albergue", "colegio", "campana", "cupos", "planta"].includes(actionId)) {
    const chosen = map.pois.find((poi) => poi.id === em.plan.shelterId && fitShelter(poi));
    const school = chosen ?? schoolOf(map);
    if (school) {
      em.plan.shelterId = school.id;
      em.plan.shelterName = school.name;
      mark(em, school, actionId);
    }
  }
  if (actionId === "hospital") mark(em, hospitalOf(map), "hospital");
  if (actionId === "desviar" || actionId === "carrotanque" || actionId === "abastecer") {
    const suggested = suggestPlan(map, { ...em, plan: em.plan }, em.plan.divert ?? "norte");
    em.plan.route = suggested.route;
    em.plan.divert = em.plan.divert ?? "norte";
    em.plan.closeRisk = true;
  }
  em.plan.source = em.plan.source === "orden" ? "mixto" : em.plan.source === "mapa" ? "mapa" : "mapa";
  em.estimate = estimatePlan(map, em);
  if (em.step === "detectar") em.step = "disenar";
  em.lastOrderHint = null;
  return next;
}

export function markPoi(game: GameState, map: UrbanMap, poi: UrbanPoi) {
  const kind = game.emergency?.crisis?.kind;
  if (fitShelter(poi)) return markShelter(game, map, poi);
  if (poi.kind === "hospital" || poi.kind === "clinic") return takeAction(game, map, "hospital");
  if (poi.kind === "police") return takeAction(game, map, kind === "inseguridad" ? "camara" : "consejo");
  if (poi.kind === "square") return takeAction(game, map, kind === "fiscal" ? "plaza" : "bloquear");
  return takeAction(game, map, game.emergency?.crisis?.required[0] ?? "cerrar");
}

function hospitalPoint(map: UrbanMap) {
  const hospital = hospitalOf(map);
  return hospital ? { lat: hospital.lat, lng: hospital.lng } : map.center;
}

function shelterPoint(map: UrbanMap, plan: EmergencyPlan) {
  const school = map.pois.find((poi) => poi.id === plan.shelterId) ?? schoolOf(map);
  return school ? { lat: school.lat, lng: school.lng } : map.center;
}

export function estimatePlan(map: UrbanMap, em: EmergencyState) {
  const graph = buildGraph(map);
  const crisis = em.crisis;
  if (!crisis) return { cost: 0, extraMin: 0, travelMin: 0, baseMin: 0 };
  const from = hospitalPoint(map);
  const to = shelterPoint(map, em.plan);
  const risk = { lat: crisis.riskLat, lng: crisis.riskLng };
  const base = astar(graph, from, risk);
  const via = em.plan.route.length ? em.plan.route[Math.floor(em.plan.route.length / 2)] : (em.plan.divert ? sidePoint(map.center, em.plan.divert, map.radiusM) : null);
  const alt = em.plan.route.length >= 2 ? em.plan.route : routeVia(graph, from, to, via, risk, em.plan.closeRisk);
  const baseMin = minutesFor(pathMeters(base.length ? base : [from, risk]));
  const travelMin = minutesFor(pathMeters(alt.length ? alt : [from, to]));
  const extraMin = Math.max(0, travelMin - baseMin);
  let cost = Math.round((em.budgetStart * 120) / 850 / 1_000_000) * 1_000_000;
  if (em.plan.vehiclesNegotiated) cost = Math.max(40_000_000, cost - Math.round(em.budgetStart * 0.024));
  if (!em.plan.closeRisk) cost = Math.round(cost * 0.45);
  return { cost, extraMin: extraMin || (em.plan.closeRisk ? 8 : 3), travelMin: travelMin || baseMin + 8, baseMin };
}

export function suggestPlan(map: UrbanMap, em: EmergencyState, divert: DivertSide = "norte"): EmergencyPlan {
  const graph = buildGraph(map);
  const school = schoolOf(map);
  const crisis = em.crisis;
  const from = hospitalPoint(map);
  const to = school ? { lat: school.lat, lng: school.lng } : map.center;
  const risk = crisis ? { lat: crisis.riskLat, lng: crisis.riskLng } : map.center;
  const via = sidePoint(map.center, divert, map.radiusM);
  const route = routeVia(graph, from, to, via, risk, true);
  return {
    closeRisk: true,
    shelterId: school?.id ?? null,
    shelterName: school?.name ?? em.crisis?.schoolName ?? null,
    route,
    divert,
    vehiclesNegotiated: em.plan.vehiclesNegotiated,
    source: em.plan.source,
    actions: em.plan.actions,
    marks: em.plan.marks,
  };
}

export function setPaused(game: GameState, paused: boolean) {
  const { next, em } = cloneEmergency(game);
  em.paused = paused;
  return next;
}

export function setSpeed(game: GameState, speed: 1 | 2 | 4) {
  const { next, em } = cloneEmergency(game);
  em.speed = speed;
  return next;
}

export function setStep(game: GameState, step: EmergencyState["step"]) {
  const { next, em } = cloneEmergency(game);
  em.step = step;
  em.lastOrderHint = null;
  if (step === "disenar") em.paused = true;
  return next;
}

export function updatePlan(game: GameState, map: UrbanMap, patch: Partial<EmergencyPlan>) {
  const { next, em } = cloneEmergency(game);
  em.plan = { ...em.plan, ...patch, source: patch.source ?? (em.plan.source === "orden" ? "mixto" : em.plan.source) };
  em.estimate = estimatePlan(map, em);
  return next;
}

export function traceClick(game: GameState, map: UrbanMap, point: { lat: number; lng: number }) {
  const { next, em } = cloneEmergency(game);
  const graph = buildGraph(map);
  const clicks = [...em.plan.route.filter((_, i, arr) => i === 0 || i === arr.length - 1), point];
  const route = snapRoute(graph, clicks.length >= 2 ? [hospitalPoint(map), ...clicks, shelterPoint(map, em.plan)] : [hospitalPoint(map), point]);
  em.plan = { ...em.plan, route, source: em.plan.source === "orden" ? "mixto" : "mapa" };
  if (!em.plan.actions.includes("desviar")) em.plan.actions.push("desviar");
  em.estimate = estimatePlan(map, em);
  em.step = em.step === "detectar" ? "disenar" : em.step;
  return next;
}

export function markShelter(game: GameState, map: UrbanMap, school: UrbanPoi) {
  const { next, em } = cloneEmergency(game);
  em.plan = {
    ...em.plan,
    shelterId: school.id,
    shelterName: school.name,
    source: em.plan.source === "orden" ? "mixto" : "mapa",
  };
  if (!em.plan.actions.includes("albergue")) em.plan.actions.push("albergue");
  mark(em, school, "albergue");
  if (em.plan.closeRisk && em.plan.route.length < 2) {
    em.plan = { ...suggestPlan(map, em, em.plan.divert ?? "norte"), shelterId: school.id, shelterName: school.name, source: em.plan.source, actions: em.plan.actions, marks: em.plan.marks };
  }
  em.estimate = estimatePlan(map, em);
  em.step = em.step === "detectar" ? "disenar" : em.step;
  return next;
}

export function reviewPlan(game: GameState, map: UrbanMap, t?: Territory) {
  const { next, em } = cloneEmergency(game);
  const required = em.crisis?.required ?? ["cerrar", "albergue", "desviar"];
  const missing = required.filter((id) => !em.plan.actions.includes(id));
  if (missing.length) {
    em.lastOrderHint = `Faltan acciones del plan: ${missing.join(", ")}. Márcalas en el mapa o escribe la orden.`;
    return next;
  }
  if (em.plan.route.length < 2 && (required.includes("desviar") || required.includes("carrotanque"))) {
    em.plan = { ...suggestPlan(map, em, em.plan.divert ?? "alterna"), ...em.plan, route: suggestPlan(map, em, em.plan.divert ?? "alterna").route };
  }
  em.estimate = estimatePlan(map, em);
  em.options = buildOptions(em, t);
  em.step = "revisar";
  em.paused = true;
  em.lastOrderHint = null;
  if (em.decisionLog.at(-1)?.text !== "Pasó a revisar alternativas con rangos de costo, tiempo, personas, riesgo legal y confianza.") {
    note(em, "Pasó a revisar alternativas con rangos de costo, tiempo, personas, riesgo legal y confianza.");
  }
  return next;
}

export function chooseOption(game: GameState, optionId: EmergencyState["chosenOption"]) {
  const { next, em } = cloneEmergency(game);
  if (em.step !== "revisar" || !optionId) return next;
  em.chosenOption = optionId;
  const option = em.options.find((item) => item.id === optionId);
  if (option) note(em, `Alternativa elegida: ${option.title}.`);
  return next;
}

export function cancelReview(game: GameState) {
  const { next, em } = cloneEmergency(game);
  em.step = "disenar";
  em.chosenOption = null;
  em.lastOrderHint = "Cancelaste la firma. El saldo de emergencia no cambió.";
  return next;
}

export function negotiateVehicles(game: GameState, map: UrbanMap) {
  const { next, em } = cloneEmergency(game);
  const before = em.estimate?.cost ?? estimatePlan(map, em).cost;
  em.plan.vehiclesNegotiated = true;
  em.estimate = estimatePlan(map, em);
  if (em.options.length) em.options = buildOptions(em);
  em.log.unshift(`La Gobernación presta dos ambulancias. El costo estimado baja de ${formatMillions(before)} a ${formatMillions(em.estimate.cost)}.`);
  return next;
}

export function confirmPlan(game: GameState, map: UrbanMap) {
  const { next, em } = cloneEmergency(game);
  if (em.charged) {
    em.step = "impacto";
    return next;
  }
  if (!em.options.length) em.options = buildOptions(em);
  if (!em.chosenOption) {
    em.lastOrderHint = "Elija una alternativa antes de firmar. Cada una muestra qué se sacrifica.";
    return next;
  }
  const option = em.options.find((item) => item.id === em.chosenOption);
  const estimate = em.estimate ?? estimatePlan(map, em);
  const cost = option?.cost ?? estimate.cost;
  if (em.budget < cost) {
    em.lastOrderHint = "No alcanza el presupuesto de emergencia para firmar este plan.";
    return next;
  }
  if (next.treasury < cost) {
    em.lastOrderHint = "No alcanza la caja principal para firmar este plan. El costo de la emergencia sale de la caja del mandato.";
    return next;
  }
  em.budget -= cost;
  next.treasury -= cost;
  em.charged = true;
  em.estimate = { ...estimate, cost };
  em.legalFinding = legalFinding(em.crisis?.kind ?? "inundacion", em.routeDone, em.chosenOption);
  em.lastOrderHint = null;
  em.step = "impacto";
  em.paused = false;
  em.routeCut = em.chosenOption === "minimo";
  em.delayed = em.chosenOption === "minimo";
  em.familiesArrived = 0;
  em.approval = Math.min(78, em.approval + (em.chosenOption === "institucional" ? 4 : em.chosenOption === "operativo" ? 1 : -6));
  em.promise = {
    text: em.crisis?.promiseText ?? "Cumplir lo prometido esta semana.",
    dueDay: em.day + 7,
    kept: null,
    answer: null,
  };
  em.pressAsked = true;
  note(em, `Plan firmado con ${option?.title ?? "la alternativa"}. Se descontaron una sola vez ${formatMillions(cost)} de la caja principal y del fondo de emergencia.`);
  if (em.legalFinding) note(em, em.legalFinding);
  next.indicators.aprobacion = Math.max(20, Math.min(90, next.indicators.aprobacion + 1));
  return next;
}

export function postponePlan(game: GameState, map: UrbanMap) {
  const { next, em } = cloneEmergency(game);
  em.delayed = true;
  em.routeCut = true;
  em.step = "impacto";
  em.paused = false;
  em.approval = Math.max(38, em.approval - 8);
  em.plan.closeRisk = false;
  em.estimate = estimatePlan(map, em);
  em.promise = {
    text: em.crisis?.promiseText ?? "Recuperar la situación esta semana.",
    dueDay: em.day + 7,
    kept: null,
    answer: null,
  };
  em.pressAsked = true;
  em.log.unshift(em.crisis?.impactDelayed ?? "Se aplazó la decisión y la situación empeoró.");
  if (!em.fired.includes("corte-si-aplaza")) em.fired.push("corte-si-aplaza");
  return next;
}

export function answerPress(game: GameState, text: string) {
  const { next, em } = cloneEmergency(game);
  em.pressAnswer = text;
  em.pressAsked = false;
  em.approval += text.includes("calendario") ? 2 : 1;
  return next;
}

export function advanceWeek(game: GameState) {
  const { next, em } = cloneEmergency(game);
  em.day += 7;
  em.minute = 9 * 60;
  em.step = "responder";
  em.rectorAsked = true;
  em.paused = true;
  if (!em.fired.includes("promesa-rectora")) em.fired.push("promesa-rectora");
  return next;
}

export function answerRector(game: GameState, map: UrbanMap, choice: "espacio" | "explicar") {
  const { next, em } = cloneEmergency(game);
  em.rectorAsked = false;
  if (em.promise) {
    em.promise.answer = choice;
    em.promise.kept = choice === "espacio";
  }
  const delayed = em.delayed || em.routeCut || em.chosenOption === "minimo";
  const option = em.options.find((item) => item.id === em.chosenOption);
  const familiesBase = option
    ? option.peopleMin + (hashSeed(`${em.seed}|${em.chosenOption}|gente`) % Math.max(1, option.peopleMax - option.peopleMin + 1))
    : 80 + Math.round(nextRng(em) * 90) + Math.round(((map.pois.filter((p) => p.kind === "school").length) * 6));
  const families = delayed && !option ? Math.round(familiesBase * 0.62) : familiesBase + (em.plan.vehiclesNegotiated ? 8 : 0);
  const travelMin = option
    ? option.timeMin + (hashSeed(`${em.seed}|${em.chosenOption}|tiempo`) % Math.max(1, option.timeMax - option.timeMin + 1))
    : (em.estimate?.travelMin ?? 16) + (delayed ? 11 : 0);
  const extraMin = delayed ? (em.estimate?.extraMin ?? 8) + 11 : 0;
  const cost = em.charged ? (option?.cost ?? em.estimate?.cost ?? 0) : 0;
  const classDaysLost = delayed ? 8 : choice === "espacio" ? 3 : 5;
  const approval = Math.max(30, Math.min(80, em.approval + (delayed ? -4 : 3) + (choice === "espacio" ? 2 : -1)));
  em.approval = approval;
  em.familiesArrived = families;
  em.report = {
    families,
    travelMin,
    extraMin,
    cost,
    classDaysLost,
    ending: delayed ? "aplazado" : "a_tiempo",
    approval,
    summary: delayed
      ? `${em.crisis?.impactDelayed ?? "Desenlace aplazado."} ${families} ${(em.crisis?.peopleLabel ?? "personas atendidas").toLowerCase()} quedaron peor atendidas. ${em.crisis?.timeLabel ?? "Tiempo"}: ${travelMin}, con ${extraMin} de demora. Días de afectación: ${classDaysLost}.`
      : `${em.crisis?.impactTimely ?? "Desenlace a tiempo."} ${families} ${(em.crisis?.peopleLabel ?? "personas atendidas").toLowerCase()}. ${em.crisis?.timeLabel ?? "Tiempo"}: ${travelMin}, sin demora extra.`,
  };
  em.step = "informe";
  em.completed = true;
  em.paused = true;
  em.lastOrderHint = null;
  next.quarterFlags = next.quarterFlags ?? { audiences: 0, mandated: false, licensed: false, mediaDatos: false };
  next.quarterFlags.emergency = true;
  noteQuarterWork(next, "obra");
  if (!em.fired.includes("informe")) em.fired.push("informe");
  const snapshot: AttemptSnapshot = {
    attempt: em.attempts.length + 1,
    kind: em.crisis?.kind ?? "inundacion",
    strategy: option?.title ?? (delayed ? "Respuesta mínima" : "Plan firmado"),
    actions: [...em.plan.actions],
    routeDone: [...em.routeDone],
    skipped: routeFor(em.crisis?.kind ?? "inundacion").filter((step) => !em.routeDone.includes(step.id)).map((step) => step.label),
    cost,
    families,
    travelMin,
    approval,
    legalFinding: em.legalFinding,
    summary: em.report.summary,
  };
  em.attempts = [...em.attempts.filter((item) => item.attempt !== snapshot.attempt), snapshot];
  note(em, `Cierre del intento ${snapshot.attempt}: ${snapshot.strategy}.`);
  next.indicators.aprobacion = Math.round((next.indicators.aprobacion + approval) / 2);
  next.log.unshift(em.report.summary);
  return next;
}

export function repeatAttempt(game: GameState, t: Territory, map: UrbanMap | null) {
  const { next, em } = cloneEmergency(game);
  if (!em.completed || !em.crisis) return next;
  const kind = em.crisis.kind;
  const choice = em.situationChoice;
  const attempts = em.attempts;
  const seed = em.seed;
  const code = em.challengeCode;
  em.budget = em.budgetStart;
  em.approval = 62;
  em.day = 42;
  em.minute = 17 * 60 + 30;
  em.paused = true;
  em.speed = 1;
  em.step = "detectar";
  em.plan = emptyPlan();
  em.estimate = null;
  em.routeDone = [];
  em.options = [];
  em.chosenOption = null;
  em.legalFinding = null;
  em.charged = false;
  em.delayed = false;
  em.routeCut = false;
  em.familiesArrived = 0;
  em.promise = null;
  em.pressAsked = false;
  em.pressAnswer = null;
  em.rectorAsked = false;
  em.report = null;
  em.orders = [];
  em.fired = [];
  em.completed = false;
  em.open = true;
  em.rng = seed || 1;
  em.attempts = attempts;
  em.decisionLog = [];
  em.situationChoice = choice;
  em.challengeCode = code;
  em.seed = seed;
  if (map) em.crisis = buildSituation(kind, t, map, seed, evidenceFor(em.riskProfile, kind));
  note(em, `Ensayo ${attempts.length + 1}: misma situación y misma semilla, para probar otra estrategia.`);
  return next;
}

export function closeEmergency(game: GameState) {
  const { next, em } = cloneEmergency(game);
  em.open = false;
  em.paused = true;
  return next;
}

export function openEmergency(game: GameState, t: Territory) {
  const next = structuredClone(game);
  if (!next.emergency || next.emergency.territoryId !== t.id || next.emergency.rulesVersion !== RULES_VERSION || next.emergency.quarter !== next.quarter) {
    next.emergency = createEmergency(next, t);
  } else {
    next.emergency.open = true;
    next.emergency.lastOrderHint = null;
  }
  return next;
}

export function tickEmergency(game: GameState, map: UrbanMap | null, dtMin: number) {
  if (!game.emergency || game.emergency.paused || !game.emergency.open) return game;
  const { next, em } = cloneEmergency(game);
  em.minute += dtMin * em.speed;
  while (em.minute >= 24 * 60) {
    em.minute -= 24 * 60;
    em.day += 1;
  }
  if (em.step === "impacto" && em.charged) {
    em.familiesArrived = Math.min(em.report?.families ?? 160, em.familiesArrived + Math.round(8 * em.speed));
  }
  const late = em.day > 42 || (em.day === 42 && em.minute >= 20 * 60 + 30);
  if (!em.charged && !em.delayed && late && (em.step === "detectar" || em.step === "disenar" || em.step === "revisar")) {
    em.delayed = true;
    em.routeCut = true;
    em.step = "impacto";
    em.approval = Math.max(36, em.approval - 7);
    em.log.unshift(em.crisis?.impactDelayed ?? "Nadie firmó a tiempo. La situación empeoró.");
    if (!em.fired.includes("corte-si-aplaza")) em.fired.push("corte-si-aplaza");
    if (map && em.crisis) em.estimate = estimatePlan(map, em);
  }
  if (em.step === "impacto" && em.day >= (em.promise?.dueDay ?? 49) && !em.rectorAsked && !em.completed) {
    em.step = "responder";
    em.rectorAsked = true;
    em.paused = true;
  }
  return next;
}

const ACTIONS = [
  { id: "cerrar", label: "Cerrar el punto en riesgo" },
  { id: "albergue", label: "Habilitar un colegio como albergue" },
  { id: "norte", label: "Desviar el tráfico por el norte" },
  { id: "revisar", label: "Revisar el plan" },
  { id: "negociar", label: "Pedir ambulancias a la Gobernación" },
  { id: "firmar", label: "Firmar y descontar una sola vez" },
  { id: "aplazar", label: "Aplazar el cierre" },
  { id: "pausa", label: "Pausar" },
];

export function availableActions(em?: EmergencyState | null) {
  if (em?.crisis?.actions?.length) return em.crisis.actions;
  return ACTIONS;
}

export function applyOrder(game: GameState, map: UrbanMap, raw: string) {
  const { next, em } = cloneEmergency(game);
  const text = fold(raw);
  em.orders.push(raw.trim());
  em.lastOrderHint = null;
  let understood = false;

  if (/\b(pausa|pausar|detener)\b/.test(text)) {
    em.paused = true;
    understood = true;
  }
  if (/\b(sigue|continuar|reanudar)\b/.test(text)) {
    em.paused = false;
    understood = true;
  }
  if (/\b(cmgrd|consejo de gestion|gestion del riesgo)\b/.test(text)) return markRouteStep(next, "cmgrd");
  if (/\b(urgencia manifiesta|contraloria)\b/.test(text)) return markRouteStep(next, "urgencia");
  if (/\b(calamidad)\b/.test(text)) return markRouteStep(next, "calamidad");
  if (/\b(aplaza|aplazar|despues|más tarde|mas tarde|esperar)\b/.test(text)) {
    return postponePlan(next, map);
  }
  if (/\b(cancela|cancelar)\b/.test(text) && em.step === "revisar") {
    return cancelReview(next);
  }

  const synonyms = orderSynonyms(em.crisis?.kind ?? "inundacion");
  const matched: string[] = [];
  for (const action of em.crisis?.actions ?? []) {
    const words = synonyms[action.id] ?? [action.id];
    if (words.some((word) => text.includes(fold(word))) || text.includes(fold(action.label))) matched.push(action.id);
  }
  if (/\b(norte)\b/.test(text)) em.plan.divert = "norte";
  else if (/\b(sur)\b/.test(text)) em.plan.divert = "sur";
  else if (/\b(oriente|este)\b/.test(text)) em.plan.divert = "oriente";
  else if (/\b(occidente|oeste)\b/.test(text)) em.plan.divert = "occidente";

  if (matched.length) {
    let current: GameState = next;
    const named = namedShelter(map, text);
    if (named && current.emergency) {
      current.emergency.plan.shelterId = named.id;
      current.emergency.plan.shelterName = named.name;
    }
    for (const actionId of matched) current = takeAction(current, map, actionId);
    if (named) current = markShelter(current, map, named);
    if (current.emergency) {
      current.emergency.orders = em.orders;
      current.emergency.plan.source = "orden";
      current.emergency.step = "disenar";
      current.emergency.lastOrderHint = named
        ? `Plan armado con la orden. Albergue marcado: ${named.name}.`
        : "Plan armado con la orden. Puedes editarlo en el mapa y luego revisarlo.";
    }
    return current;
  }

  if (/\b(negocia|negociar|gobernacion|vehiculos|ambulancias extra)\b/.test(text)) {
    em.plan.vehiclesNegotiated = true;
    em.estimate = estimatePlan(map, em);
    if (em.options.length) em.options = buildOptions(em);
    em.lastOrderHint = `La Gobernación presta dos ambulancias. El costo estimado queda en ${formatMillions(em.estimate.cost)}.`;
    understood = true;
  }
  if (/\b(revisa|revisar|propuesta)\b/.test(text)) {
    return reviewPlan(next, map);
  }
  if (/\b(firma|firmar|confirma|confirmar)\b/.test(text)) {
    if (em.step !== "revisar") {
      const reviewed = reviewPlan(next, map);
      return reviewed.emergency?.step === "revisar" ? confirmPlan(reviewed, map) : reviewed;
    }
    return confirmPlan(next, map);
  }

  if (!understood) {
    em.lastOrderHint = "No entendí la orden. Elige una acción disponible.";
  } else if (em.plan.closeRisk && em.plan.shelterId && em.step === "disenar") {
    em.lastOrderHint = "Plan armado con la orden. Puedes editarlo en el mapa y luego revisarlo.";
  }
  return next;
}

export function fingerprint(em: EmergencyState) {
  return [
    em.rulesVersion,
    em.challengeCode,
    em.territoryId,
    em.budget,
    em.approval,
    em.step,
    em.charged ? 1 : 0,
    em.delayed ? 1 : 0,
    em.crisis?.kind ?? "",
    em.plan.closeRisk ? 1 : 0,
    em.plan.shelterName ?? "",
    em.plan.divert ?? "",
    em.plan.actions.join(","),
    em.plan.route.length,
    em.report?.ending ?? "",
    em.report?.families ?? 0,
    em.report?.cost ?? 0,
    em.orders.join("|"),
  ].join("::");
}

export function clockLabel(em: EmergencyState) {
  const hh = String(Math.floor(em.minute / 60)).padStart(2, "0");
  const mm = String(em.minute % 60).padStart(2, "0");
  return `Día ${em.day} · ${hh}:${mm}`;
}

export function formatMillions(value: number) {
  return `$${Math.round(value / 1_000_000)} millones`;
}
