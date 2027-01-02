import { clamp } from "../format";
import type { CivicPromise, GameState, StreetPost, Territory } from "../types";
import { MEDALS } from "./content";
import { fiscalOver } from "./fiscal";

const VIRAL: Record<Territory["kind"], string[]> = {
  municipio: [
    "Le celebraron el cumpleaños a un hueco en la carrera 4ª. Hubo torta, velitas y un trancón de aplausos irónicos.",
    "En la galería preguntan si el mercado campesino de este sábado tiene techo o solo promesa.",
    "Un video del aguacero en la plaza ya va en tres estados de WhatsApp y nadie sabe si es de este año.",
    "La emisora del pueblo abrió micrófono: una señora pregunta por la ruta escolar y otra por el alumbrado del puente.",
    "En el grupo de la JAC circula la foto de un andén roto. El pie de foto dice: “esto no sale en el informe de gestión”.",
    "Un domiciliario grabó el trancón de la salida al hospital. El comentario más visto: “¿y la vía, alcaldía?”.",
  ],
  departamento: [
    "En una emisora de provincia preguntan si la vía secundaria llega antes de la cosecha o después del discurso.",
    "Un video del hospital de segundo nivel sin camillas ya recorre los grupos de alcaldes.",
    "Los personeros municipales preguntan cuándo llega la asistencia técnica del POT, no solo la visita protocolaria.",
    "En el peaje comentan que la gobernación prometió regalías para el acueducto y todavía no hay acta.",
    "Un diputado subió un live desde la Asamblea: “queremos el mapa de cofinanciación, no el boletín”.",
    "La red de veedurías departamentales publicó el ranking de municipios con el instrumento de ordenamiento vencido.",
  ],
  nacion: [
    "En un puerto fronterizo preguntan si la ronda comercial abre cupos o solo comunicados de Cancillería.",
    "Un hilo en redes compara el trámite del PGN con el calendario del Congreso: 20 de julio y 20 de octubre.",
    "Gobernadores de tres regiones piden cita en Casa de Nariño por cofinanciación de hospitales.",
    "La reforma tributaria volvió a la agenda. Un columnista pregunta quién paga y quién solo opina.",
    "En la frontera el comercio informal grabó el paso cerrado. El video ya está en las mesas de gremios.",
    "Un senador citó a control político por el déficit. La pregunta del día: ¿la regla fiscal aguanta el trimestre?",
  ],
};

const OPENERS: Record<Territory["kind"], string[]> = {
  municipio: [
    "En {name} ya prendieron el radio: la plaza quiere saber si este trimestre hay obra, agua o solo reunión.",
    "Los vecinos de {name} abrieron el grupo del barrio con una sola pregunta: ¿qué se va a notar en la calle?",
    "En la emisora de {name} el locutor pidió cifras de caja y de vías, no un saludo institucional.",
    "La JAC de {name} mandó audio: “si el despacho no baja a la vereda, la vereda sube al despacho”.",
  ],
  departamento: [
    "En {name} los alcaldes ya están en el chat: quieren saber qué municipio recibe cofinanciación este trimestre.",
    "La Asamblea de {name} abrió la semana preguntando por vías secundarias y por los POT vencidos.",
    "En la gobernación de {name} la sala de prensa pregunta si las regalías se ven en hospitales o solo en el tablero.",
    "Los personeros de {name} piden asistencia técnica, no una circular más sobre ordenamiento.",
  ],
  nacion: [
    "En Bogotá y en las regiones preguntan si la Presidencia mueve el PGN, la frontera o solo la agenda del día.",
    "Casa de Nariño amanece con tres carpetas: Congreso, gobernadores y Cancillería.",
    "Los titulares nacionales preguntan por el déficit, el comercio exterior y el pacto con las regiones.",
    "En las redes de la Presidencia el reclamo no es local: piden una decisión de Estado, no un parte de prensa.",
  ],
};

export function ensureDrama(state: GameState, t: Territory) {
  state.feed ??= [];
  state.promises ??= [];
  state.medals ??= [];
  state.medalFlash ??= null;
  state.inauguration ??= null;
  state.quarterFlags ??= { audiences: 0, mandated: false, licensed: false, mediaDatos: false };
  state.challengeMode ??= "estandar";
  state.streak ??= 0;
  state.mandateStats ??= { clean617: 0, calmTariff: 0, votesWon: 0, audienceFullQuarters: 0 };
  if (!state.challenge) state.challenge = makeChallenge(state);
  void t;
}

function pickLine(state: GameState, lines: string[]) {
  const index = Math.abs((state.rng + state.quarter * 17 + state.seed) % lines.length);
  return lines[index] ?? lines[0];
}

