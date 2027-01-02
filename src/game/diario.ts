import { todayKey } from "./daily";
import { touchRacha, type RachaState } from "./racha";

const KEY = "politika-diario-v1";

export interface DiarioState {
  day: string;
  done: boolean;
  score: number;
  claimed: boolean;
  spent: boolean;
  tasks: string[];
}

function empty(day = todayKey()): DiarioState {
  return { day, done: false, score: 0, claimed: false, spent: false, tasks: [] };
}

export function readDiario(day = todayKey()): DiarioState {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return empty(day);
    const parsed = JSON.parse(raw) as DiarioState;
    if (parsed.day !== day) return empty(day);
    return {
      day,
      done: Boolean(parsed.done),
      score: parsed.score || 0,
      claimed: Boolean(parsed.claimed),
      spent: Boolean(parsed.spent),
      tasks: Array.isArray(parsed.tasks) ? parsed.tasks.slice(0, 3) : [],
    };
  } catch {
    return empty(day);
  }
}

function write(state: DiarioState) {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* el reto diario queda en este navegador */
  }
}

export function markDiarioTask(task: string, day = todayKey()): DiarioState {
  const current = readDiario(day);
  if (!current.tasks.includes(task)) current.tasks = [...current.tasks, task].slice(0, 3);
  write(current);
  return current;
}

export function finishDiario(score: number, day = todayKey()): { diario: DiarioState; racha: RachaState } {
  const current = readDiario(day);
  current.done = true;
  current.score = score;
  if (!current.tasks.includes("reto")) current.tasks = [...current.tasks, "reto"].slice(0, 3);
  write(current);
  return { diario: current, racha: touchRacha() };
}

export function reopenDiario(day = todayKey()): DiarioState {
  const current = readDiario(day);
  current.done = false;
  current.score = 0;
  write(current);
  return current;
}

export function claimDiario(day = todayKey()): DiarioState {
  const current = readDiario(day);
  if (!current.done) return current;
  current.claimed = true;
  if (!current.tasks.includes("premio")) current.tasks = [...current.tasks, "premio"].slice(0, 3);
  write(current);
  return current;
}

export function diarioRewardReady(day = todayKey()) {
  const current = readDiario(day);
  return current.claimed && !current.spent;
}

/** El premio se gasta en el mandato de hoy: una decisión más de capital político. */
export function spendDiarioReward<T extends { politicalCapital?: number; log: string[] }>(state: T, day = todayKey()): T {
  if (!diarioRewardReady(day)) return state;
  const current = readDiario(day);
  current.spent = true;
  write(current);
  state.politicalCapital = (state.politicalCapital ?? 4) + 1;
  state.log.unshift("Premio del reto diario: +1 Capital Político para gastar en este mandato.");
  return state;
}

export const DIARIO_TASKS = [
  { id: "reto", title: "Resolver el reto de hoy", detail: "Tres decisiones de política pública. Cada una enseña el costo de esperar, prometer o actuar." },
  { id: "caja", title: "Leer de dónde sale la plata", detail: "En el cierre, impuestos, transferencias, regalías y logros se separan de obras, nómina, deuda y crisis." },
  { id: "mapa", title: "Mirar el mapa después de decidir", detail: "Una obra o una audiencia tiene que verse en el territorio, no solo en el marcador." },
] as const;
