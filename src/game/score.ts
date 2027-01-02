import type { GameState, Territory } from "../types";
import { PROJECTS, REFORMS } from "./content";
import { fiscalOver, fiscalRatio } from "./fiscal";

export interface MandatePillar {
  id: string;
  label: string;
  value: number;
}

export interface MandateScore {
  total: number;
  rank: string;
  pillars: MandatePillar[];
}

export interface RunRecord {
  id: string;
  territoryId: string;
  territoryName: string;
  score: number;
  rank: string;
  quarter: number;
  code: string;
  medals: number;
  headline: string;
  at: number;
}

const RUNS = "politika-runs-v1";

export function riskCount(state: GameState) {
  return (state.crisis ? 1 : 0)
    + state.projects.filter((project) => project.stage === "elefante").length
    + (fiscalOver(state) ? 1 : 0)
    + (state.mood === "paro" ? 1 : 0)
    + (state.security?.alert ? 1 : 0)
    + (state.utilities?.protest ? 1 : 0)
    + (state.utilities?.sspd && state.utilities.sspd !== "estable" ? 1 : 0)
    + ((state.utilities?.fsriBalance ?? 0) < 0 ? 1 : 0)
    + (state.treasury < 0 ? 1 : 0);
}

export function challengeCodeFor(territoryId: string, year = 2026) {
  return `RET-${territoryId}-${year}`;
}

export function parseChallengeCode(code: string) {
  const match = code.trim().toUpperCase().match(/^RET-([A-Z0-9]+)-(\d{4})$/);
  if (!match) return null;
  return { territoryId: match[1], year: Number(match[2]) };
}

export function mandateScore(state: GameState): MandateScore {
  const ratio = state.kind === "nacion" ? (state.fiscalDeficit ?? 4.5) : fiscalRatio(state);
  const cap = state.kind === "nacion" ? 5.1 : state.operatingCap;
  const approval = clampScore(state.indicators.aprobacion * 2);
  const fiscal = ratio <= cap
    ? clampScore(200 - Math.max(0, ratio - cap + 12) * 4)
    : clampScore(120 - (ratio - cap) * 8);
  const finished = state.projects.filter((project) => project.stage === "terminada");
  const elephants = state.projects.filter((project) => project.stage === "elefante").length;
  const weight = finished.reduce((sum, project) => {
    const share = PROJECTS.find((item) => item.kind === project.kind)?.share ?? 0.03;
    return sum + share;
  }, 0);
  const cheapOnly = finished.length > 0 && finished.every((project) => (PROJECTS.find((item) => item.kind === project.kind)?.share ?? 0) <= 0.04);
  const rawWorks = weight * 780 - elephants * 80 + (state.projects.length ? 16 : 0) - (cheapOnly ? 48 : 0);
  const works = clampScore(cheapOnly ? Math.min(rawWorks, 24) : rawWorks);
  const services = clampScore(
    (state.indicators.seguridad + state.indicators.agua + (state.utilities?.continuity ?? 70) + (state.utilities?.espHealth ?? 60)) / 2
    - (state.utilities?.protest ? 30 : 0)
    - (state.security?.alert ? 20 : 0),
  );
  const reforms = clampScore((state.reforms.length / Math.max(1, REFORMS.length)) * 200);
  const pillars = [
    { id: "aprobacion", label: "Aprobación ciudadana", value: Math.round(approval) },
    { id: "ley617", label: state.kind === "nacion" ? "Regla fiscal y déficit" : "Disciplina fiscal Ley 617", value: Math.round(fiscal) },
    { id: "obras", label: "Obras sin elefantes blancos", value: Math.round(works) },
    { id: "orden", label: "Orden y servicios públicos", value: Math.round(services) },
    { id: "reformas", label: "Reformas aprobadas", value: Math.round(reforms) },
  ];
  const total = Math.max(0, Math.min(1000, pillars.reduce((sum, pillar) => sum + pillar.value, 0)));
  return { total, rank: rankFor(total), pillars };
}

export function rankFor(total: number) {
  if (total >= 850) return "Estadista Histórico";
  if (total >= 700) return "Referente Territorial";
  if (total >= 500) return "Gestor Sólido";
  if (total >= 350) return "En trámite";
  return "En apuros";
}

function runStore(): Storage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

export function readRuns(): RunRecord[] {
  try {
    const raw = runStore()?.getItem(RUNS);
    return raw ? JSON.parse(raw) as RunRecord[] : [];
  } catch {
    return [];
  }
}

export function rememberRun(state: GameState, territory: Territory, headline: string) {
  const score = mandateScore(state);
  const code = state.challengeCode || challengeCodeFor(territory.id);
  const record: RunRecord = {
    id: `${territory.id}-${state.seed}`,
    territoryId: territory.id,
    territoryName: territory.name,
    score: score.total,
    rank: score.rank,
    quarter: state.quarter,
    code,
    medals: state.medals?.length ?? 0,
    headline,
    at: Date.now(),
  };
  const runs = readRuns().filter((item) => item.id !== record.id);
  runs.unshift(record);
  runStore()?.setItem(RUNS, JSON.stringify(runs.slice(0, 40)));
  return record;
}

function clampScore(value: number) {
  return Math.max(0, Math.min(200, value));
}
