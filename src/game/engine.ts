import { clamp, cop } from "../format";
import type {
  Audience,
  ChallengeMode,
  ContractMethod,
  GameState,
  GroupId,
  IndicatorId,
  PlayMode,
  Project,
  ProjectKind,
  Territory,
  VoteState,
} from "../types";
import { CASES, CAPSULES, CHARACTERS, GROUPS, PROJECTS, REFORMS } from "./content";
import {
  claimChallenge,
  collectionAudience,
  ensureDrama,
  judgeMedals,
  makeChallenge,
  recordQuarterStats,
  streakBonus,
  reactToAction,
  refreshChallenge,
  rememberPromise,
  seedFeed,
  settlePromises,
} from "./drama";
import { createCabinet, manageEntidad, mandateSecretaria, tickCabinet } from "./cabinet";
import { accrueFonset, createSecurity, investSecurity, tickSecurity } from "./security";
import type { EntidadItem, SecretariaItem } from "./secretarias";
import { actUtilities, createUtilities, setUtilityPolicy, tickUtilities } from "./utilities";
import { answerDebate, maybeStartDebate } from "./debate";
import { challengeCodeFor } from "./score";
import { createLiving, ensureLiving, harvestLiving, settlePotVote, tickLiving } from "./living";
import type { SecurityDoctrine, SecurityPriority, UtilitiesState } from "../types";

function nextRng(state: GameState): number {
  let x = state.rng || 1;
  x ^= x << 13;
  x ^= x >>> 17;
  x ^= x << 5;
  state.rng = x >>> 0;
  return (state.rng % 10000) / 10000;
}

function pick<T>(state: GameState, items: T[]): T {
  return items[Math.floor(nextRng(state) * items.length) % items.length];
}

export function annualIncomeOf(t: Territory): number {
  if (t.kind === "nacion") return t.facts.pgn?.total ?? 546_975_198_920_436;
  return t.facts.oec?.ingresosTotales ?? 12_000_000_000;
}

export function icldOf(t: Territory): number {
  if (t.kind === "nacion") return t.facts.pgn?.total ?? annualIncomeOf(t);
  const certified = t.facts.ley617?.icld;
  if (certified && certified > 0) return certified;
  const oec = t.facts.oec;
  const own = (oec?.predial ?? 0) + (oec?.ica ?? 0) + (oec?.sobretasaGasolina ?? 0) + (oec?.cerveza ?? 0) + (oec?.licores ?? 0) + (oec?.vehiculos ?? 0);
  return own > 0 ? own : Math.round(annualIncomeOf(t) * 0.18);
}

export function operatingCapOf(t: Territory): number {
  if (t.kind === "nacion") return 100;
  return t.facts.ley617?.limiteFuncionamientoPct ?? (t.kind === "departamento" ? 70 : 80);
}

function baseIndicators(t: Territory): Record<IndicatorId, number> {
  const irca = t.facts.irca?.value ?? 25;
  const mdm = t.facts.mdm?.value ?? 55;
  const agua = clamp(100 - irca);
  const rural = (t.ruralShare ?? 0.35) * 100;
  return {
    agua,
    salud: clamp(mdm * 0.7 + 18),
    educacion: clamp(mdm * 0.72 + 16),
    vias: clamp(48 + (t.kind === "nacion" ? 10 : 0) - rural * 0.15),
    seguridad: clamp(t.pdet ? 38 : 58),
    empleo: clamp(42 + (1 - (t.ruralShare ?? 0.4)) * 25),
    ambiente: clamp(t.region === "amazonia" ? 62 : 50),
    finanzas: clamp(70 - Math.max(0, (t.facts.ley617?.gfSobreIcldPct ?? 60) - operatingCapOf(t))),
    transparencia: clamp(t.facts.secop ? 58 : 46),
    confianza: 52,
    equidad: clamp(70 - rural * 0.35),
    clima: 50,
    aprobacion: 50,
  };
}

function weights(t: Territory): Record<GroupId, number> {
  const rural = t.ruralShare ?? (t.kind === "nacion" ? 0.24 : 0.4);
  const w: Record<GroupId, number> = {
    campesinos: 8 + rural * 22,
    comerciantes: 12,
    transportadores: 8,
    docentes: 10,
    jovenes: 12,
    empresarios: 8 + (1 - rural) * 8,
    hogares: 14,
    ambientalistas: t.region === "amazonia" || t.region === "pacifico" ? 12 : 7,
    victimas: t.pdet ? 14 : 6,
  };
  const sum = Object.values(w).reduce((a, b) => a + b, 0);
  for (const g of GROUPS) w[g.id] = w[g.id] / sum;
  return w;
}

