import type { ChallengeMode, GameState, Territory } from "../types";
import {
  afterNewspaper,
  afterVote,
  answerAudience,
  answerMedia,
  chooseCabildo,
  closeQuarter,
  continueBriefing,
  createGame,
  resolveVote,
  setFiscalDeficit,
  setOperating,
  skipProject,
  startProject,
  unlockReform,
} from "../game/engine";
import { answerDebate } from "../game/debate";
import { decideUtilityPolicy } from "../game/engine";
import {
  advanceWeek,
  answerPress,
  answerRector,
  attachMap,
  closeEmergency,
  completeRoute,
  confirmPlan,
  chooseOption,
  openEmergency,
  postponePlan,
  reviewPlan,
} from "../game/emergency";
import { buildApproxMap } from "../game/osmUrban";
import { acceptRescue, chooseCard } from "../game/agenda";
import { mandateScore, rankFor, riskCount } from "../game/score";
import { fiscalOver } from "../game/fiscal";
import { REFORMS } from "../game/content";
import type { UrbanMap } from "../game/osmUrban";
import { chooseMedia, chooseProject, chooseSide, policyFor, roll, situationChoice, type Policy, type StrategyId } from "./bots";

export interface Ruleset {
  id: string;
  situationEvery: number;
  situationWeight: number;
  promiseBite: number;
  chain: boolean;
  tight: number;
  quarters: number;
  cards: boolean;
  forecast: boolean;
  rescue: boolean;
  synergy: boolean;
  closing: boolean;
  honeymoon: boolean;
  surprise: boolean;
}

export const BASELINE: Ruleset = {
  id: "base",
  situationEvery: 4,
  situationWeight: 1,
  promiseBite: 1,
  chain: false,
  tight: 1,
  quarters: 16,
  cards: false,
  forecast: false,
  rescue: false,
  synergy: false,
  closing: false,
  honeymoon: false,
  surprise: false,
};

export interface QuarterTrace {
  quarter: number;
  approval: number;
  risk: number;
  score: number;
  crisis: boolean;
}

export interface GameResult {
  strategy: StrategyId;
  territoryId: string;
  kind: Territory["kind"];
  categoria: string;
  region: string;
  pdet: boolean;
  difficulty: ChallengeMode;
  ruleset: string;
  seed: number;
  score: number;
  rank: string;
  approval: number;
  win: boolean;
  finished: boolean;
  earlyCollapse: boolean;
  comeback: boolean;
  fiscalOk: boolean;
  elephants: number;
  finishedWorks: number;
  directa: number;
  licitacion: number;
  headlines: string[];
  audiences: string[];
  decisions: Record<string, number>;
  trace: QuarterTrace[];
  nearVote: boolean;
  nearRank: boolean;
  ensayoGap: number | null;
}

const maps = new Map<string, UrbanMap>();

function mapFor(t: Territory, seed: number) {
  const key = `${t.id}:${seed % 7}`;
  const hit = maps.get(key);
  if (hit) return hit;
  const map = buildApproxMap(t, undefined, seed);
  maps.set(key, map);
  return map;
}

function bump(decisions: Record<string, number>, key: string) {
  decisions[key] = (decisions[key] ?? 0) + 1;
}

function applyTight(state: GameState, rules: Ruleset) {
  if (rules.tight === 1) return;
  state.treasury = Math.round(state.treasury * rules.tight);
}

function offerRescue(state: GameState, rules: Ruleset, decisions: Record<string, number>) {
  if (!rules.rescue) return;
  if (state.quarter < 4) return;
  if (state.indicators.aprobacion >= 44 && state.treasury >= 0) return;
  if ((state as GameState & { rescued?: boolean }).rescued) return;
  (state as GameState & { rescued?: boolean }).rescued = true;
  const credit = Math.round(state.annualIncome * 0.04);
  state.treasury += credit;
  state.indicators.confianza = Math.max(0, state.indicators.confianza - 2);
  state.log.unshift("Rescate: crédito Findeter por caja estrecha. Hay que pagarlo; no asegura el mandato.");
  bump(decisions, "rescate");
}

