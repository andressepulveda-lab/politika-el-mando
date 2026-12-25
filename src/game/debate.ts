import { clamp } from "../format";
import type { DebateState, GameState, Territory } from "../types";
import { pushFeed } from "./drama";
import { riskCount } from "./score";

export const DEBATE_REPLIES = [
  { id: "cifras", label: "Mostrar cifras y auditoría abierta", mood: 10, approval: 2, capital: 0 },
  { id: "pacto", label: "Pactar con independientes", mood: 14, approval: 1, capital: -1 },
  { id: "redes", label: "Contraatacar en redes", mood: -8, approval: 3, capital: 0 },
  { id: "destituir", label: "Destituir funcionario responsable", mood: 4, approval: -1, capital: 0 },
] as const;

export function maybeStartDebate(state: GameState, t: Territory) {
  if (state.debate?.active) return;
  if (state.phase === "voto" || state.phase === "cabildo" || state.phase === "periodico" || state.phase === "fin") return;
  const year = Math.ceil(state.quarter / 4);
  if ((state.lastDebateYear ?? 0) === year) return;
  const delayed = state.projects.some((project) => project.stage === "obra" && project.progress < 40 && project.quartersLeft <= 1);
  const directa = state.projects.some((project) => project.method === "directa");
  const service = Boolean(state.utilities?.protest || (state.utilities?.sspd && state.utilities.sspd !== "estable"));
  const risky = riskCount(state) >= 2 || service || delayed || directa;
  const yearQuarter = ((state.quarter - 1) % 4) + 1;
  const surprise = yearQuarter === 2 || (yearQuarter > 2 && (state.debatesHeld ?? 0) === 0);
  if (!risky && !surprise) return;
  state.debate = makeDebate(state, t, risky);
  state.debatesHeld = (state.debatesHeld ?? 0) + 1;
  state.lastDebateYear = year;
  state.log.unshift(`Debate de control político en vivo en ${t.name}: ${state.debate.reason}`);
}

function makeDebate(state: GameState, t: Territory, risky: boolean): DebateState {
  const role = t.kind === "nacion" ? "Senador citante" : t.kind === "departamento" ? "Diputado citante" : "Concejal citante";
  const reason = state.utilities?.protest
    ? "la protesta por tarifas"
    : state.utilities?.sspd && state.utilities.sspd !== "estable"
      ? "la alerta de la Superservicios"
      : state.projects.some((project) => project.method === "directa")
        ? "un contrato directo en SECOP"
        : state.projects.some((project) => project.stage === "elefante" || (project.stage === "obra" && project.progress < 40))
          ? "una obra atrasada"
          : risky
            ? "los riesgos acumulados del despacho"
            : "el balance del trimestre";
  return {
    active: true,
    round: 1,
    reason,
    citerName: t.kind === "nacion" ? "Senadora de oposición" : t.kind === "departamento" ? "Diputado de oposición" : "Concejal de oposición",
    citerRole: role,
    line: `Mandatario, ${reason} ya no ${reason.startsWith("los ") || reason.startsWith("las ") ? "caben" : "cabe"} en un comunicado. ${t.kind === "nacion" ? "El Congreso" : t.kind === "departamento" ? "La Asamblea" : "El Concejo"} quiere cifras, no aplausos de pasillo.`,
    independentMood: 48,
    answers: [],
    result: null,
  };
}

export function answerDebate(state: GameState, t: Territory, replyId: string): GameState {
  const next = structuredClone(state);
  const debate = next.debate;
  if (!debate?.active || debate.result) return next;
  const reply = DEBATE_REPLIES.find((item) => item.id === replyId);
  if (!reply) return next;
  debate.answers.push(reply.label);
  debate.independentMood = clamp(debate.independentMood + reply.mood);
  next.indicators.aprobacion = clamp(next.indicators.aprobacion + reply.approval);
  next.politicalCapital = Math.max(0, (next.politicalCapital ?? 4) + reply.capital);
  if (reply.id === "cifras") next.indicators.transparencia = clamp(next.indicators.transparencia + 3);
  if (reply.id === "destituir") next.indicators.confianza = clamp(next.indicators.confianza - 1);
  if (reply.id === "pacto") next.relations.concejo = clamp((next.relations.concejo ?? 50) + 4);
  pushFeed(next, {
    outlet: "Debate en vivo",
    handle: "@hemiciclo",
    text: `${debate.citerRole} aprieta por ${debate.reason}. El despacho responde: ${reply.label}. Los independientes quedan en ${Math.round(debate.independentMood)}.`,
    tone: reply.mood >= 0 ? "debate" : "reclamo",
  });
  next.log.unshift(`Debate ronda ${debate.round}: ${reply.label}.`);
  if (debate.round < 2) {
    debate.round = 2;
    debate.line = debate.independentMood >= 55
      ? "Los independientes asienten. Todavía falta la segunda respuesta y la barra está mirando."
      : "La barra murmura. Si la segunda respuesta no convence, esto termina en moción.";
    return next;
  }
  debate.active = false;
  debate.line = debate.independentMood >= 58
    ? "Debate superado. La corporación cierra el control político."
    : debate.independentMood >= 42
      ? "El debate dejó desgaste. La oposición se queda con el titular."
      : "El debate se fue de las manos y ya se habla de moción.";
  if (debate.independentMood >= 58) {
    debate.result = "superado";
    next.politicalCapital = (next.politicalCapital ?? 0) + 2;
    next.indicators.aprobacion = clamp(next.indicators.aprobacion + 3);
    next.log.unshift("Debate superado · +2 Capital Político.");
  } else if (debate.independentMood >= 42) {
    debate.result = "desgaste";
    next.indicators.aprobacion = clamp(next.indicators.aprobacion - 3);
    next.indicators.confianza = clamp(next.indicators.confianza - 2);
    next.log.unshift("El debate dejó desgaste: la oposición ya tiene el titular.");
  } else {
    debate.result = "censura";
    next.indicators.aprobacion = clamp(next.indicators.aprobacion - 6);
    next.indicators.confianza = clamp(next.indicators.confianza - 4);
    next.mood = "tension";
    next.log.unshift("Moción de censura en el ambiente: el debate se fue de las manos.");
  }
  pushFeed(next, {
    outlet: "Cierre del debate",
    handle: "@curules",
    text: debate.result === "superado"
      ? `En ${t.name} el despacho salió fortalecido del control político.`
      : debate.result === "desgaste"
        ? `En ${t.name} el debate no tumbó al mandatario, pero sí le bajó el tono.`
        : `En ${t.name} ya hablan de moción y de un gobierno en desgaste.`,
    tone: debate.result === "superado" ? "aplauso" : "reclamo",
  });
  return next;
}