export function createGame(t: Territory, mode: PlayMode, seed: number, fast: boolean, challengeMode: ChallengeMode = "estandar", challengeCode?: string | null): GameState {
  const income = annualIncomeOf(t);
  const icld = icldOf(t);
  const state: GameState = {
    version: 1,
    mode,
    territoryId: t.id,
    kind: t.kind,
    seed,
    rng: seed || 1,
    quarter: 1,
    phase: "briefing",
    treasury: Math.round(income * 0.22),
    annualIncome: income,
    icld,
    operatingCap: operatingCapOf(t),
    operatingSpend: Math.round(icld * ((t.facts.ley617?.gfSobreIcldPct ?? operatingCapOf(t) - 8) / 100)),
    tied: Math.round(income * 0.46),
    freeInvestment: Math.round(income * 0.18),
    indicators: baseIndicators(t),
    groups: {
      campesinos: 50,
      comerciantes: 50,
      transportadores: 50,
      docentes: 50,
      jovenes: 50,
      empresarios: 50,
      hogares: 50,
      ambientalistas: 50,
      victimas: 50,
    },
    groupWeight: weights(t),
    projects: [],
    reforms: [],
    relations: Object.fromEntries(CHARACTERS.map((c) => [c.id, 50])),
    audiences: [],
    audienceIndex: 0,
    headlines: [],
    mediaAnswered: false,
    crisis: null,
    climate: "neutro",
    mood: "calma",
    log: [`Inicia el cuatrienio en ${t.name}.`],
    capsules: [],
    learned: [],
    vote: null,
    cabildoPick: null,
    newspaper: null,
    fast,
    score: 50,
    politicalCapital: 4,
    security: createSecurity(t),
    utilities: createUtilities(t),
    cabinet: createCabinet(),
    feed: [],
    promises: [],
    medals: [],
    medalFlash: null,
    inauguration: null,
    quarterFlags: { audiences: 0, mandated: false, licensed: false, mediaDatos: false },
    challengeMode,
    streak: 0,
    mandateStats: { clean617: 0, calmTariff: 0, votesWon: 0, audienceFullQuarters: 0 },
    debate: null,
    debatesHeld: 0,
    lastDebateYear: 0,
    challengeCode: (challengeCode && challengeCode.trim()) || challengeCodeFor(t.id),
    living: createLiving(t),
    potReview: { status: "idle" },
  };
  openQuarter(state, t);
  if (challengeMode === "crisis") applyCrisisStart(state, t);
  maybeStartDebate(state, t);
  return state;
}

function applyCrisisStart(state: GameState, t: Territory) {
  state.treasury = Math.round(state.treasury * 0.38);
  if (state.utilities) {
    state.utilities.tariffPct = 14;
    state.utilities.protest = true;
    state.utilities.sspd = "alerta";
    state.utilities.note = "La protesta tarifaria ya está en la calle desde el primer día.";
  }
  state.crisis = `Protesta por tarifas y caja apretada en ${t.name}.`;
  state.mood = "tension";
  state.indicators.aprobacion = Math.min(state.indicators.aprobacion, 46);
  state.log.unshift("Crisis inicial: caja apretada, protesta activa y dos riesgos abiertos.");
}

export function hydrateGame(state: GameState, t: Territory): GameState {
  const next: GameState = {
    ...state,
    politicalCapital: state.politicalCapital ?? 4,
    security: state.security ?? createSecurity(t),
    utilities: state.utilities ?? createUtilities(t),
    cabinet: state.cabinet ?? createCabinet(),
    feed: state.feed ?? [],
    promises: state.promises ?? [],
    medals: state.medals ?? [],
    medalFlash: state.medalFlash ?? null,
    inauguration: state.inauguration ?? null,
    quarterFlags: state.quarterFlags ?? { audiences: 0, mandated: false, licensed: false, mediaDatos: false },
    challenge: state.challenge ?? null,
    challengeMode: state.challengeMode ?? "estandar",
    streak: state.streak ?? 0,
    mandateStats: state.mandateStats ?? { clean617: 0, calmTariff: 0, votesWon: 0, audienceFullQuarters: 0 },
    debate: state.debate ?? null,
    debatesHeld: state.debatesHeld ?? 0,
    lastDebateYear: state.lastDebateYear ?? 0,
    challengeCode: state.challengeCode ?? challengeCodeFor(t.id),
    living: state.living,
    potReview: state.potReview ?? { status: "idle" },
  };
  ensureLiving(next, t);
  ensureDrama(next, t);
  if ((next.feed ?? []).length === 0) seedFeed(next, t);
  refreshChallenge(next);
  return next;
}

function learn(state: GameState, key: string) {
  const capsule = CAPSULES[key];
  if (!capsule) return;
  if (!state.learned.includes(key)) state.learned.push(key);
  state.capsules = [capsule, ...state.capsules].slice(0, 3);
}

function openQuarter(state: GameState, t: Territory) {
  const roll = nextRng(state);
  state.climate = roll > 0.82 ? "nina" : roll < 0.16 ? "nino" : "neutro";
  state.crisis = null;
  if (state.climate === "nina") {
    state.crisis = "La Niña: lluvias, crecientes y vías terciarias en riesgo.";
    state.indicators.clima = clamp(state.indicators.clima - 6);
    state.indicators.vias = clamp(state.indicators.vias - 4);
    learn(state, "ley1523");
  } else if (state.climate === "nino") {
    state.crisis = "El Niño: sequía, riesgo de incendio y presión sobre acueductos.";
    state.indicators.agua = clamp(state.indicators.agua - 5);
    state.indicators.clima = clamp(state.indicators.clima - 5);
    learn(state, "ley1523");
  } else if (t.pdet && nextRng(state) > 0.55) {
    state.crisis = "Alerta de orden público en territorio PDET. El consejo de seguridad debe sesionar.";
  } else if (t.kind === "nacion" && nextRng(state) > 0.6) {
    state.crisis = "Tensión de frontera y comercio exterior. La política exterior es competencia presidencial.";
    learn(state, "exterior");
  } else if ((t.facts.irca?.value ?? 0) > 35 && nextRng(state) > 0.5) {
    state.crisis = "El IRCA rural está en riesgo alto. Hay tutelas por agua potable en preparación.";
    learn(state, "tutela");
  } else if (state.security?.alert) {
    state.crisis = state.security.alert;
  } else if (state.utilities?.protest) {
    state.crisis = `Protesta por tarifas de servicios públicos en ${t.name}.`;
  } else if (state.utilities?.sspd === "alerta" || state.utilities?.sspd === "intervencion") {
    state.crisis = `La Superservicios vigila a la E.S.P. de ${t.name}.`;
  }

  settlePromises(state, t);
  state.quarterFlags = { audiences: 0, mandated: false, licensed: false, mediaDatos: false };
  state.challenge = makeChallenge(state);
  state.inauguration = null;
  ensureDrama(state, t);
  seedFeed(state, t);
  refreshChallenge(state);
  state.audiences = buildAudiences(state, t);
  state.audienceIndex = 0;
  state.headlines = buildHeadlines(state, t);
  state.mediaAnswered = false;
  state.phase = "briefing";
  state.politicalCapital = 4;
  state.mood = state.indicators.aprobacion < 38 ? "paro" : state.indicators.aprobacion < 48 ? "tension" : "calma";
  if (state.debate && !state.debate.active) state.debate = null;
  maybeStartDebate(state, t);
}