function applyCard(state: GameState, policy: Policy, rules: Ruleset, decisions: Record<string, number>) {
  if (!rules.cards) return;
  const cards = ["agua", "aula", "via", "ahorro", "empleo", "control"] as const;
  const pick = cards[Math.floor(roll(state) * cards.length) % cards.length];
  const chosen = policy.id === "aleatorio" ? pick : policy.institutional > 0.7
    ? (state.indicators.agua < 55 ? "agua" : state.indicators.educacion < 55 ? "aula" : fiscalOver(state) ? "ahorro" : "control")
    : pick;
  bump(decisions, `carta:${chosen}`);
  if (chosen === "agua") state.indicators.agua = Math.min(100, state.indicators.agua + 2);
  if (chosen === "aula") state.indicators.educacion = Math.min(100, state.indicators.educacion + 2);
  if (chosen === "via") state.indicators.vias = Math.min(100, state.indicators.vias + 2);
  if (chosen === "ahorro") state.operatingSpend = Math.round(state.operatingSpend * 0.98);
  if (chosen === "empleo") state.indicators.empleo = Math.min(100, state.indicators.empleo + 2);
  if (chosen === "control") state.indicators.transparencia = Math.min(100, state.indicators.transparencia + 2);
}

function applyForecast(state: GameState, policy: Policy, rules: Ruleset, decisions: Record<string, number>) {
  if (!rules.forecast || !state.crisis) return;
  const warned = state.climate === "nina" || state.climate === "nino" || Boolean(state.crisis);
  if (!warned) return;
  bump(decisions, "alerta");
  if (policy.institutional > 0.6 || policy.id === "equilibrado" || policy.id === "buscador") {
    state.indicators.clima = Math.min(100, state.indicators.clima + 2);
    bump(decisions, "alerta-atendida");
  } else if (policy.id === "reactivo" || policy.id === "corrupto") {
    state.indicators.aprobacion = Math.max(0, state.indicators.aprobacion - 1);
  }
}

function applySynergy(state: GameState, rules: Ruleset) {
  if (!rules.synergy) return;
  const done = new Set(state.projects.filter((project) => project.stage === "terminada").map((project) => project.kind));
  if (done.has("acueducto") && done.has("hospital") && done.has("colegio")) {
    state.indicators.salud = Math.min(100, state.indicators.salud + 2);
    state.indicators.equidad = Math.min(100, state.indicators.equidad + 2);
  }
}

function playSituation(state: GameState, t: Territory, policy: Policy, rules: Ruleset, decisions: Record<string, number>, random: boolean) {
  const map = mapFor(t, state.seed);
  let next = openEmergency(state, t);
  next = attachMap(next, t, map);
  const choice = situationChoice(policy, next, random);
  bump(decisions, `situacion:${choice}`);
  if (choice === "institucional") next = completeRoute(next);
  if (choice === "aplazar") {
    next = postponePlan(next, map);
  } else {
    next = reviewPlan(next, map, t);
    next = chooseOption(next, choice);
    next = confirmPlan(next, map);
  }
  next = answerPress(next, choice === "institucional" ? "Prometer calendario" : "Priorizar lo urgente");
  next = advanceWeek(next);
  next = answerRector(next, map, choice === "minimo" ? "explicar" : "espacio");
  const approval = next.emergency?.report?.approval ?? next.indicators.aprobacion;
  if (rules.situationWeight !== 1) {
    const delta = (approval - 62) * (rules.situationWeight - 1);
    next.indicators.aprobacion = Math.max(0, Math.min(100, next.indicators.aprobacion + delta));
  }
  next = closeEmergency(next);
  return next;
}

function lookaheadSide(state: GameState, t: Territory): "left" | "right" {
  const left = answerAudience(state, t, "left");
  const right = answerAudience(state, t, "right");
  return mandateScore(left).total >= mandateScore(right).total ? "left" : "right";
}

