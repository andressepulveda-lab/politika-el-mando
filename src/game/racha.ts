const KEY = "politika-racha-v1";

export interface RachaState {
  last: string;
  days: number;
  best: number;
}

function todayKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function dayNumber(key: string) {
  const [y, m, d] = key.split("-").map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / 86_400_000);
}

export function readRacha(): RachaState {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { last: "", days: 0, best: 0 };
    const parsed = JSON.parse(raw) as RachaState;
    return { last: parsed.last || "", days: parsed.days || 0, best: parsed.best || 0 };
  } catch {
    return { last: "", days: 0, best: 0 };
  }
}

/** Racha suave: un día sin jugar no la rompe. Dos días seguidos sin jugar la dejan en 1. */
export function touchRacha(date = new Date()): RachaState {
  const today = todayKey(date);
  const current = readRacha();
  if (current.last === today) return current;
  const gap = current.last ? dayNumber(today) - dayNumber(current.last) : 99;
  const days = !current.last || gap <= 0 ? 1 : gap <= 2 ? current.days + 1 : 1;
  const next = { last: today, days, best: Math.max(current.best, days) };
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* la racha es local */
  }
  return next;
}