function spendCapital(state: GameState) {
  state.politicalCapital = Math.max(0, (state.politicalCapital ?? 4) - 1);
}

function buildAudiences(state: GameState, t: Territory): Audience[] {
  const pool: Audience[] = [
    {
      id: "jac",
      character: "jac",
      title: "La JAC pide placa huella",
      body: `${t.kind === "nacion" ? "Presidente" : t.kind === "departamento" ? "Gobernador" : "Alcalde"}, la placa huella no se come cuentos. En ${t.name} la vereda ya mandó foto del barro y la junta pide priorizarla con inversión libre.`,
      left: "Comprometer la placa huella",
      right: "Pedir estudio y esperar al otro trimestre",
      leftHint: "Sube aprobación rápida y deja una promesa a dos trimestres.",
      rightHint: "Evita el compromiso, pero la junta queda cobrando.",
      promise: "Priorizar la placa huella de la vía terciaria",
    },
    {
      id: "hacienda",
      character: "hacienda",
      title: "Hacienda alerta el tope de funcionamiento",
      body: `El gasto de funcionamiento va en ${Math.round((state.operatingSpend / Math.max(1, state.icld)) * 100)}% de los ICLD. El tope legal es ${state.operatingCap}%. Hacienda no está para discursos: o se congela o se explica el hueco.`,
      left: "Congelar gastos de funcionamiento",
      right: "Mantener la nómina y el gasto actual",
      leftHint: "Baja el gasto y cuida la Ley 617.",
      rightHint: "La nómina respira hoy y el semáforo se pone nervioso.",
    },
    {
      id: "prensa",
      character: "prensa",
      title: "La prensa pregunta por una obra quieta",
      body: "Periodista local, micrófono en mano: “Si el contrato no avanza, la gente ya tiene el video. ¿Me da cifras o me da el ‘está en revisión’?”",
      left: "Publicar el expediente en datos abiertos",
      right: "Responder que el tema está en revisión",
      leftHint: "Sube transparencia y deja la promesa de rendir cuentas.",
      rightHint: "Gana un día y pierde confianza en la emisora.",
      promise: "Publicar el expediente de la obra quieta",
    },
    {
      id: "gremio",
      character: "gremio",
      title: "El gremio pide alivio de trámites",
      body: "El vocero cafetero y comercial llega con la carpeta: “El ICA y la licencia nos tienen el café y el mostrador quietos. ¿Abrimos ventanilla o seguimos en fila?”",
      left: "Abrir una ventanilla de 15 días",
      right: "Defender el recaudo sin cambios",
      leftHint: "El gremio aplaude y queda una promesa de trámite ágil.",
      rightHint: "El recaudo se defiende y el empleo formal se enfría.",
      promise: "Abrir la ventanilla de trámites en 15 días",
    },
    {
      id: "concejo",
      character: "concejo",
      title: "La corporación quiere cabildo",
      body: `${t.kind === "nacion" ? "La mesa del Congreso" : t.kind === "departamento" ? "La mesa de la Asamblea" : "El presidente del concejo"} no viene a pedir permiso: “Antes de mover inversión grande, el hemiciclo quiere cabildo. Si no, la votación se pone espesa.”`,
      left: "Convocar cabildo abierto",
      right: "Dejar la decisión en el despacho",
      leftHint: "Suma a la corporación y promete el espacio participativo.",
      rightHint: "Ahorra tiempo y enfría la relación con la corporación.",
      promise: "Convocar el cabildo abierto",
    },
    {
      id: "enlace",
      character: "enlace",
      title: "Llega oferta de cofinanciación",
      body: t.kind === "nacion" ? "Un ministerio pide priorizar un programa nacional con contrapartida territorial." : "La gobernación o el ministerio ofrece cofinanciar agua si hay proyecto formulado. El enlace pregunta si hay caja o solo voluntad.",
      left: "Aceptar y alistar contrapartida",
      right: "Declinar por falta de caja",
      leftHint: "Entra caja de cofinanciación si hay contrapartida.",
      rightHint: "Se cuida la caja y se enfría el enlace.",
    },
    {
      id: "policia",
      character: "policia",
      title: "El comandante pide refuerzo",
      body: "El comandante de Policía llega sin rodeos: “La estación aguanta, pero el cuadrante de la noche está flaco. ¿Hay FONSET o seguimos con el mismo pie de fuerza?”",
      left: "Priorizar el refuerzo del cuadrante",
      right: "Pedir primero el informe de prevención",
      leftHint: "Sube la relación con la Policía y el orden percibido.",
      rightHint: "Gana tiempo y el comandante queda escéptico.",
    },
    {
      id: "contratista",
      character: "contratista",
      title: "El contratista pide anticipo",
      body: "El contratista sonríe con el casco en la mano: “Si no hay anticipo, la máquina no arranca. Si hay anticipo sin control, la Contraloría sí arranca.”",
      left: "Exigir avance antes de cualquier anticipo",
      right: "Prometer revisar el anticipo esta semana",
      leftHint: "Cuida el SECOP y la transparencia.",
      rightHint: "Gana aplauso rápido y deja una promesa de obra.",
      promise: "Revisar el anticipo y mostrar avance de obra",
    },
    {
      id: "ambiente",
      character: "ambiente",
      title: "La veeduría pregunta por el agua",
      body: "El vocero ambiental pone el vaso sobre la mesa: “Si el IRCA no baja, la tutela no espera el otro trimestre. ¿Hay plan o hay comunicado?”",
      left: "Comprometer una ronda de agua y seguimiento",
      right: "Responder que el PDA ya está en estudio",
      leftHint: "Suma a ambientalistas y deja promesa de seguimiento.",
      rightHint: "Aplaza el choque y la veeduría queda indignada.",
      promise: "Hacer seguimiento público a la calidad del agua",
    },
  ];
  if (t.pdet) {
    pool.push({
      id: "pdet",
      character: "jac",
      title: "Mesa PDET",
      body: `${t.name} es municipio PDET${t.pdetSubregion ? ` de la subregión ${t.pdetSubregion}` : ""}. Piden que la inversión dialogue con el PDET.`,
      left: "Alinear un proyecto con el PDET",
      right: "Seguir solo con el plan local",
      leftHint: "Alinea la inversión con el PDET.",
      rightHint: "Sigue solo el plan local y enfría a víctimas.",
    });
  }
  const chosen: Audience[] = [];
  const cobro = collectionAudience(state);
  if (cobro) {
    chosen.push({
      id: "cobro",
      character: cobro.character,
      title: "Vuelven a cobrar la promesa",
      body: `Pasaron dos trimestres y la promesa sigue en la mesa: ${cobro.text}. En ${t.name} ya no preguntan con paciencia.`,
      left: "Reconocer el retraso y poner fecha",
      right: "Decir que todavía no hay caja",
      leftHint: "Baja el costo político y reabre la relación.",
      rightHint: "El cobro se pone más caro en aprobación.",
    });
  }
  const copy = [...pool];
  while (chosen.length < 2 && copy.length) {
    const item = pick(state, copy);
    chosen.push(item);
    copy.splice(copy.indexOf(item), 1);
  }
  return chosen;
}

