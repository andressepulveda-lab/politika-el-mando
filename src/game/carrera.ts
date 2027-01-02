import type { GameState, Territory } from "../types";
import { mandateScore } from "./score";

const KEY = "politika-carrera-v1";

export type CarreraId = "concejal" | "pueblo" | "ciudad" | "gobernador" | "presidente";

export interface CarreraState {
  rank: CarreraId;
  unlocks: string[];
  bestScore: number;
  mandates: number;
}

const LADDER: { id: CarreraId; title: string; next: string }[] = [
  { id: "concejal", title: "Edil o concejal", next: "Cierra un mandato de alcaldía en un pueblo." },
  { id: "pueblo", title: "Alcalde de pueblo", next: "Cierra un mandato en una ciudad de más de 100.000 habitantes." },
  { id: "ciudad", title: "Alcalde de ciudad", next: "Cierra un mandato de gobernación." },
  { id: "gobernador", title: "Gobernador", next: "Cierra un mandato de Presidencia." },
  { id: "presidente", title: "Presidente", next: "La carrera de cargos llegó al último peldaño." },
];

const UNLOCK_LABEL: Record<string, string> = {
  secop: "SECOP abierto desde el primer trimestre",
  pot: "POT y catastro listos para obras de suelo",
  regalias: "Regalías visibles para cofinanciar",
  congreso: "Agenda de Congreso abierta",
};

function blank(): CarreraState {
  return { rank: "concejal", unlocks: [], bestScore: 0, mandates: 0 };
}

export function readCarrera(): CarreraState {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return blank();
    const parsed = JSON.parse(raw) as CarreraState;
    const rank = LADDER.some((item) => item.id === parsed.rank) ? parsed.rank : "concejal";
    return {
      rank,
      unlocks: Array.isArray(parsed.unlocks) ? parsed.unlocks : [],
      bestScore: parsed.bestScore || 0,
      mandates: parsed.mandates || 0,
    };
  } catch {
    return blank();
  }
}

function write(state: CarreraState) {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* la carrera queda en este navegador */
  }
}

function rankIndex(id: CarreraId) {
  return LADDER.findIndex((item) => item.id === id);
}

export function carreraTitle(id: CarreraId) {
  return LADDER.find((item) => item.id === id)?.title ?? "Edil o concejal";
}

export function reachedRank(territory: Territory): CarreraId {
  if (territory.kind === "nacion") return "presidente";
  if (territory.kind === "departamento") return "gobernador";
  const pop = territory.facts.population.value ?? 0;
  const category = territory.facts.ley617?.categoria ?? "";
  if (pop >= 100_000 || /especial|primera|segunda/i.test(category)) return "ciudad";
  return "pueblo";
}

export function recordCarrera(territory: Territory, game: GameState): CarreraState {
  const current = readCarrera();
  if (game.phase !== "fin") return current;
  const reached = reachedRank(territory);
  const rank = rankIndex(reached) > rankIndex(current.rank) ? reached : current.rank;
  const unlocks = new Set(current.unlocks);
  unlocks.add("secop");
  if (territory.kind === "municipio") unlocks.add("pot");
  if (territory.kind === "departamento" || territory.kind === "nacion") unlocks.add("regalias");
  if (territory.kind === "nacion") unlocks.add("congreso");
  const score = mandateScore(game).total;
  const next = {
    rank,
    unlocks: [...unlocks],
    bestScore: Math.max(current.bestScore, score),
    mandates: current.mandates + 1,
  };
  write(next);
  return next;
}

export function applyCarreraStart(game: GameState): GameState {
  const carrera = readCarrera();
  const reforms = new Set(game.reforms);
  if (carrera.unlocks.includes("secop")) reforms.add("secop");
  if (carrera.unlocks.includes("pot")) {
    reforms.add("catastro");
    reforms.add("pot");
  }
  game.reforms = [...reforms];
  game.carreraUnlocks = [...carrera.unlocks];
  if (carrera.unlocks.length) {
    game.log.unshift(`Carrera: ${carrera.unlocks.map((id) => UNLOCK_LABEL[id] ?? id).join(". ")}.`);
  }
  return game;
}

export function openCongresoAgenda(game: GameState): GameState {
  const next = structuredClone(game);
  if (!(next.carreraUnlocks ?? []).includes("congreso")) {
    next.log.unshift("La agenda de Congreso se abre al cerrar un mandato de Presidencia.");
    return next;
  }
  if (next.congresoAgenda) {
    next.log.unshift("La agenda de Congreso de este mandato ya quedó radicada.");
    return next;
  }
  next.congresoAgenda = true;
  next.relations.concejo = Math.min(100, (next.relations.concejo ?? 50) + 6);
  next.indicators.confianza = Math.min(100, next.indicators.confianza + 3);
  next.log.unshift("Agenda de Congreso radicada. Es un desbloqueo de carrera: la corporación recibe una agenda corta. No es una ley nueva.");
  return next;
}

export function carreraProgress(territory?: Territory | null) {
  const carrera = readCarrera();
  const current = LADDER[rankIndex(carrera.rank)] ?? LADDER[0];
  const next = LADDER[rankIndex(carrera.rank) + 1] ?? null;
  const pending = ["secop", "pot", "regalias", "congreso"].filter((id) => !carrera.unlocks.includes(id));
  return {
    carrera,
    title: current.title,
    nextTitle: next?.title ?? null,
    nextHint: current.next,
    unlocks: carrera.unlocks.map((id) => UNLOCK_LABEL[id] ?? id),
    pending: pending.map((id) => UNLOCK_LABEL[id] ?? id),
    here: territory ? reachedRank(territory) : carrera.rank,
  };
}