export function seedFeed(state: GameState, t: Territory) {
  const opener = pickLine(state, OPENERS[t.kind]).replace("{name}", t.name);
  pushFeed(state, {
    outlet: t.kind === "nacion" ? "Radio nacional" : t.kind === "departamento" ? "Radio regional" : "Radio comunitaria",
    handle: `@lacalle${t.id}`,
    text: opener,
    tone: "debate",
  });
  pushFeed(state, {
    outlet: t.kind === "nacion" ? "Redes nacionales" : "Plaza pública",
    handle: "@vecinos",
    text: pickLine(state, VIRAL[t.kind]),
    tone: "viral",
  });
  pushFeed(state, {
    outlet: "Red local",
    handle: t.kind === "nacion" ? "@congresoaldia" : t.kind === "departamento" ? `@${fold(t.name)}gobierna` : `@${fold(t.name)}aldia`,
    text: state.crisis ?? `${chamberWatch(t)} mira la caja, las obras y el humor de la calle.`,
    tone: state.crisis ? "reclamo" : "debate",
  });
}

export function pushFeed(state: GameState, post: Omit<StreetPost, "id" | "quarter">) {
  state.feed ??= [];
  state.feed.unshift({
    ...post,
    id: `${state.quarter}-${state.feed.length}-${post.handle}-${state.feed.length + (state.rng % 97)}`,
    quarter: state.quarter,
  });
  state.feed = state.feed.slice(0, 8);
}

export function reactToAction(state: GameState, t: Territory, kind: "audiencia" | "tarifa" | "obra" | "policia" | "reforma" | "voto" | "cierre" | "medios" | "gabinete") {
  ensureDrama(state, t);
  if (kind === "tarifa") {
    const up = (state.utilities?.tariffPct ?? 0) > 0;
    pushFeed(state, {
      outlet: "Radio comunitaria",
      handle: "@ollaexpress",
      text: up
        ? `Subieron la tarifa en ${t.name} y en el grupo del barrio ya hay memes: "el recibo llegó con escolta".`
        : `Bajaron o congelaron la tarifa en ${t.name}. Unos aplauden y otros preguntan quién paga el hueco del fondo.`,
      tone: up ? "reclamo" : "debate",
    });
    return;
  }
  if (kind === "obra") {
    const work = state.projects[state.projects.length - 1];
    pushFeed(state, {
      outlet: "Red local",
      handle: "@obrasalaire",
      text: work
        ? `Arrancó ${work.name} en ${t.name}. Ya hay foto de la valla y el primer "¿y eso para cuándo?".`
        : `El despacho dejó la obra para después. En la plaza preguntan si el trimestre se fue en reuniones.`,
      tone: work ? "aplauso" : "debate",
    });
    return;
  }
  if (kind === "policia") {
    pushFeed(state, {
      outlet: "Debate local",
      handle: "@esquina",
      text: `Reforzaron presencia policial en ${t.name}. Unos sienten más tranquilidad; otros piden prevención y no solo patrulla.`,
      tone: "debate",
    });
    return;
  }
  if (kind === "reforma") {
    pushFeed(state, {
      outlet: "Titular cruzado",
      handle: "@hemiciclo",
      text: `La reforma entró al tablero de ${t.name}. La coalición habla de orden; la oposición pide que no se quede en el papel.`,
      tone: "debate",
    });
    return;
  }
  if (kind === "voto") {
    pushFeed(state, {
      outlet: t.kind === "nacion" ? "Cabina del Congreso" : t.kind === "departamento" ? "Cabina de la Asamblea" : "Cabina del concejo",
      handle: "@curules",
      text: state.vote?.passed
        ? `Aprobaron ${state.vote.title} en ${t.name}. En la barra hubo aplauso corto y cara de "ahora sí, a ejecutar".`
        : `Se cayó ${state.vote?.title ?? "el proyecto"} en ${t.name}. La oposición ya tiene frase para la emisora.`,
      tone: state.vote?.passed ? "aplauso" : "reclamo",
    });
    return;
  }
  if (kind === "medios") {
    pushFeed(state, {
      outlet: "Periodista local",
      handle: "@microfono",
      text: `La rueda de prensa de ${t.name} dejó una frase para el noticiero: la calle quiere cifras, no solo el comunicado.`,
      tone: "debate",
    });
    return;
  }
  if (kind === "gabinete") {
    pushFeed(state, {
      outlet: "Pasillo de la alcaldía",
      handle: "@despacho",
      text: `Movieron una secretaría en ${t.name}. El equipo dice que ahora sí hay prioridad; la oposición pregunta por el costo.`,
      tone: "debate",
    });
    return;
  }
  if (kind === "cierre") {
    pushFeed(state, {
      outlet: "Cierre del trimestre",
      handle: "@bitacora",
      text: `${t.name} cierra el trimestre con aprobación ${Math.round(state.indicators.aprobacion)}%. La calle ya está armando el resumen.`,
      tone: state.indicators.aprobacion >= 55 ? "aplauso" : "debate",
    });
    return;
  }
  pushFeed(state, {
    outlet: "Audiencia",
    handle: "@antesala",
    text: `Salió una audiencia del despacho de ${t.name}. En la antesala ya se comenta quién quedó contento y quién quedó cobrando.`,
    tone: "debate",
  });
}