function buildHeadlines(state: GameState, t: Territory) {
  const service = state.utilities?.protest
    ? `Cacerolazo y reclamo tarifario en ${t.name}.`
    : state.utilities?.sspd && state.utilities.sspd !== "estable"
      ? `Superservicios vigila a la E.S.P. de ${t.name}.`
      : null;
  const order = state.security?.alert ?? null;
  const real = state.crisis ?? service ?? order ?? `${t.name}: ${t.kind === "nacion" ? "el Congreso" : t.kind === "departamento" ? "la Asamblea" : "el concejo"} mira la ejecución del trimestre.`;
  return [
    { id: "h1", outlet: "Diario local", text: real, heat: state.crisis || service || order ? 72 : 40, fake: false },
    { id: "h2", outlet: "Cadena de WhatsApp", text: `Dicen que en ${t.name} se acabó el presupuesto y no habrá nómina.`, heat: 64, fake: true },
    { id: "h3", outlet: service ? "Radar de servicios" : order ? "Radar de orden público" : "Tendencia regional", text: service ?? order ?? `Vecinos comparan el IRCA y las vías de ${t.name} con el promedio del departamento.`, heat: service || order ? 66 : 48, fake: false },
  ];
}

export function answerAudience(state: GameState, t: Territory, side: "left" | "right"): GameState {
  const next = structuredClone(state);
  ensureDrama(next, t);
  const card = next.audiences[next.audienceIndex];
  if (!card) return next;
  const good = side === "left";
  next.relations[card.character] = clamp((next.relations[card.character] ?? 50) + (good ? 8 : -6));
  if (card.id === "hacienda") {
    learn(next, "ley617");
    if (good) next.operatingSpend = Math.round(next.operatingSpend * 0.96);
    else next.indicators.finanzas = clamp(next.indicators.finanzas - 4);
  }
  if (card.id === "jac" && good) {
    next.groups.campesinos = clamp(next.groups.campesinos + 6);
    next.indicators.vias = clamp(next.indicators.vias + 2);
  }
  if (card.id === "prensa" && good) {
    next.indicators.transparencia = clamp(next.indicators.transparencia + 5);
    learn(next, "secop");
  }
  if (card.id === "enlace" && good) next.treasury += Math.round(next.annualIncome * 0.01);
  if (card.id === "pdet" && good) {
    next.groups.victimas = clamp(next.groups.victimas + 5);
    learn(next, "consulta");
  }
  if (card.id === "policia" && good) next.indicators.seguridad = clamp(next.indicators.seguridad + 2);
  if (card.id === "contratista" && good) next.indicators.transparencia = clamp(next.indicators.transparencia + 3);
  if (card.id === "ambiente" && good) {
    next.groups.ambientalistas = clamp(next.groups.ambientalistas + 5);
    next.indicators.agua = clamp(next.indicators.agua + 2);
  }
  if (card.id === "cobro") {
    const pending = (next.promises ?? []).find((promise) => promise.broken && !promise.collected);
    if (pending) pending.collected = true;
    if (good) {
      next.indicators.aprobacion = clamp(next.indicators.aprobacion + 1);
      next.relations[card.character] = clamp((next.relations[card.character] ?? 50) + 4);
    } else {
      next.indicators.aprobacion = clamp(next.indicators.aprobacion - 2);
    }
  } else if (good && card.promise) {
    const kind = card.id === "jac" ? "placa" : card.id === "concejo" ? "cabildo" : card.id === "prensa" ? "prensa" : card.id === "gremio" ? "tramite" : "obra";
    rememberPromise(next, card.character, kind, card.promise);
    next.indicators.aprobacion = clamp(next.indicators.aprobacion + 2);
  }
  spendCapital(next);
  next.quarterFlags = next.quarterFlags ?? { audiences: 0, mandated: false, licensed: false, mediaDatos: false };
  next.quarterFlags.audiences += 1;
  next.log.unshift(`${card.title}: ${good ? card.left : card.right}.`);
  next.audienceIndex += 1;
  if (next.audienceIndex >= next.audiences.length) next.phase = "obra";
  reactToAction(next, t, "audiencia");
  refreshChallenge(next);
  return next;
}