export function playGame(
  t: Territory,
  strategy: StrategyId,
  seed: number,
  difficulty: ChallengeMode,
  rules: Ruleset,
  meta: { categoria: string },
): GameResult {
  const policy = policyFor(strategy, seed);
  const random = strategy === "aleatorio";
  let state = createGame(t, "gobernante", seed, false, difficulty);
  applyTight(state, rules);
  if (rules.honeymoon) state.politicalCapital = (state.politicalCapital ?? 4) + 2;
  const decisions: Record<string, number> = {};
  const trace: QuarterTrace[] = [];
  const audiences: string[] = [];
  const headlines: string[] = [];
  let minApproval = state.indicators.aprobacion;
  let guard = 0;
  let nearVote = false;
  let lastCrisis = false;

  while (state.phase !== "fin" && state.quarter <= rules.quarters && guard++ < 500) {
    if (state.debate?.active) {
      const reply = policy.institutional > 0.6 ? "cifras" : policy.id === "populista" ? "redes" : "pacto";
      bump(decisions, `debate:${reply}`);
      state = answerDebate(state, t, reply);
      continue;
    }
    if (state.phase === "briefing") {
      if (rules.chain && lastCrisis && !state.crisis) {
        state.crisis = "La crisis del trimestre anterior sigue abierta y encadena otra alerta.";
        state.indicators.confianza = Math.max(0, state.indicators.confianza - 2);
      }
      applyForecast(state, policy, rules, decisions);
      applyCard(state, policy, rules, decisions);
      offerRescue(state, rules, decisions);
      if (rules.closing && state.quarter >= 13) {
        state.politicalCapital = Math.max(1, (state.politicalCapital ?? 4) - 1);
      }
      if (rules.surprise && roll(state) < 0.06) {
        state.treasury += Math.round(state.annualIncome * 0.015);
        bump(decisions, "sorpresa");
      }
      if (policy.subsidy > 0.7 && state.utilities) {
        state = decideUtilityPolicy(state, t, { subsidy1: 65, subsidy2: 38, tariffPct: -2 });
        bump(decisions, "subsidio");
      } else if (policy.id === "ahorrador" && fiscalOver(state)) {
        state = t.kind === "nacion"
          ? setFiscalDeficit(state, Math.max(2, (state.fiscalDeficit ?? 4.5) - 0.3))
          : setOperating(state, Math.round(state.operatingSpend * 0.97));
        bump(decisions, "ajuste-fiscal");
      }
      if (state.cards?.length && !state.cardPick) {
        const preferred = state.forecast && state.forecast !== "neutro" && state.cards.some((card) => card.id === "alerta")
          ? "alerta"
          : policy.institutional > 0.65
            ? (state.cards.find((card) => card.id === "pliego" || card.id === "agua")?.id ?? state.cards[0].id)
            : state.cards[Math.floor(roll(state) * state.cards.length) % state.cards.length].id;
        state = chooseCard(state, preferred);
        bump(decisions, `carta:${preferred}`);
      }
      if (state.rescueOffer && (policy.id === "reactivo" || policy.id === "equilibrado" || policy.id === "institucional" || state.treasury < 0)) {
        state = acceptRescue(state, t);
        bump(decisions, "rescate");
      }
      if (policy.reform > 0.5) {
        const nextReform = REFORMS.find((reform) => !state.reforms.includes(reform.id) && reform.req.every((req) => state.reforms.includes(req)));
        if (nextReform && roll(state) < policy.reform) {
          state = unlockReform(state, t, nextReform.id);
          bump(decisions, `reforma:${nextReform.id}`);
        }
      }
      if (state.phase === "voto") continue;
      state = continueBriefing(state);
      continue;
    }
    if (state.phase === "audience") {
      const card = state.audiences[state.audienceIndex];
      if (card) audiences.push(card.id);
      const side = strategy === "buscador" ? lookaheadSide(state, t) : chooseSide(policy, state, random);
      bump(decisions, `audiencia:${side}`);
      const before = state.indicators.aprobacion;
      state = answerAudience(state, t, side);
      if (rules.promiseBite !== 1 && state.indicators.aprobacion < before) {
        state.indicators.aprobacion = Math.max(0, state.indicators.aprobacion - 4 * (rules.promiseBite - 1));
      }
      continue;
    }
    if (state.phase === "obra") {
      const pick = chooseProject(policy, state, t, random);
      if (!pick) {
        bump(decisions, "obra:saltar");
        state = skipProject(state, t);
      } else {
        bump(decisions, `obra:${pick.method}`);
        bump(decisions, `obra:${pick.kind}`);
        state = startProject(state, t, pick.kind, pick.method);
        if (state.phase === "obra") state = skipProject(state, t);
      }
      continue;
    }
    if (state.phase === "medios") {
      const media = chooseMedia(policy, state, random);
      bump(decisions, `medios:${media}`);
      state = answerMedia(state, t, media);
      continue;
    }
    if (state.phase === "cierre") {
      if (state.quarter % rules.situationEvery === 0) {
        state = playSituation(state, t, policy, rules, decisions, random);
      }
      applySynergy(state, rules);
      state = closeQuarter(state, t);
      if (rules.quarters < 16 && state.quarter >= rules.quarters && state.phase !== "fin") {
        state.phase = "fin";
      }
      trace.push({
        quarter: state.quarter,
        approval: state.indicators.aprobacion,
        risk: riskCount(state),
        score: mandateScore(state).total,
        crisis: Boolean(state.crisis) || state.mood !== "calma",
      });
      minApproval = Math.min(minApproval, state.indicators.aprobacion);
      lastCrisis = Boolean(state.crisis) || state.mood === "paro";
      headlines.push(state.newspaper?.headline ?? state.crisis ?? state.log[0] ?? "");
      continue;
    }
    if (state.phase === "cabildo") {
      const pick = state.indicators.agua < state.indicators.vias ? "agua" : "vias";
      bump(decisions, `cabildo:${pick}`);
      state = chooseCabildo(state, pick);
      continue;
    }
    if (state.phase === "periodico") {
      state = afterNewspaper(state, t);
      continue;
    }
    if (state.phase === "voto") {
      if (state.vote && !state.vote.done) {
        state = resolveVote(state, t);
        const yes = state.vote?.results.filter((item) => item === "si").length ?? 0;
        const need = Math.floor((state.vote?.seats ?? 0) / 2) + 1;
        if (!state.vote?.passed && need - yes <= 2 && need - yes > 0) nearVote = true;
      } else state = afterVote(state, t);
      continue;
    }
    break;
  }

  const score = mandateScore(state);
  const finished = state.phase === "fin" || state.quarter >= rules.quarters;
  const approval = state.indicators.aprobacion;
  const win = finished && score.total >= 500 && approval >= 48 && !fiscalOver(state);
  const nextRank = score.total < 500 ? 500 : score.total < 700 ? 700 : score.total < 850 ? 850 : 1000;
  return {
    strategy,
    territoryId: t.id,
    kind: t.kind,
    categoria: meta.categoria,
    region: t.region,
    pdet: t.pdet,
    difficulty,
    ruleset: rules.id,
    seed,
    score: score.total,
    rank: score.rank || rankFor(score.total),
    approval,
    win,
    finished,
    earlyCollapse: minApproval < 32 && state.quarter < 6,
    comeback: minApproval < 42 && approval >= 50 && finished,
    fiscalOk: !fiscalOver(state),
    elephants: state.projects.filter((project) => project.stage === "elefante").length,
    finishedWorks: state.projects.filter((project) => project.stage === "terminada").length,
    directa: state.projects.filter((project) => project.method === "directa").length,
    licitacion: state.projects.filter((project) => project.method === "licitacion").length,
    headlines,
    audiences,
    decisions,
    trace,
    nearVote,
    nearRank: nextRank - score.total > 0 && nextRank - score.total <= 12,
    ensayoGap: null,
  };
}

export function playEnsayo(t: Territory, seed: number, strategy: StrategyId): number {
  const map = mapFor(t, seed);
  const base = createGame(t, "gobernante", seed, false, "estandar");
  const run = (id: StrategyId) => {
    const policy = policyFor(id, seed);
    let state = openEmergency(structuredClone(base), t);
    state = attachMap(state, t, map);
    const choice = situationChoice(policy, state, id === "aleatorio");
    if (choice === "institucional") state = completeRoute(state);
    if (choice === "aplazar") state = postponePlan(state, map);
    else {
      state = reviewPlan(state, map, t);
      state = chooseOption(state, choice);
      state = confirmPlan(state, map);
    }
    state = answerPress(state, "Prometer calendario");
    state = advanceWeek(state);
    state = answerRector(state, map, "espacio");
    return state.emergency?.report?.approval ?? 0;
  };
  return run("institucional") - run(strategy);
}