export function rememberPromise(state: GameState, character: string, kind: CivicPromise["kind"], text: string) {
  state.promises ??= [];
  if (state.promises.some((item) => item.kind === kind && !item.kept && !item.broken)) return;
  state.promises.push({
    id: `${kind}-${state.quarter}`,
    character,
    text,
    kind,
    dueQuarter: state.quarter + 2,
    kept: false,
    broken: false,
    collected: false,
  });
}

function promiseKept(state: GameState, promise: CivicPromise) {
  if (promise.kind === "placa") return state.projects.some((project) => project.kind === "placa") || state.indicators.vias >= 62;
  if (promise.kind === "obra") return state.projects.length > 0;
  if (promise.kind === "cabildo") return Boolean(state.cabildoPick) || state.quarter % 4 === 0;
  if (promise.kind === "prensa") return state.indicators.transparencia >= 58 || state.mediaAnswered;
  if (promise.kind === "tramite") return state.indicators.empleo >= 52 || state.reforms.includes("catastro");
  return false;
}

export function settlePromises(state: GameState, t: Territory) {
  ensureDrama(state, t);
  for (const promise of state.promises ?? []) {
    if (promise.kept || promise.broken) continue;
    if (promiseKept(state, promise)) {
      promise.kept = true;
      pushFeed(state, {
        outlet: "Cobro cumplido",
        handle: "@palabra",
        text: `En ${t.name} reconocen que la promesa sí se movió: ${promise.text}`,
        tone: "aplauso",
      });
    } else if (state.quarter >= promise.dueQuarter) {
      promise.broken = true;
      state.indicators.aprobacion = clamp(state.indicators.aprobacion - 4);
      state.indicators.confianza = clamp(state.indicators.confianza - 3);
      state.relations[promise.character] = clamp((state.relations[promise.character] ?? 50) - 12);
      pushFeed(state, {
        outlet: "Cobro en plaza",
        handle: "@promesa",
        text: `Pasaron dos trimestres y en ${t.name} volvieron a preguntar por la promesa: ${promise.text}`,
        tone: "reclamo",
      });
    }
  }
}

export function collectionAudience(state: GameState) {
  return (state.promises ?? []).find((promise) => promise.broken && !promise.collected) ?? null;
}

export function makeChallenge(state: GameState) {
  const slot = (state.quarter - 1) % 4;
  const fiscal = state.kind === "nacion" ? "la regla fiscal" : "la Ley 617";
  if (slot === 0) {
    return {
      id: "audiencias-617",
      title: "Reto del trimestre",
      detail: `Atiende las dos audiencias y cierra dentro de ${fiscal}.`,
      progress: 0,
      done: false,
      claimed: false,
      reward: "+2 Capital Político y +4% Aprobación",
    };
  }
  if (slot === 1) {
    return {
      id: "obra-limpia",
      title: "Reto del trimestre",
      detail: `Licita 1 obra sin romper ${state.kind === "nacion" ? "la regla fiscal" : "la Ley 617"}.`,
      progress: 0,
      done: false,
      claimed: false,
      reward: "+5% Aprobación",
    };
  }
  if (slot === 2) {
    return {
      id: "datos",
      title: "Reto del trimestre",
      detail: "Responde a la prensa con datos abiertos.",
      progress: 0,
      done: false,
      claimed: false,
      reward: "+3% Confianza y +2 Transparencia",
    };
  }
  return {
    id: "sin-rojos",
    title: "Reto del trimestre",
    detail: `Cierra el trimestre sin protesta tarifaria y dentro de ${state.kind === "nacion" ? "la regla fiscal" : "la Ley 617"}.`,
    progress: 0,
    done: false,
    claimed: false,
    reward: "+2 Capital Político y +3% Aprobación",
  };
}