export function startProject(state: GameState, t: Territory, kind: ProjectKind, method: ContractMethod): GameState {
  const next = structuredClone(state);
  const spec = PROJECTS.find((p) => p.kind === kind);
  if (!spec) return next;
  if (spec.unlock && !next.reforms.includes(spec.unlock)) {
    next.log.unshift(`Aún no está desbloqueado: ${REFORMS.find((r) => r.id === spec.unlock)?.name}.`);
    return next;
  }
  const cost = Math.round(next.annualIncome * spec.share);
  if (next.treasury < cost) {
    next.log.unshift("No hay caja suficiente para comprometer esa obra.");
    return next;
  }
  next.treasury -= cost;
  const risk = method === "directa" ? 0.42 : method === "abreviada" ? 0.22 : 0.1;
  const speed = method === "directa" ? 2 : method === "abreviada" ? 3 : 4;
  const project: Project = {
    id: `${kind}-${next.quarter}-${Math.floor(nextRng(next) * 999)}`,
    kind,
    name: spec.name,
    cost,
    method,
    stage: "licitacion",
    progress: 8,
    quartersLeft: speed,
    risk: next.reforms.includes("secop") ? risk * 0.6 : risk,
  };
  spendCapital(next);
  next.projects.push(project);
  accrueFonset(next, cost);
  next.indicators.transparencia = clamp(next.indicators.transparencia + (method === "licitacion" ? 3 : method === "directa" ? -4 : 0));
  learn(next, "secop");
  if (kind === "acueducto" || kind === "ptar") learn(next, "sgp");
  next.log.unshift(`Se abre ${spec.name} por ${method === "licitacion" ? "licitación pública" : method === "abreviada" ? "selección abreviada" : "contratación directa"}.`);
  next.phase = "medios";
  next.quarterFlags = next.quarterFlags ?? { audiences: 0, mandated: false, licensed: false, mediaDatos: false };
  next.quarterFlags.licensed = true;
  reactToAction(next, t, "obra");
  refreshChallenge(next);
  return next;
}

export function skipProject(state: GameState, t: Territory): GameState {
  const next = structuredClone(state);
  next.phase = "medios";
  reactToAction(next, t, "obra");
  refreshChallenge(next);
  return next;
}

export function answerMedia(state: GameState, t: Territory, action: "rueda" | "datos" | "pedagogia" | "silencio" | "pauta"): GameState {
  const next = structuredClone(state);
  spendCapital(next);
  const fake = next.headlines.some((h) => h.fake);
  if (action === "datos") {
    next.indicators.confianza = clamp(next.indicators.confianza + 4);
    next.indicators.transparencia = clamp(next.indicators.transparencia + 3);
    if (fake) next.indicators.aprobacion = clamp(next.indicators.aprobacion + 2);
  } else if (action === "rueda") {
    next.indicators.confianza = clamp(next.indicators.confianza + 2);
    next.relations.prensa = clamp((next.relations.prensa ?? 50) + 4);
  } else if (action === "pedagogia") {
    next.indicators.confianza = clamp(next.indicators.confianza + 3);
  } else if (action === "silencio") {
    next.indicators.confianza = clamp(next.indicators.confianza - 3);
  } else {
    next.indicators.confianza = clamp(next.indicators.confianza + 1);
    next.treasury -= Math.round(next.annualIncome * 0.002);
    next.log.unshift("La pauta institucional queda sujeta a la Ley de Garantías en época electoral.");
  }
  next.mediaAnswered = true;
  next.phase = "cierre";
  next.quarterFlags = next.quarterFlags ?? { audiences: 0, mandated: false, licensed: false, mediaDatos: false };
  if (action === "datos") next.quarterFlags.mediaDatos = true;
  reactToAction(next, t, "medios");
  refreshChallenge(next);
  return next;
}

export function unlockReform(state: GameState, t: Territory, id: string): GameState {
  const next = structuredClone(state);
  const reform = REFORMS.find((r) => r.id === id);
  if (!reform || next.reforms.includes(id)) return next;
  if (!reform.req.every((req) => next.reforms.includes(req))) return next;
  const cost = Math.round(next.annualIncome * 0.015);
  if (next.treasury < cost) return next;
  next.treasury -= cost;
  next.reforms.push(id);
  if (id === "catastro") {
    next.icld = Math.round(next.icld * 1.08);
    next.indicators.finanzas = clamp(next.indicators.finanzas + 4);
  }
  if (id === "secop") next.indicators.transparencia = clamp(next.indicators.transparencia + 6);
  next.log.unshift(`Reforma adoptada: ${reform.name}.`);
  reactToAction(next, t, "reforma");
  return next;
}

