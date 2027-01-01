import { seedFromCode } from "./engine";

export interface DailyCrisis {
  id: string;
  title: string;
  story: string;
  choices: { id: string; icon: string; label: string; good: boolean; result: string }[];
}

export const DAILY_CRISES: DailyCrisis[] = [
  {
    id: "agua",
    title: "Se cortó el agua en la vereda",
    story: "La comunidad espera carrotanques. Hay poca plata y el día se acaba.",
    choices: [
      { id: "tanque", icon: "🚰", label: "Mandar carrotanques hoy y pedir ayuda", good: true, result: "Llegó agua. La gente respira y la cuenta queda clara." },
      { id: "esperar", icon: "⏳", label: "Pedir que esperen hasta el otro mes", good: false, result: "La espera enoja. El problema sigue ahí mañana." },
      { id: "foto", icon: "📷", label: "Publicar una foto y no mover carrotanques", good: false, result: "La foto no llena los tanques. La confianza baja." },
    ],
  },
  {
    id: "parque",
    title: "El parque está cerrado y oscuro",
    story: "Los juegos están rotos. Niños y abuelos piden un parque seguro.",
    choices: [
      { id: "arreglar", icon: "🌳", label: "Arreglar luces y juegos con la cuadrilla", good: true, result: "El parque vuelve a abrir. Se nota en la plaza." },
      { id: "cerrar", icon: "🔒", label: "Dejar el parque cerrado", good: false, result: "La gente pierde el lugar de encuentro." },
      { id: "promesa", icon: "📣", label: "Prometer una obra grande sin fecha", good: false, result: "La promesa sin fecha no arregla el columpio." },
    ],
  },
  {
    id: "lluvia",
    title: "La quebrada creció junto al puente",
    story: "Hay lluvia fuerte. La ambulancia y el bus escolar necesitan un paso seguro.",
    choices: [
      { id: "paso", icon: "🚑", label: "Cerrar el paso bajo y abrir la vía alta", good: true, result: "La ambulancia pasa. Nadie cruza el agua." },
      { id: "seguir", icon: "🚗", label: "Dejar pasar carros como si nada", good: false, result: "El agua sube y el paso se vuelve peligroso." },
      { id: "rumor", icon: "💬", label: "Decir que no pasa nada", good: false, result: "El rumor tranquiliza un rato y luego asusta más." },
    ],
  },
  {
    id: "escuela",
    title: "El techo de la escuela gotea",
    story: "Si llueve, los niños no pueden dar clase en ese salón.",
    choices: [
      { id: "techo", icon: "🏫", label: "Tapar el techo y abrir otro salón mientras tanto", good: true, result: "La clase sigue. El arreglo queda anotado." },
      { id: "lluvia", icon: "🌧️", label: "Esperar a que escampe", good: false, result: "La clase se moja otra vez." },
      { id: "culpa", icon: "👉", label: "Echarle la culpa al rector", good: false, result: "Buscar culpable no seca el salón." },
    ],
  },
];

export function todayKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function dailySeed(day = todayKey()) {
  return seedFromCode(`DIARIO-${day}`);
}

export function dailyCrisis(day = todayKey()) {
  return DAILY_CRISES[dailySeed(day) % DAILY_CRISES.length];
}

export function dailyRound(day: string, step: number) {
  const start = dailySeed(day) % DAILY_CRISES.length;
  return DAILY_CRISES[(start + step) % DAILY_CRISES.length];
}

export function dailyShare(day: string, picks: { good: boolean }[], score: number) {
  const marks = picks.map((item) => (item.good ? "🟩" : "⬛")).join("");
  return [
    `Polítika · reto del ${day}`,
    marks || "⬜",
    `Puntaje ${score}`,
    "Mismo reto para todo el país. Sin cuenta y sin datos personales.",
  ].join("\n");
}
