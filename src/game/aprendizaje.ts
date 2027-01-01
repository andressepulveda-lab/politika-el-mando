const KEY = "politika-aprendizaje-v1";

export interface QuizQuestion {
  id: string;
  prompt: string;
  options: string[];
  answer: number;
  why: string;
}

export const QUIZ: QuizQuestion[] = [
  {
    id: "periodo",
    prompt: "¿Cuánto dura el periodo de un alcalde en Colombia?",
    options: ["2 años", "4 años", "6 años"],
    answer: 1,
    why: "Alcaldes, gobernadores y presidente se eligen para un periodo de 4 años.",
  },
  {
    id: "reeleccion",
    prompt: "¿Un alcalde puede reelegirse de inmediato para el periodo siguiente?",
    options: ["Sí, sin límite", "No: la reelección inmediata no está permitida", "Solo si el concejo lo aprueba"],
    answer: 1,
    why: "La Constitución no permite la reelección inmediata de alcaldes y gobernadores.",
  },
  {
    id: "aprobacion",
    prompt: "En este juego, ¿qué mira la aprobación?",
    options: ["Solo la caja de la alcaldía", "Qué tan contenta está la gente con el gobierno", "El número de decretos firmados"],
    answer: 1,
    why: "La aprobación resume si hogares, jóvenes, docentes y los demás grupos respaldan las decisiones.",
  },
  {
    id: "corrupcion",
    prompt: "Si una obra se adjudica por debajo de la mesa, ¿qué pasa a largo plazo?",
    options: ["Siempre sale más barata y nadie se entera", "Puede dar caja hoy y después cobra en confianza, control y obras quietas", "Sube la aprobación para siempre"],
    answer: 1,
    why: "En el juego la corrupción no paga a largo plazo: el atajo se vuelve elefante blanco, hallazgo o pérdida de confianza.",
  },
  {
    id: "ley617",
    prompt: "¿Para qué sirve la Ley 617 en una alcaldía o gobernación?",
    options: ["Para fijar el precio del predial", "Para poner un tope al gasto de funcionamiento sobre los ingresos corrientes", "Para elegir al personero"],
    answer: 1,
    why: "La Ley 617 limita cuánto del ingreso corriente de libre destinación puede irse en funcionamiento.",
  },
];

export interface AprendizajeState {
  before: number | null;
  after: number | null;
}

export function readAprendizaje(): AprendizajeState {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { before: null, after: null };
    return JSON.parse(raw) as AprendizajeState;
  } catch {
    return { before: null, after: null };
  }
}

export function saveAprendizaje(which: "before" | "after", score: number) {
  const current = readAprendizaje();
  const next = { ...current, [which]: score };
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* el aprendizaje se queda en este navegador */
  }
  return next;
}

export function scoreQuiz(answers: number[]) {
  return QUIZ.reduce((sum, question, index) => sum + (answers[index] === question.answer ? 1 : 0), 0);
}