export function setOperating(state: GameState, value: number): GameState {
  const next = structuredClone(state);
  next.operatingSpend = Math.max(0, Math.round(value));
  learn(next, "ley617");
  return next;
}

function tickProjects(state: GameState) {
  for (const project of state.projects) {
    if (project.stage === "terminada" || project.stage === "elefante") continue;
    if (project.stage === "licitacion") {
      project.stage = "obra";
      project.progress = 28;
      continue;
    }
    project.quartersLeft -= 1;
    project.progress = clamp(project.progress + 24, 0, 100);
    const fail = nextRng(state) < project.risk * 0.35;
    if (fail) {
      project.stage = "elefante";
      state.indicators.transparencia = clamp(state.indicators.transparencia - 8);
      state.indicators.confianza = clamp(state.indicators.confianza - 6);
      state.mood = "tension";
      state.log.unshift(`${project.name} quedó en elefante blanco. Hay protesta y alerta de control.`);
      learn(state, "secop");
    } else if (project.quartersLeft <= 0 || project.progress >= 100) {
      project.stage = "terminada";
      project.progress = 100;
      const spec = PROJECTS.find((p) => p.kind === project.kind);
      if (spec) {
        for (const [key, delta] of Object.entries(spec.effect)) {
          const id = key as IndicatorId;
          if (id in state.indicators) state.indicators[id] = clamp(state.indicators[id] + (delta ?? 0));
        }
      }
      state.log.unshift(`${project.name} quedó terminada y ya se ve en el territorio.`);
    }
  }
}

function approval(state: GameState): number {
  let sum = 0;
  for (const g of GROUPS) sum += state.groups[g.id] * state.groupWeight[g.id];
  const inst = (state.indicators.agua + state.indicators.salud + state.indicators.educacion + state.indicators.seguridad + state.indicators.finanzas) / 5;
  return clamp(sum * 0.55 + inst * 0.45);
}

export function closeQuarter(state: GameState, t: Territory): GameState {
  const next = structuredClone(state);
  const ratio = (next.operatingSpend / Math.max(1, next.icld)) * 100;
  if (ratio > next.operatingCap) {
    next.indicators.finanzas = clamp(next.indicators.finanzas - 8);
    next.indicators.confianza = clamp(next.indicators.confianza - 3);
    next.log.unshift(`Incumple Ley 617: funcionamiento en ${ratio.toFixed(1)}% de ICLD, tope ${next.operatingCap}%.`);
    learn(next, "ley617");
  } else {
    next.indicators.finanzas = clamp(next.indicators.finanzas + 1);
  }

  const finishedBefore = new Set(next.projects.filter((project) => project.stage === "terminada").map((project) => project.id));
  tickProjects(next);
  tickLiving(next, t);
  const inaugurated = next.projects.find((project) => project.stage === "terminada" && !finishedBefore.has(project.id));
  if (inaugurated) {
    next.inauguration = inaugurated.name;
  }
  tickSecurity(next, t);
  tickUtilities(next, t);
  tickCabinet(next);
  settleQuarter(next, t);

  for (const g of GROUPS) {
    const drift = (next.indicators.aprobacion - 50) * 0.02;
    next.groups[g.id] = clamp(next.groups[g.id] + drift + (nextRng(next) - 0.5) * 3);
  }
  next.indicators.aprobacion = approval(next);
  next.score = Math.round(
    INDICATOR_SCORE(next),
  );

  claimChallenge(next);
  refreshChallenge(next);
  recordQuarterStats(next);
  judgeMedals(next, t);
  reactToAction(next, t, "cierre");
  const bonus = streakBonus(next);
  if (bonus) next.log.unshift(`Racha x${next.streak}: +1 Capital Político por sostener aprobación y Ley 617.`);

  if (next.quarter >= 16) {
    next.phase = "fin";
    learn(next, "noree");
    next.log.unshift("Cierra el cuatrienio. Rinde cuentas y no hay reelección inmediata.");
    judgeMedals(next, t);
    if (bonus) next.politicalCapital = (next.politicalCapital ?? 0) + bonus;
    return next;
  }

  if (next.quarter % 4 === 0) {
    next.phase = "cabildo";
    if (bonus) next.politicalCapital = (next.politicalCapital ?? 0) + bonus;
    next.newspaper = {
      year: next.quarter / 4,
      headline: headlineFor(next, t),
      deck: annualDeck(next, t),
      score: next.score,
    };
    return next;
  }

  next.quarter += 1;
  next.politicalCapital = 4;
  if (next.challenge?.claimed && (next.challenge.id === "audiencias-617" || next.challenge.id === "sin-rojos")) {
    next.politicalCapital += 2;
  }
  if (bonus) next.politicalCapital += bonus;
  if (next.quarter === 2 || next.quarter % 4 === 1) {
    next.vote = makeVote(next, t, next.quarter === 2 ? "Plan de Desarrollo" : "Presupuesto anual");
    next.phase = "voto";
    return next;
  }
  openQuarter(next, t);
  return next;
}

function INDICATOR_SCORE(state: GameState): number {
  const vals = Object.values(state.indicators);
  return vals.reduce((a, b) => a + b, 0) / vals.length;
}

function headlineFor(state: GameState, t: Territory): string {
  if (state.projects.some((p) => p.stage === "elefante")) return `${t.name}: la obra quieta llega a la portada`;
  if (state.indicators.agua > 70) return `${t.name}: el agua potable mejora y se nota en las veredas`;
  if (state.indicators.aprobacion >= 60) return `${t.name}: cierra el año con respaldo ciudadano`;
  return `${t.name}: un año de cuentas estrechas y obras a medio camino`;
}