export function refreshChallenge(state: GameState) {
  const challenge = state.challenge ?? makeChallenge(state);
  state.challenge = challenge;
  if (challenge.claimed) return;
  const flags = state.quarterFlags ?? { audiences: 0, mandated: false, licensed: false, mediaDatos: false };
  const onRule = !fiscalOver(state);
  if (challenge.id === "audiencias-617") {
    const heard = Math.min(2, flags.audiences);
    challenge.progress = Math.round((heard / 2) * 70 + (onRule ? 30 : 0));
    challenge.done = heard >= 2 && onRule;
  } else if (challenge.id === "obra-limpia") {
    challenge.progress = (flags.licensed ? 70 : 0) + (onRule ? 30 : 0);
    challenge.done = flags.licensed && onRule;
  } else if (challenge.id === "datos") {
    challenge.progress = flags.mediaDatos ? 100 : 0;
    challenge.done = flags.mediaDatos;
  } else {
    const calm = !state.utilities?.protest;
    challenge.progress = (calm ? 50 : 0) + (onRule ? 50 : 0);
    challenge.done = calm && onRule;
  }
}

export function claimChallenge(state: GameState) {
  refreshChallenge(state);
  const challenge = state.challenge;
  if (!challenge || !challenge.done || challenge.claimed) return;
  challenge.claimed = true;
  if (challenge.id === "audiencias-617" || challenge.id === "sin-rojos") {
    state.politicalCapital = (state.politicalCapital ?? 0) + 2;
    state.indicators.aprobacion = clamp(state.indicators.aprobacion + (challenge.id === "audiencias-617" ? 4 : 3));
  } else if (challenge.id === "obra-limpia") {
    state.indicators.aprobacion = clamp(state.indicators.aprobacion + 5);
  } else {
    state.indicators.confianza = clamp(state.indicators.confianza + 3);
    state.indicators.transparencia = clamp(state.indicators.transparencia + 2);
  }
  state.log.unshift(`Reto cumplido: ${challenge.detail} ${challenge.reward}.`);
}

export function unlockMedal(state: GameState, id: string) {
  state.medals ??= [];
  if (state.medals.includes(id)) return;
  if (!MEDALS.some((medal) => medal.id === id)) return;
  state.medals.push(id);
  state.medalFlash = id;
  const prize = Math.round(state.annualIncome * 0.003);
  state.treasury += prize;
  state.quarterLogros = (state.quarterLogros ?? 0) + prize;
  state.log.unshift(`Logro de juego: la medalla suma ${prize.toLocaleString("es-CO")} pesos a la caja. No es un giro oficial.`);
}

export function recordQuarterStats(state: GameState) {
  const stats = state.mandateStats ?? { clean617: 0, calmTariff: 0, votesWon: 0, audienceFullQuarters: 0 };
  state.mandateStats = stats;
  const onRule = !fiscalOver(state);
  if (onRule) stats.clean617 += 1;
  if (!state.utilities?.protest) stats.calmTariff += 1;
  else stats.calmTariff = 0;
  if ((state.quarterFlags?.audiences ?? 0) >= 2) stats.audienceFullQuarters += 1;

  const clean = onRule && state.indicators.aprobacion >= 55;
  state.streak = clean ? (state.streak ?? 0) + 1 : 0;
}

export function streakBonus(state: GameState) {
  return (state.streak ?? 0) >= 2 && (state.streak ?? 0) % 2 === 0 ? 1 : 0;
}

export function judgeMedals(state: GameState, t: Territory) {
  const stats = state.mandateStats ?? { clean617: 0, calmTariff: 0, votesWon: 0, audienceFullQuarters: 0 };
  const finished = state.projects.filter((project) => project.stage === "terminada").length;
  const elephants = state.projects.some((project) => project.stage === "elefante");
  if (state.projects.some((project) => project.stage === "terminada")) unlockMedal(state, "obra");
  if (state.quarter >= 4 && state.quarter % 4 === 0) unlockMedal(state, "primerano");
  if (state.quarter >= 4 && stats.audienceFullQuarters >= 4) unlockMedal(state, "audiencias");
  if (state.quarter >= 8 && stats.clean617 >= 8) unlockMedal(state, "ley617dos");
  if (stats.votesWon >= 3) unlockMedal(state, "hemiciclo");
  if (state.quarter >= 5 && stats.calmTariff >= 4) unlockMedal(state, "tarifas");
  if (state.quarter >= 5 && finished >= 2 && !elephants) unlockMedal(state, "elefantes");
  if (state.potReview?.status === "aprobado") unlockMedal(state, "arquitecto");
  if (state.quarter >= (state.mandateSpan === 4 ? 4 : 16)) {
    unlockMedal(state, "mandatario4x4");
    if (state.indicators.aprobacion >= 75) unlockMedal(state, "historico");
    if (stats.clean617 >= 16) unlockMedal(state, "ley617oro");
  }
  void t;
}

function chamberWatch(t: Territory) {
  if (t.kind === "nacion") return "El Congreso de la República";
  if (t.kind === "departamento") return `La Asamblea Departamental de ${t.name}`;
  return `El concejo de ${t.name}`;
}

function fold(value: string) {
  return value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, "");
}
