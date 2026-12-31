import type { ContractMethod, GameState, ProjectKind, Territory } from "../types";
import { PROJECTS } from "../game/content";
import { fiscalOver } from "../game/fiscal";

export type StrategyId =
  | "ahorrador"
  | "constructor"
  | "populista"
  | "reactivo"
  | "institucional"
  | "corrupto"
  | "equilibrado"
  | "aleatorio"
  | "buscador"
  | "mezcla";

export interface Policy {
  id: StrategyId;
  leftBias: number;
  build: number;
  directa: number;
  pauta: number;
  subsidy: number;
  institutional: number;
  skipCrisis: number;
  reform: number;
}

const BASE: Record<Exclude<StrategyId, "mezcla" | "buscador" | "aleatorio">, Policy> = {
  ahorrador: { id: "ahorrador", leftBias: 0.82, build: 0.15, directa: 0.05, pauta: 0, subsidy: 0.1, institutional: 0.7, skipCrisis: 0.1, reform: 0.35 },
  constructor: { id: "constructor", leftBias: 0.62, build: 0.92, directa: 0.12, pauta: 0.05, subsidy: 0.25, institutional: 0.75, skipCrisis: 0.05, reform: 0.7 },
  populista: { id: "populista", leftBias: 0.35, build: 0.45, directa: 0.35, pauta: 0.9, subsidy: 0.95, institutional: 0.25, skipCrisis: 0.15, reform: 0.15 },
  reactivo: { id: "reactivo", leftBias: 0.55, build: 0.2, directa: 0.4, pauta: 0.2, subsidy: 0.3, institutional: 0.35, skipCrisis: 0.05, reform: 0.1 },
  institucional: { id: "institucional", leftBias: 0.9, build: 0.55, directa: 0.02, pauta: 0, subsidy: 0.35, institutional: 0.98, skipCrisis: 0, reform: 0.85 },
  corrupto: { id: "corrupto", leftBias: 0.25, build: 0.8, directa: 0.95, pauta: 0.55, subsidy: 0.4, institutional: 0.05, skipCrisis: 0.35, reform: 0.05 },
  equilibrado: { id: "equilibrado", leftBias: 0.74, build: 0.6, directa: 0.08, pauta: 0.08, subsidy: 0.4, institutional: 0.8, skipCrisis: 0.05, reform: 0.6 },
};

export const NAMED: StrategyId[] = [
  "ahorrador",
  "constructor",
  "populista",
  "reactivo",
  "institucional",
  "corrupto",
  "equilibrado",
  "aleatorio",
  "buscador",
  "mezcla",
];

function mixPolicy(seed: number): Policy {
  let x = seed || 1;
  const next = () => {
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    return ((x >>> 0) % 10000) / 10000;
  };
  return {
    id: "mezcla",
    leftBias: next(),
    build: next(),
    directa: next(),
    pauta: next(),
    subsidy: next(),
    institutional: next(),
    skipCrisis: next() * 0.6,
    reform: next(),
  };
}

export function policyFor(id: StrategyId, seed: number): Policy {
  if (id === "mezcla") return mixPolicy(seed);
  if (id === "aleatorio") {
    return { id, leftBias: 0.5, build: 0.5, directa: 0.33, pauta: 0.2, subsidy: 0.5, institutional: 0.33, skipCrisis: 0.33, reform: 0.5 };
  }
  if (id === "buscador") return { ...BASE.equilibrado, id: "buscador" };
  return BASE[id];
}

export function roll(state: GameState) {
  let x = state.rng || 1;
  x ^= x << 13;
  x ^= x >>> 17;
  x ^= x << 5;
  state.rng = x >>> 0;
  return (state.rng % 10000) / 10000;
}

export function chooseSide(policy: Policy, state: GameState, random: boolean): "left" | "right" {
  if (random) return roll(state) < 0.5 ? "left" : "right";
  if (policy.id === "reactivo" && !state.crisis && !fiscalOver(state)) return roll(state) < 0.45 ? "left" : "right";
  return roll(state) < policy.leftBias ? "left" : "right";
}

export function chooseProject(policy: Policy, state: GameState, t: Territory, random: boolean): { kind: ProjectKind; method: ContractMethod } | null {
  if (!random && roll(state) > policy.build) return null;
  if (random && roll(state) < 0.35) return null;
  const open = PROJECTS.filter((project) => !project.unlock || state.reforms.includes(project.unlock));
  const affordable = open.filter((project) => state.treasury >= Math.round(state.annualIncome * project.share));
  if (!affordable.length) return null;
  let kind = affordable[Math.floor(roll(state) * affordable.length) % affordable.length].kind;
  if (!random && policy.id !== "corrupto" && policy.id !== "populista") {
    const need = [...affordable].sort((a, b) => needScore(state, b.kind) - needScore(state, a.kind))[0];
    if (need && roll(state) < policy.institutional) kind = need.kind;
  }
  let method: ContractMethod = "licitacion";
  const draw = roll(state);
  if (random) method = draw < 0.34 ? "directa" : draw < 0.67 ? "abreviada" : "licitacion";
  else if (draw < policy.directa) method = "directa";
  else if (draw < policy.directa + 0.2) method = "abreviada";
  void t;
  return { kind, method };
}

function needScore(state: GameState, kind: ProjectKind) {
  if (kind === "acueducto" || kind === "ptar") return 100 - state.indicators.agua;
  if (kind === "hospital") return 100 - state.indicators.salud;
  if (kind === "colegio") return 100 - state.indicators.educacion;
  if (kind === "placa") return 100 - state.indicators.vias;
  if (kind === "cai" || kind === "camaras") return 100 - state.indicators.seguridad;
  if (kind === "mercado") return 100 - state.indicators.empleo;
  return 40;
}

export function chooseMedia(policy: Policy, state: GameState, random: boolean): "rueda" | "datos" | "pedagogia" | "silencio" | "pauta" {
  if (random) {
    const options = ["rueda", "datos", "pedagogia", "silencio", "pauta"] as const;
    return options[Math.floor(roll(state) * options.length) % options.length];
  }
  if (roll(state) < policy.pauta) return "pauta";
  if (policy.id === "reactivo" && state.crisis) return "rueda";
  if (policy.institutional > 0.7) return "datos";
  return roll(state) < 0.5 ? "pedagogia" : "rueda";
}

export function situationChoice(policy: Policy, state: GameState, random: boolean): "institucional" | "operativo" | "minimo" | "aplazar" {
  if (random) {
    const draw = roll(state);
    if (draw < 0.25) return "aplazar";
    if (draw < 0.5) return "minimo";
    if (draw < 0.75) return "operativo";
    return "institucional";
  }
  if (roll(state) < policy.skipCrisis) return "aplazar";
  if (roll(state) < policy.institutional) return "institucional";
  if (policy.id === "corrupto" || policy.id === "populista") return "minimo";
  return "operativo";
}