export function obrasTerminadasLabel(count: number) {
  if (count === 1) return "1 obra terminada";
  return `${count} obras terminadas`;
}

function annualDeck(state: GameState, t: Territory) {
  const finished = state.projects.filter((project) => project.stage === "terminada").length;
  const ratio = (state.operatingSpend / Math.max(1, state.icld)) * 100;
  const fiscal = ratio > state.operatingCap ? "con alerta de Ley 617" : "con la Ley 617 en regla";
  return `${t.name} cierra el año con aprobación ${Math.round(state.indicators.aprobacion)}%, ${obrasTerminadasLabel(finished)} y ${fiscal}.`;
}

function quarterlyDebtService(t: Territory) {
  if (t.kind === "nacion") return Math.round((t.facts.pgn?.deuda ?? 0) / 4);
  const credito = t.facts.oec?.creditoNeto ?? 0;
  return credito < 0 ? Math.round(Math.abs(credito) / 4) : 0;
}

function quarterlyInvestment(state: GameState, t: Territory) {
  if (t.kind === "nacion") return Math.round((t.facts.pgn?.inversion ?? 0) / 4);
  const gastos = Number(t.facts.oec?.gastosTotales ?? 0);
  const funcionamiento = Number(t.facts.oec?.funcionamiento ?? state.operatingSpend);
  if (gastos > funcionamiento) return Math.round((gastos - funcionamiento) / 4);
  return Math.round(Math.max(0, state.annualIncome - state.operatingSpend) * 0.88 / 4);
}

function settleQuarter(state: GameState, t: Territory) {
  const incomeQ = Math.round(state.annualIncome / 4);
  const operatingQ = Math.round(state.operatingSpend / 4);
  const debtQ = quarterlyDebtService(t);
  const investmentQ = quarterlyInvestment(state, t);
  state.treasury += incomeQ - operatingQ - debtQ - investmentQ;
  state.log.unshift(
    `Cierre fiscal: ingresó un cuarto del presupuesto anual, se pagó funcionamiento, inversión ejecutada y servicio de deuda. Caja ${cop(state.treasury)}.`,
  );
  if (state.treasury < 0) {
    state.indicators.finanzas = clamp(state.indicators.finanzas - 6);
    state.log.unshift("La caja cerró en déficit. Hay que recortar gasto o aplazar obras.");
    const floor = -Math.round(state.annualIncome * 0.1);
    if (state.treasury < floor) state.treasury = floor;
  }
}

export function chooseCabildo(state: GameState, pickId: string): GameState {
  const next = structuredClone(state);
  next.cabildoPick = pickId;
  if (pickId === "agua") next.indicators.agua = clamp(next.indicators.agua + 3);
  if (pickId === "vias") next.indicators.vias = clamp(next.indicators.vias + 3);
  if (pickId === "jovenes") next.groups.jovenes = clamp(next.groups.jovenes + 5);
  next.log.unshift(pickId === "agua" ? "Cabildo abierto: prioridad agua veredal." : pickId === "vias" ? "Cabildo abierto: prioridad vías terciarias." : "Cabildo abierto: prioridad jóvenes y educación.");
  next.phase = "periodico";
  return next;
}

export function afterNewspaper(state: GameState, t: Territory): GameState {
  const next = structuredClone(state);
  if (next.quarter >= 16) {
    next.phase = "fin";
    learn(next, "noree");
    next.log.unshift("Cierra el cuatrienio. Rinde cuentas y no hay reelección inmediata.");
    return next;
  }
  next.quarter += 1;
  next.politicalCapital = 4;
  next.vote = makeVote(next, t, "Presupuesto anual");
  next.phase = "voto";
  return next;
}

export function fastForward(state: GameState, t: Territory): GameState {
  let next = structuredClone(state);
  next.fast = true;
  if (next.phase === "briefing") next = continueBriefing(next);
  while (next.phase === "audience") next = answerAudience(next, t, "left");
  if (next.phase === "obra") next = skipProject(next, t);
  if (next.phase === "medios") next = answerMedia(next, t, "datos");
  if (next.debate?.active) {
    next = answerDebateSafe(next, t);
  }
  if (next.phase === "cierre") next = closeQuarter(next, t);
  if (harvestReadySafe(next)) next = harvestLiving(next, t, "all").state;
  if (next.phase === "cabildo") next = chooseCabildo(next, "agua");
  if (next.phase === "voto" && next.vote && !next.vote.done) next = resolveVote(next, t);
  if (next.phase === "voto" && next.vote?.done) next = afterVote(next, t);
  if (next.phase === "periodico") next = afterNewspaper(next, t);
  return next;
}

function makeVote(state: GameState, t: Territory, title: string): VoteState {
  const seats = t.kind === "nacion" ? 102 : t.seats;
  const favor = clamp(state.indicators.aprobacion + ((state.relations.concejo ?? 50) - 50) * 0.4, 20, 88) / 100;
  const results: VoteState["results"] = Array.from({ length: seats }, () => "pend");
  void favor;
  return { title, seats, results, done: false, passed: null };
}

export function resolveVote(state: GameState, t: Territory): GameState {
  const next = structuredClone(state);
  if (!next.vote) return next;
  const favor = clamp(next.indicators.aprobacion + ((next.relations.concejo ?? 50) - 50) * 0.4, 18, 90) / 100;
  let yes = 0;
  next.vote.results = next.vote.results.map(() => {
    const r = nextRng(next);
    if (r < favor) {
      yes += 1;
      return "si";
    }
    if (r < favor + 0.12) return "abst";
    return "no";
  });
  next.vote.done = true;
  next.vote.passed = yes > next.vote.seats / 2;
  next.log.unshift(`${next.vote.title}: ${next.vote.passed ? "aprobado" : "rechazado"} (${yes} de ${next.vote.seats}).`);
  if (!next.vote.passed) next.indicators.confianza = clamp(next.indicators.confianza - 4);
  if (next.vote.passed) {
    next.mandateStats = next.mandateStats ?? { clean617: 0, calmTariff: 0, votesWon: 0, audienceFullQuarters: 0 };
    next.mandateStats.votesWon += 1;
  }
  settlePotVote(next, t);
  if (next.vote.passed) judgeMedals(next, t);
  reactToAction(next, t, "voto");
  return next;
}

export function afterVote(state: GameState, t: Territory): GameState {
  const next = structuredClone(state);
  const potVote = next.potReview?.status === "aprobado" || next.potReview?.status === "rechazado";
  const back = next.potReview?.returnPhase;
  next.vote = null;
  if (potVote && back && back !== "voto") {
    next.phase = back;
    if (next.potReview) next.potReview = { status: next.potReview.status };
    return next;
  }
  openQuarter(next, t);
  return next;
}

export function continueBriefing(state: GameState): GameState {
  const next = structuredClone(state);
  next.phase = next.mode === "ciudadano" ? "audience" : "audience";
  return next;
}

export function caseForTerritory(t: Territory) {
  if (t.id === "76109") return CASES.find((c) => c.id === "buenaventura")!;
  if (t.departmentId === "44") return CASES.find((c) => c.id === "guajira")!;
  if (t.departmentId === "50" || t.id === "11001") return CASES.find((c) => c.id === "llano")!;
  if (t.kind === "nacion") return CASES.find((c) => c.id === "embalse")!;
  return CASES[Math.abs(hash(t.id)) % CASES.length];
}

function hash(text: string): number {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) | 0;
  return h;
}

function refreshApproval(state: GameState) {
  state.indicators.aprobacion = approval(state);
}

export function decideSecurity(
  state: GameState,
  t: Territory,
  action: Parameters<typeof investSecurity>[2],
  choice?: SecurityPriority | SecurityDoctrine | string,
): GameState {
  const next = investSecurity(hydrateGame(state, t), t, action, choice);
  refreshApproval(next);
  if (action === "patrullas" || action === "refuerzo" || action === "incorporar" || action === "despliegue" || action === "estacion") {
    reactToAction(next, t, "policia");
  }
  return next;
}

export function decideUtilityPolicy(
  state: GameState,
  t: Territory,
  patch: Partial<Pick<UtilitiesState, "tariffPct" | "subsidy1" | "subsidy2" | "subsidy3" | "contribution" | "foes" | "regulation">>,
): GameState {
  const next = setUtilityPolicy(hydrateGame(state, t), t, patch);
  refreshApproval(next);
  if (patch.tariffPct != null) reactToAction(next, t, "tarifa");
  refreshChallenge(next);
  return next;
}

export function decideUtilities(
  state: GameState,
  t: Territory,
  action: Parameters<typeof actUtilities>[2],
  choice?: string,
): GameState {
  const next = actUtilities(hydrateGame(state, t), t, action, choice);
  refreshApproval(next);
  return next;
}

export function decideMandato(state: GameState, t: Territory, secretaria: SecretariaItem): GameState {
  const next = mandateSecretaria(hydrateGame(state, t), t, secretaria);
  refreshApproval(next);
  next.quarterFlags = next.quarterFlags ?? { audiences: 0, mandated: false, licensed: false, mediaDatos: false };
  next.quarterFlags.mandated = true;
  reactToAction(next, t, "gabinete");
  refreshChallenge(next);
  return next;
}

export function decideEntidad(
  state: GameState,
  t: Territory,
  entidad: EntidadItem,
  action: "capital" | "auditoria" | "cobertura",
): GameState {
  const next = manageEntidad(hydrateGame(state, t), t, entidad, action);
  refreshApproval(next);
  return next;
}

export function decideExterior(state: GameState, choice: "comercio" | "frontera" | "cooperacion"): GameState {
  const next = structuredClone(state);
  if (next.kind !== "nacion") return next;
  spendCapital(next);
  learn(next, "exterior");
  if (choice === "comercio") {
    next.indicators.empleo = clamp(next.indicators.empleo + 3);
    next.indicators.finanzas = clamp(next.indicators.finanzas + 2);
    next.log.unshift("Cancillería abre una ronda comercial. El empleo y la caja nacional se mueven.");
  } else if (choice === "frontera") {
    next.indicators.seguridad = clamp(next.indicators.seguridad + 3);
    next.indicators.confianza = clamp(next.indicators.confianza + 1);
    next.log.unshift("La Presidencia coordina la frontera. Baja la tensión y sube el orden.");
  } else {
    next.indicators.confianza = clamp(next.indicators.confianza + 3);
    next.treasury -= Math.round(next.annualIncome * 0.001);
    next.log.unshift("Colombia firma cooperación internacional. Sube la confianza y se usa caja del PGN.");
  }
  refreshApproval(next);
  return next;
}

function harvestReadySafe(state: GameState) {
  return Boolean(state.living?.plots.some((plot) => plot.harvestReady));
}

function answerDebateSafe(state: GameState, t: Territory): GameState {
  let next = state;
  while (next.debate?.active) next = answerDebate(next, t, "cifras");
  return next;
}

export function seedFromCode(code: string): number {
  let h = 2166136261;
  for (let i = 0; i < code.length; i++) {
    h ^= code.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
