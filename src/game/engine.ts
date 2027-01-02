import { tickCity } from "./citySim";
import { settlePueblo } from "./pueblo";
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
import { REGLA_META, REGLA_START, deficitOf, fiscalOver, fiscalRatio } from "./fiscal";
import { applySynergy, chooseCard, dealCards, offerRescue, payRescueDebt, projectSpeed, setForecast, takeForecast } from "./agenda";
import { applyAppSpeed, applyCombos, choosePact, deliverReadyWorks, offerPacts, payPactApp, seedBarrioNeeds, streakApprovalBonus, tickBarrioNeeds } from "./enganche";
import { mandateScore } from "./score";
import { buildCashClose, chargeFund, fundFor, fundLabel, makePlan, quarterlyMargin, workCost } from "./hacienda";
import { textoLluviaIgac } from "./igac";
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

export function mandateEnd(state: Pick<GameState, "mandateSpan">) {
  return state.mandateSpan === 4 ? 4 : 16;
}

export function createGame(t: Territory, mode: PlayMode, seed: number, fast: boolean, challengeMode: ChallengeMode = "estandar", challengeCode?: string | null, mandateSpan: 4 | 16 = 16): GameState {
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
    operatingSpend: t.kind === "nacion"
      ? Math.round(t.facts.pgn?.funcionamiento ?? income * 0.65)
      : Math.round(icld * ((t.facts.ley617?.gfSobreIcldPct ?? operatingCapOf(t) - 8) / 100)),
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
    politicalCapital: 5,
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
    mandateSpan: mode === "explorador" ? 16 : mandateSpan,
    tutorialDone: mode === "explorador",
    comebackOffer: false,
    comebackUsed: false,
    comebackWon: false,
    streak: 0,
    mandateStats: { clean617: 0, calmTariff: 0, votesWon: 0, audienceFullQuarters: 0 },
    debate: null,
    debatesHeld: 0,
    lastDebateYear: 0,
    challengeCode: (challengeCode && challengeCode.trim()) || challengeCodeFor(t.id),
    living: createLiving(t),
    potReview: { status: "idle" },
    fiscalDeficit: t.kind === "nacion" ? REGLA_START : undefined,
    cofinanced: [],
    potAssisted: [],
    pacts: [],
    reformVote: null,
    fundSpent: {},
    quarterWorks: 0,
    quarterLogros: 0,
    ayudaUsada: false,
    carreraUnlocks: [],
    congresoAgenda: false,
    social: { pae: false, transporte: false, subsidiado: false, acueductoVeredal: false },
    barrioNeeds: undefined,
    combos: [],
    comboFlash: null,
    pactOffer: null,
    pactPick: null,
    voteAttempts: 0,
    icldEstimated: !(t.facts.ley617?.icld && t.facts.ley617.icld > 0),
    plan: t.kind === "municipio" ? makePlan({ indicators: baseIndicators(t) } as GameState, t) : null,
  };
  state.barrioNeeds = seedBarrioNeeds(state);
  state.quarterOpenTreasury = state.treasury;
  if (t.kind === "nacion" && challengeMode === "estandar") {
    for (const g of GROUPS) state.groups[g.id] = clamp(state.groups[g.id] + 4);
    state.indicators.aprobacion = approval(state);
    state.log.unshift("La Presidencia arranca con margen: el Congreso todavía escucha y las crisis nacionales no caen todas juntas.");
  }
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
    mandateSpan: state.mandateSpan === 4 ? 4 : 16,
    tutorialDone: state.tutorialDone ?? true,
    comebackOffer: state.comebackOffer ?? false,
    comebackUsed: state.comebackUsed ?? false,
    comebackWon: state.comebackWon ?? false,
    streak: state.streak ?? 0,
    mandateStats: state.mandateStats ?? { clean617: 0, calmTariff: 0, votesWon: 0, audienceFullQuarters: 0 },
    debate: state.debate ?? null,
    debatesHeld: state.debatesHeld ?? 0,
    lastDebateYear: state.lastDebateYear ?? 0,
    challengeCode: state.challengeCode ?? challengeCodeFor(t.id),
    living: state.living,
    potReview: state.potReview ?? { status: "idle" },
    fiscalDeficit: state.kind === "nacion" ? (state.fiscalDeficit ?? REGLA_START) : state.fiscalDeficit,
    cofinanced: state.cofinanced ?? [],
    potAssisted: state.potAssisted ?? [],
    pacts: state.pacts ?? [],
    reformVote: state.reformVote ?? null,
    emergency: state.emergency ?? null,
    city: state.city ?? null,
    fundSpent: state.fundSpent ?? {},
    quarterWorks: state.quarterWorks ?? 0,
    quarterLogros: state.quarterLogros ?? 0,
    ayudaUsada: state.ayudaUsada ?? false,
    carreraUnlocks: state.carreraUnlocks ?? [],
    congresoAgenda: state.congresoAgenda ?? false,
    social: state.social ?? { pae: false, transporte: false, subsidiado: false, acueductoVeredal: false },
    barrioNeeds: state.barrioNeeds ?? seedBarrioNeeds(state),
    combos: state.combos ?? [],
    comboFlash: state.comboFlash ?? null,
    pactOffer: state.pactOffer ?? null,
    pactPick: state.pactPick ?? null,
    voteAttempts: state.voteAttempts ?? 0,
    quarterOpenTreasury: state.quarterOpenTreasury ?? state.treasury,
    cashClose: state.cashClose ?? null,
    icldEstimated: state.icldEstimated ?? !(t.facts.ley617?.icld && t.facts.ley617.icld > 0),
    plan: state.plan ?? (t.kind === "municipio" ? makePlan(state, t) : null),
  };
  if ((next.mode as string) === "gobernante") next.mode = "mando";
  if (next.kind === "nacion" && t.facts.pgn?.funcionamiento && next.operatingSpend > t.facts.pgn.funcionamiento * 1.2) {
    next.operatingSpend = t.facts.pgn.funcionamiento;
  }
  ensureLiving(next, t);
  ensureDrama(next, t);
  if (!next.cards?.length && next.phase === "briefing") dealCards(next);
  offerPacts(next, t);
  const delivered = deliverReadyWorks(next);
  if (delivered !== next) return delivered;
  if (next.forecast == null && next.phase === "briefing") setForecast(next);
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
  const announced = takeForecast(state);
  const roll = announced ? 0.5 : nextRng(state);
  state.climate = announced ?? (roll > 0.82 ? "nina" : roll < 0.16 ? "nino" : "neutro");
  state.crisis = null;
  if (state.climate === "nina") {
    state.crisis = "La Niña: lluvias, crecientes y vías terciarias en riesgo.";
    state.indicators.clima = clamp(state.indicators.clima - 6);
    state.indicators.vias = clamp(state.indicators.vias - 4);
    const lluvia = t.kind === "municipio" ? textoLluviaIgac(t.id) : null;
    if (lluvia) {
      state.indicators.vias = clamp(state.indicators.vias - 2);
      state.crisis = `${state.crisis} ${lluvia} Esas vías sufren más con la lluvia.`;
      state.log.unshift(lluvia);
    }
    learn(state, "ley1523");
  } else if (state.climate === "nino") {
    state.crisis = "El Niño: sequía, riesgo de incendio y presión sobre acueductos.";
    state.indicators.agua = clamp(state.indicators.agua - 5);
    state.indicators.clima = clamp(state.indicators.clima - 5);
    learn(state, "ley1523");
  } else if (t.pdet && nextRng(state) > 0.55) {
    state.crisis = "Alerta de orden público en territorio PDET. El consejo de seguridad debe sesionar.";
  } else if (t.kind === "nacion" && nextRng(state) > (state.challengeMode === "estandar" ? 0.62 : 0.34)) {
    const roll = nextRng(state);
    if (roll > 0.72) {
      state.crisis = "Tensión de frontera y comercio exterior. La política exterior es competencia presidencial.";
      learn(state, "exterior");
    } else if (roll > 0.48) {
      state.crisis = "El Congreso abre el trámite del PGN. Sin mayorías, la inversión nacional se queda en el papel.";
      learn(state, "regla");
    } else if (roll > 0.24) {
      state.crisis = "La reforma tributaria vuelve a la agenda. Gremios y bancadas piden una cifra, no un eslogan.";
      learn(state, "regla");
    } else {
      state.crisis = "Varios gobernadores piden pacto de cofinanciación. El mapa nacional espera una decisión de Casa de Nariño.";
    }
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
  state.quarterFlags = { audiences: 0, mandated: false, licensed: false, mediaDatos: false, emergency: false };
  state.challenge = makeChallenge(state);
  state.inauguration = null;
  ensureDrama(state, t);
  seedFeed(state, t);
  refreshChallenge(state);
  state.audiences = buildAudiences(state, t);
  if ((state.mandateSpan ?? 16) === 4 && state.audiences.length > 1) state.audiences = state.audiences.slice(0, 1);
  state.audienceIndex = 0;
  state.headlines = buildHeadlines(state, t);
  state.mediaAnswered = false;
  state.phase = "briefing";
  state.quarterOpenTreasury = state.treasury;
  state.quarterWorks = 0;
  state.quarterLogros = 0;
  dealCards(state);
  state.pactOffer = null;
  state.pactPick = null;
  offerPacts(state, t);
  setForecast(state);
  offerRescue(state);
  state.politicalCapital = 5;
  state.mood = state.indicators.aprobacion < 38 ? "paro" : state.indicators.aprobacion < 48 ? "tension" : "calma";
  if (state.debate && !state.debate.active) state.debate = null;
  maybeStartDebate(state, t);
}

function spendCapital(state: GameState) {
  state.politicalCapital = Math.max(0, (state.politicalCapital ?? 4) - 1);
}

function audiencePool(state: GameState, t: Territory): Audience[] {
  const ratio = Math.round(fiscalRatio(state));
  const deficit = deficitOf(state).toFixed(1);
  if (t.kind === "nacion") {
    return [
      {
        id: "hacienda",
        character: "hacienda",
        title: "Hacienda pone la regla fiscal sobre la mesa",
        body: `El déficit de juego va en ${deficit}% del PIB. La meta del mandato es quedar por debajo de ${REGLA_META}%. Minhacienda pregunta si se ajusta el gasto o si el Congreso recibe un hueco.`,
        left: "Ajustar el gasto para cuidar la regla fiscal",
        right: "Sostener el gasto y explicar el déficit",
        leftHint: "Baja el déficit y cuida la regla fiscal.",
        rightHint: "La caja respira hoy y el déficit se acerca a la meta.",
      },
      {
        id: "pgn",
        character: "hacienda",
        title: "El PGN entra al Congreso",
        body: "La mesa del Congreso recuerda los hitos del 20 de julio y el 20 de octubre. Sin mensaje claro de la Presidencia, el Presupuesto General de la Nación se atasca en comisiones.",
        left: "Llevar el PGN con cifras abiertas",
        right: "Dejar el trámite en manos de las bancadas",
        leftHint: "Suma al Congreso y cuida la inversión del PGN.",
        rightHint: "Ahorra capital político y el trámite se pone espeso.",
      },
      {
        id: "tributaria",
        character: "gremio",
        title: "Los gremios preguntan por la reforma tributaria",
        body: "ANDI, tenderos y centrales obreras llegan juntos: “Si hay reforma, díganos quién paga. Si no hay reforma, díganos cómo cierra el déficit.”",
        left: "Abrir una mesa de reforma con cifras",
        right: "Aplazar la reforma este trimestre",
        leftHint: "Ordena el debate y puede aliviar el déficit.",
        rightHint: "Evita el choque hoy y deja la regla fiscal bajo presión.",
      },
      {
        id: "exterior",
        character: "enlace",
        title: "Cancillería trae la frontera y el comercio",
        body: "Hay tensión en un paso fronterizo y una ronda comercial en espera. La política exterior es competencia presidencial: comercio, frontera o cooperación.",
        left: "Abrir la ronda comercial y coordinar la frontera",
        right: "Pedir un informe y no mover la agenda",
        leftHint: "Mueve empleo, orden y la relación exterior.",
        rightHint: "Gana tiempo y la frontera queda en vilo.",
      },
      {
        id: "gobernadores",
        character: "concejo",
        title: "Los gobernadores piden pacto regional",
        body: "Una mesa de gobernadores llega a Casa de Nariño: “Sin pacto de cofinanciación, cada departamento improvisa. ¿Hay acuerdo o hay circular?”",
        left: "Firmar un pacto de cofinanciación regional",
        right: "Responder que cada gobernación resuelva lo suyo",
        leftHint: "Sube la confianza territorial y deja una promesa de pacto.",
        rightHint: "Cuida la caja nacional y enfría a las regiones.",
        promise: "Firmar el pacto de cofinanciación con los gobernadores",
      },
      {
        id: "enlace",
        character: "enlace",
        title: "Un ministerio pide priorizar una región",
        body: "El DNP y un ministerio traen un programa nacional con contrapartida territorial. Preguntan si la Presidencia pone caja del PGN o solo el anuncio.",
        left: "Priorizar el programa con contrapartida",
        right: "Declinar por estrechez del PGN",
        leftHint: "Entra el programa y se mueve la caja nacional.",
        rightHint: "Se cuida el PGN y se enfría el enlace territorial.",
      },
      {
        id: "prensa",
        character: "prensa",
        title: "La prensa nacional pregunta por el déficit",
        body: "Un medio nacional, micrófono en mano: “¿El déficit cabe en la regla fiscal o el país se entera por un rumor de pasillo?”",
        left: "Publicar el tablero fiscal en datos abiertos",
        right: "Responder que las cifras están en revisión",
        leftHint: "Sube transparencia y deja la promesa de rendir cuentas.",
        rightHint: "Gana un día y pierde confianza en la prensa nacional.",
        promise: "Publicar el tablero fiscal del trimestre",
      },
      {
        id: "congreso",
        character: "concejo",
        title: "El Congreso cita control político",
        body: "La oposición en el Congreso no viene a pedir permiso: “Antes de mover inversión grande, el hemiciclo quiere debate. Si no, la votación del PGN se pone espesa.”",
        left: "Abrir el debate en el Congreso",
        right: "Dejar la decisión en la Casa de Nariño",
        leftHint: "Suma al Congreso y promete el espacio de control.",
        rightHint: "Ahorra tiempo y enfría la relación con las bancadas.",
        promise: "Abrir el debate de control político en el Congreso",
      },
    ];
  }
  if (t.kind === "departamento") {
    return [
      {
        id: "hacienda",
        character: "hacienda",
        title: "Hacienda departamental alerta el tope",
        body: `El funcionamiento de la gobernación va en ${ratio}% de los ICLD. El tope de la Ley 617 es ${state.operatingCap}%. Hacienda pregunta si se congela o si se explica el hueco ante la Asamblea.`,
        left: "Congelar gastos de funcionamiento",
        right: "Mantener la nómina y el gasto actual",
        leftHint: "Baja el gasto y cuida la Ley 617.",
        rightHint: "La nómina respira hoy y el semáforo se pone nervioso.",
      },
      {
        id: "enlace",
        character: "enlace",
        title: "Llega oferta de cofinanciación",
        body: "La Nación (Ministerio / DNP) ofrece cofinanciar una vía secundaria, un hospital o un acueducto si hay proyecto formulado. El enlace pregunta si hay caja departamental o solo voluntad.",
        left: "Aceptar y alistar contrapartida",
        right: "Declinar por falta de caja",
        leftHint: "Entra caja de cofinanciación si hay contrapartida.",
        rightHint: "Se cuida la caja y se enfría el enlace.",
      },
      {
        id: "alcaldes",
        character: "jac",
        title: "Los alcaldes piden asistencia de POT",
        body: `Varios municipios de ${t.name} tienen el POT, PBOT o EOT desactualizado. Piden asistencia técnica de la gobernación, no otra circular.`,
        left: "Abrir una ronda de asistencia técnica",
        right: "Pedir que cada municipio radique solo",
        leftHint: "Suma a los alcaldes y deja promesa de asistencia.",
        rightHint: "Ahorra caja y los municipios quedan solos con el IGAC.",
        promise: "Abrir la ronda de asistencia técnica del POT",
      },
      {
        id: "vias",
        character: "contratista",
        title: "La vía secundaria no espera la cosecha",
        body: "Un comité de transportadores y alcaldes pone el mapa sobre la mesa: “La secundaria está en tierra. ¿Hay regalías o hay informe?”",
        left: "Priorizar la cofinanciación de la vía",
        right: "Pedir estudio y esperar al otro trimestre",
        leftHint: "Sube el orden vial y deja una promesa regional.",
        rightHint: "Evita el compromiso y el comité queda cobrando.",
        promise: "Priorizar la vía secundaria con regalías",
      },
      {
        id: "hospital",
        character: "ambiente",
        title: "El hospital de segundo nivel pide camas",
        body: "La gerencia del hospital departamental llega sin rodeos: “Si no hay cofinanciación, las remisiones siguen saliendo del departamento.”",
        left: "Comprometer cofinanciación hospitalaria",
        right: "Responder que la red ya está en estudio",
        leftHint: "Sube salud y deja promesa de camas.",
        rightHint: "Aplaza el choque y la red queda indignada.",
        promise: "Cofinanciar camas del hospital de segundo nivel",
      },
      {
        id: "asamblea",
        character: "concejo",
        title: "La Asamblea quiere debate de reformas",
        body: "La mesa de la Asamblea no viene a pedir permiso: “Una reforma como el gobierno digital no se adopta por decreto de pasillo. Pásela a votación.”",
        left: "Llevar la reforma a votación de la Asamblea",
        right: "Dejar la reforma para después",
        leftHint: "Suma a la Asamblea y abre el debate.",
        rightHint: "Ahorra tiempo y enfría la relación con los diputados.",
      },
      {
        id: "prensa",
        character: "prensa",
        title: "La prensa regional pregunta por las regalías",
        body: "Periodista regional, micrófono en mano: “¿Las regalías se ven en un municipio o solo en el tablero de la gobernación?”",
        left: "Publicar el mapa de cofinanciación",
        right: "Responder que el tema está en revisión",
        leftHint: "Sube transparencia y deja la promesa de rendir cuentas.",
        rightHint: "Gana un día y pierde confianza en la emisora regional.",
        promise: "Publicar el mapa de cofinanciación departamental",
      },
      {
        id: "policia",
        character: "policia",
        title: "El comandante pide consejo de seguridad",
        body: "El comandante de Policía llega sin rodeos: “El orden público del departamento no se coordina solo en la capital. ¿Hay consejo o seguimos municipio por municipio?”",
        left: "Convocar el consejo de seguridad departamental",
        right: "Pedir primero el informe de cada municipio",
        leftHint: "Sube la relación con la Policía y el orden percibido.",
        rightHint: "Gana tiempo y el comandante queda escéptico.",
      },
    ];
  }
  const pool: Audience[] = [
    {
      id: "jac",
      character: "jac",
      title: (t.facts.population.value ?? 0) < 20000
        ? (state.quarter % 2 === 0 ? "La JAC pide el transporte escolar" : "La vereda pide el acueducto")
        : (state.quarter % 2 === 0 ? "La JAC pide placa huella" : "La vereda pide el puente peatonal"),
      body: (t.facts.population.value ?? 0) < 20000
        ? (state.quarter % 2 === 0
          ? `Alcalde, en ${t.name} la junta no pide un parque de ciudad. Pide que el bus escolar llegue a la vereda y que el PAE no se atrase.`
          : `Alcalde, en ${t.name} el acueducto veredal se quedó sin fontanero. La junta pregunta si este trimestre hay arreglo o solo visita.`)
        : state.quarter % 2 === 0
          ? ((t.ruralShare ?? 0) > 0.6
            ? `Alcalde, en ${t.name} la junta no pide un parque de ciudad. Pide placa huella, transporte escolar y que el acueducto veredal no se quede sin fontanero.`
            : `Alcalde, la placa huella no se come cuentos. En ${t.name} la vereda ya mandó foto del barro y la junta pide priorizarla con inversión libre.`)
          : `Alcalde, el puente de la vereda quedó en tablas sueltas. La junta de ${t.name} pregunta si este trimestre hay cuadrilla o solo visita.`,
      left: (t.facts.population.value ?? 0) < 20000
        ? (state.quarter % 2 === 0 ? "Comprometer el transporte escolar" : "Comprometer el arreglo del acueducto veredal")
        : (state.quarter % 2 === 0 ? "Comprometer la placa huella" : "Comprometer el arreglo del puente"),
      right: "Pedir estudio y esperar al otro trimestre",
      leftHint: "Sube aprobación rápida y deja una promesa a dos trimestres.",
      rightHint: "Evita el compromiso, pero la junta queda cobrando.",
      promise: (t.facts.population.value ?? 0) < 20000
        ? (state.quarter % 2 === 0 ? "Sostener el transporte escolar de la vereda" : "Arreglar el acueducto veredal")
        : (state.quarter % 2 === 0 ? "Priorizar la placa huella de la vía terciaria" : "Arreglar el puente peatonal de la vereda"),
    },
    {
      id: "hacienda",
      character: "hacienda",
      title: "Hacienda alerta el tope de funcionamiento",
      body: `El gasto de funcionamiento va en ${ratio}% de los ICLD. El tope legal es ${state.operatingCap}%. Hacienda no está para discursos: o se congela o se explica el hueco.`,
      left: "Congelar gastos de funcionamiento",
      right: "Mantener la nómina y el gasto actual",
      leftHint: "Baja el gasto y cuida la Ley 617.",
      rightHint: "La nómina respira hoy y el semáforo se pone nervioso.",
    },
    {
      id: "prensa",
      character: "prensa",
      title: state.quarter % 3 === 0 ? "La emisora pregunta por el alumbrado" : "La prensa pregunta por una obra quieta",
      body: state.quarter % 3 === 0
        ? "La emisora local abre micrófono: “El puente está a oscuras desde el aguacero. ¿Hay cuadrilla o hay comunicado?”"
        : "Periodista local, micrófono en mano: “Si el contrato no avanza, la gente ya tiene el video. ¿Me da cifras o me da el ‘está en revisión’?”",
      left: "Publicar el expediente en datos abiertos",
      right: "Responder que el tema está en revisión",
      leftHint: "Sube transparencia y deja la promesa de rendir cuentas.",
      rightHint: "Gana un día y pierde confianza en la emisora.",
      promise: "Publicar el expediente de la obra quieta",
    },
    {
      id: "gremio",
      character: "gremio",
      title: (t.facts.population.value ?? 0) < 20000 ? "El comercio local pide alivio de trámites" : "El gremio pide alivio de trámites",
      body: (t.facts.population.value ?? 0) < 20000
        ? `Los comerciantes de ${t.name} llegan con la lista: “El ICA y la licencia tienen quieto el mostrador. Aquí no hay un gremio de ciudad. ¿Abrimos ventanilla o seguimos en fila?”`
        : "El vocero cafetero y comercial llega con la carpeta: “El ICA y la licencia nos tienen el café y el mostrador quietos. ¿Abrimos ventanilla o seguimos en fila?”",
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
      body: "El presidente del concejo no viene a pedir permiso: “Antes de mover inversión grande, el hemiciclo quiere cabildo. Si no, la votación se pone espesa.”",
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
      body: (t.ruralShare ?? 0) > 0.6
        ? ((t.facts.population.value ?? 0) < 20000
          ? `El enlace de ${t.name} trae una carpeta corta: “En un municipio de sexta, la cofinanciación que sirve es el régimen subsidiado, el PAE y el acueducto veredal. ¿Hay contrapartida?”`
          : `El enlace de ${t.name} trae una carpeta corta: “Aquí la cofinanciación que sirve es acueducto veredal y transporte escolar. ¿Hay contrapartida o solo la visita?”`)
        : "La gobernación o el ministerio ofrece cofinanciar agua si hay proyecto formulado. El enlace pregunta si hay caja o solo voluntad.",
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
      body: (t.facts.irca?.value ?? 25) <= 5
        ? `El vocero ambiental revisa el último IRCA de ${t.name}: “El casco urbano sale bien. La pregunta es la vereda: ¿hay muestra del acueducto rural o solo el dato de la cabecera?”`
        : "El vocero ambiental pone el vaso sobre la mesa: “Si el IRCA no baja, la tutela no espera el otro trimestre. ¿Hay plan o hay comunicado?”",
      left: "Comprometer una ronda de agua y seguimiento",
      right: "Responder que el PDA ya está en estudio",
      leftHint: "Suma a ambientalistas y deja promesa de seguimiento.",
      rightHint: "Aplaza el choque y la veeduría queda indignada.",
      promise: "Hacer seguimiento público a la calidad del agua",
    },
    {
      id: "mercado",
      character: "gremio",
      title: "El mercado pide techo y báscula",
      body: `Los comerciantes de la galería de ${t.name} llegan con la lista: “Sin techo se pierde la cosecha y sin báscula se pierde la confianza. ¿Hay obra menor o hay espera?”`,
      left: "Priorizar el arreglo menor de la galería",
      right: "Pedir que esperen al plan de obras",
      leftHint: "Suma al comercio y deja una promesa corta.",
      rightHint: "Aplaza el reclamo y la galería queda cobrando.",
      promise: "Priorizar el arreglo menor de la galería",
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
  return pool;
}

function buildAudiences(state: GameState, t: Territory): Audience[] {
  const pool = audiencePool(state, t);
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

function ruralRumor(state: GameState, t: Territory) {
  const rural = (t.ruralShare ?? 0) > 0.6 || (t.facts.population.value ?? 0) < 20000;
  const pool = rural
    ? [
      `En ${t.name} dicen que el carrotanque no va a llegar a la vereda.`,
      `En ${t.name} dicen que el PAE se atrasa y los niños se quedan sin almuerzo.`,
      `En ${t.name} dicen que el transporte escolar se quedó sin contrato.`,
      `En ${t.name} dicen que el acueducto veredal lleva días sin fontanero.`,
    ]
    : [
      `Dicen que en ${t.name} se acabó el presupuesto y no habrá nómina.`,
      `Dicen que en ${t.name} el predial subió y nadie avisó al comercio.`,
      `Dicen que en ${t.name} la obra del parque se volvió elefante blanco.`,
    ];
  return pool[(state.quarter + t.id.length) % pool.length];
}

function buildHeadlines(state: GameState, t: Territory) {
  const service = state.utilities?.protest
    ? (state.indicators.aprobacion >= 55 ? `Reclamo tarifario en ${t.name}, sin cacerolazo.` : `Cacerolazo y reclamo tarifario en ${t.name}.`)
    : state.utilities?.sspd && state.utilities.sspd !== "estable"
      ? `Superservicios vigila a la E.S.P. de ${t.name}.`
      : null;
  const order = state.security?.alert ?? null;
  const real = state.crisis ?? service ?? order ?? `${t.name}: ${t.kind === "nacion" ? "el Congreso" : t.kind === "departamento" ? "la Asamblea" : "el concejo"} mira la ejecución del trimestre.`;
  return [
    { id: "h1", outlet: "Diario local", text: real, heat: state.crisis || service || order ? 72 : 40, fake: false },
    { id: "h2", outlet: "Cadena de WhatsApp", text: ruralRumor(state, t), heat: 64, fake: true },
    { id: "h3", outlet: service ? "Radar de servicios" : order ? "Radar de orden público" : "Tendencia regional", text: service ?? order ?? `Vecinos comparan el IRCA y las vías de ${t.name} con el promedio del departamento.`, heat: service || order ? 66 : 48, fake: false },
  ];
}

export function answerAudience(state: GameState, t: Territory, side: "left" | "right"): GameState {
  const next = structuredClone(state);
  ensureDrama(next, t);
  const card = next.audiences[next.audienceIndex];
  if (!card) {
    next.phase = "obra";
    return next;
  }
  const good = side === "left";
  if (good && next.mode !== "explorador" && (next.politicalCapital ?? 0) < 1) {
    next.log.unshift("No queda Capital Político para comprometer esa respuesta. Puedes aplazarla sin gastar capital.");
    return next;
  }
  next.relations[card.character] = clamp((next.relations[card.character] ?? 50) + (good ? 8 : -6));
  if (card.id === "hacienda") {
    if (next.kind === "nacion") {
      learn(next, "regla");
      const current = deficitOf(next);
      next.fiscalDeficit = good ? Math.max(2, Math.round((current - 0.3) * 10) / 10) : Math.round((current + 0.4) * 10) / 10;
      if (!good) next.indicators.finanzas = clamp(next.indicators.finanzas - 4);
    } else {
      learn(next, "ley617");
      if (good) next.operatingSpend = Math.round(next.operatingSpend * 0.96);
      else next.indicators.finanzas = clamp(next.indicators.finanzas - 4);
    }
  }
  if ((card.id === "pgn" || card.id === "tributaria") && next.kind === "nacion") {
    learn(next, "regla");
    if (good) {
      next.fiscalDeficit = Math.max(2, Math.round((deficitOf(next) - 0.2) * 10) / 10);
      next.indicators.finanzas = clamp(next.indicators.finanzas + 2);
    } else {
      next.fiscalDeficit = Math.round((deficitOf(next) + 0.2) * 10) / 10;
    }
  }
  if (card.id === "exterior" && next.kind === "nacion") {
    learn(next, "exterior");
    if (good) {
      next.indicators.empleo = clamp(next.indicators.empleo + 2);
      next.indicators.seguridad = clamp(next.indicators.seguridad + 2);
    } else {
      next.indicators.confianza = clamp(next.indicators.confianza - 2);
    }
  }
  if (card.id === "gobernadores" && good) {
    next.indicators.confianza = clamp(next.indicators.confianza + 3);
    next.indicators.aprobacion = clamp(next.indicators.aprobacion + 2);
  }
  if ((card.id === "alcaldes" || card.id === "vias" || card.id === "hospital") && good) {
    next.indicators.aprobacion = clamp(next.indicators.aprobacion + 2);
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
  if (good) spendCapital(next);
  else if (card.id !== "cobro") {
    next.indicators.aprobacion = clamp(next.indicators.aprobacion - 3);
    next.indicators.confianza = clamp(next.indicators.confianza - 2);
  }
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
  if (next.plan?.status === "rechazado") {
    next.log.unshift("El Concejo rechazó el Plan de Desarrollo. No se pueden abrir obras nuevas hasta radicar y aprobar un plan ajustado.");
    return next;
  }
  const cost = workCost(next, kind, spec.share);
  if (next.treasury < cost) {
    next.log.unshift(`No hay caja suficiente para comprometer esa obra. Cuesta ${cop(cost)} y la fuente es ${fundLabel(fundFor(kind))}.`);
    return next;
  }
  const blocked = chargeFund(next, t, kind, cost);
  if (blocked) {
    next.log.unshift(blocked);
    return next;
  }
  next.treasury -= cost;
  next.quarterWorks = (next.quarterWorks ?? 0) + cost;
  const risk = method === "directa" ? 0.42 : method === "abreviada" ? 0.22 : 0.1;
  const baseTerm = method === "directa" ? 2 : method === "abreviada" ? 3 : 4;
  const speed = applyAppSpeed(next, kind, projectSpeed(next, method, next.mandateSpan === 4 ? Math.min(baseTerm, 2) : baseTerm));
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
  next.log.unshift(`Se abre ${spec.name} por ${method === "licitacion" ? "licitación pública" : method === "abreviada" ? "selección abreviada" : "contratación directa"}. Costo ${cop(cost)}, fuente ${fundLabel(fundFor(kind))}, plazo ${speed} trimestres.`);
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
  if (t.kind === "departamento" || t.kind === "municipio") {
    if (next.phase === "voto" && next.vote && !next.vote.done) {
      next.log.unshift(`Hay una votación abierta en ${t.kind === "departamento" ? "la Asamblea" : "el Concejo"}. Ciérrela antes de radicar otra reforma.`);
      return next;
    }
    next.reformVote = { id, status: "pending", returnPhase: next.phase === "voto" ? "briefing" : next.phase };
    next.vote = {
      title: `Reforma: ${reform.name}`,
      seats: t.seats,
      results: Array.from({ length: t.seats }, () => "pend" as const),
      done: false,
      passed: null,
    };
    next.phase = "voto";
    next.log.unshift(`${t.kind === "departamento" ? "La Asamblea Departamental" : "El Concejo"} vota la reforma ${reform.name}.`);
    return next;
  }
  applyReform(next, t, id);
  return next;
}

function applyReform(state: GameState, t: Territory, id: string) {
  const reform = REFORMS.find((item) => item.id === id);
  if (!reform || state.reforms.includes(id)) return;
  const cost = Math.round(state.annualIncome * 0.015);
  if (state.treasury < cost) return;
  state.treasury -= cost;
  state.reforms.push(id);
  if (id === "catastro") {
    state.icld = Math.round(state.icld * 1.08);
    state.icldEstimated = true;
    state.indicators.finanzas = clamp(state.indicators.finanzas + 4);
    state.log.unshift("El catastro quedó aprobado. El ICLD de juego sube 8% y queda marcado como estimado: no es una nueva certificación de la Contraloría.");
  }
  if (id === "secop") state.indicators.transparencia = clamp(state.indicators.transparencia + 6);
  state.log.unshift(`Reforma adoptada: ${reform.name}.`);
  reactToAction(state, t, "reforma");
}

function settleReformVote(state: GameState, t: Territory) {
  if (state.reformVote?.status !== "pending" || !state.vote?.done) return;
  if (state.vote.passed) {
    state.reformVote = { id: state.reformVote.id, status: "aprobado", returnPhase: state.reformVote.returnPhase };
    applyReform(state, t, state.reformVote.id);
  } else {
    state.reformVote = { id: state.reformVote.id, status: "rechazado", returnPhase: state.reformVote.returnPhase };
    state.log.unshift("La Asamblea rechazó la reforma. El árbol de reformas sigue igual.");
  }
}

export function setOperating(state: GameState, value: number): GameState {
  const next = structuredClone(state);
  next.operatingSpend = Math.max(0, Math.round(value));
  learn(next, next.kind === "nacion" ? "regla" : "ley617");
  return next;
}

export function setFiscalDeficit(state: GameState, value: number): GameState {
  const next = structuredClone(state);
  if (next.kind !== "nacion") return next;
  next.fiscalDeficit = Math.max(2, Math.min(7.5, Math.round(value * 10) / 10));
  learn(next, "regla");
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
  const next = settlePueblo(structuredClone(state), t);
  if (fiscalOver(next)) {
    next.indicators.finanzas = clamp(next.indicators.finanzas - 8);
    next.indicators.confianza = clamp(next.indicators.confianza - 3);
    if (next.kind === "nacion") {
      next.log.unshift(`Incumple la regla fiscal: déficit en ${deficitOf(next).toFixed(1)}% del PIB, meta menor a ${REGLA_META}%.`);
      learn(next, "regla");
    } else {
      next.log.unshift(`Incumple Ley 617: funcionamiento en ${fiscalRatio(next).toFixed(1)}% de ICLD, tope ${next.operatingCap}%.`);
      learn(next, "ley617");
    }
  } else {
    next.indicators.finanzas = clamp(next.indicators.finanzas + 1);
  }

  const finishedBefore = new Set(next.projects.filter((project) => project.stage === "terminada").map((project) => project.id));
  tickProjects(next);
  tickLiving(next, t);
  tickCity(next);
  const inaugurated = next.projects.find((project) => project.stage === "terminada" && !finishedBefore.has(project.id));
  if (inaugurated) {
    next.inauguration = inaugurated.name;
  }
  const heavyWork = next.projects.some((project) => project.stage !== "elefante" && (PROJECTS.find((item) => item.kind === project.kind)?.share ?? 0) >= 0.06);
  if (next.mode !== "explorador" && !heavyWork && !next.quarterFlags?.emergency) {
    next.indicators.agua = clamp(next.indicators.agua - 2);
    next.indicators.vias = clamp(next.indicators.vias - 2);
    next.indicators.salud = clamp(next.indicators.salud - 1);
    next.indicators.confianza = clamp(next.indicators.confianza - 2);
    for (const group of GROUPS) next.groups[group.id] = clamp(next.groups[group.id] - 2);
    next.log.unshift("El trimestre cerró sin una obra de peso. Un parque o unas cámaras no sostienen agua, vías ni la confianza del concejo.");
  }
  tickSecurity(next, t);
  tickUtilities(next, t);
  tickCabinet(next);
  applySynergy(next);
  applyCombos(next);
  tickBarrioNeeds(next);
  payPactApp(next);
  payRescueDebt(next);
  const streakBefore = next.streak ?? 0;
  recordQuarterStats(next);
  judgeMedals(next, t);
  settleQuarter(next, t);

  for (const g of GROUPS) {
    const drift = (next.indicators.aprobacion - 50) * 0.02;
    next.groups[g.id] = clamp(next.groups[g.id] + drift + (nextRng(next) - 0.5) * 3);
  }
  next.indicators.aprobacion = approval(next);
  next.score = Math.round(
    INDICATOR_SCORE(next),
  );
  next.scoreTrail = [...(next.scoreTrail ?? []), mandateScore(next).total].slice(-16);

  claimChallenge(next);
  refreshChallenge(next);
  reactToAction(next, t, "cierre");
  refreshCashClose(next, t);
  const bonus = streakBonus(next);
  const approvalBonus = streakApprovalBonus(next);
  if (approvalBonus) {
    next.indicators.aprobacion = clamp(next.indicators.aprobacion + approvalBonus);
    next.log.unshift(`Racha de trimestres x${next.streak}: +${approvalBonus} de aprobación. El bono es chico y no decide el mandato.`);
  }
  if (bonus) next.log.unshift(`Racha x${next.streak}: +1 Capital Político por sostener aprobación y ${next.kind === "nacion" ? "la regla fiscal" : "la Ley 617"}.`);
  if (streakBefore > 0 && (next.streak ?? 0) === 0) next.log.unshift("La racha de trimestres se reinició. Un cierre con aprobación de al menos 55 y cuentas en regla la vuelve a subir.");

  const span = mandateEnd(next);
  if (next.quarter >= span) {
    next.phase = "fin";
    learn(next, "noree");
    next.log.unshift(span === 4
      ? "Cierra el mandato corto. Rinde cuentas: un año de juego, con las mismas reglas del cargo."
      : "Cierra el cuatrienio. Rinde cuentas y no hay reelección inmediata.");
    judgeMedals(next, t);
    refreshCashClose(next, t);
    if (bonus) next.politicalCapital = (next.politicalCapital ?? 0) + bonus;
    return next;
  }

  if (span === 16 && next.quarter % 4 === 0) {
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
  next.politicalCapital = 5;
  if (next.challenge?.claimed && (next.challenge.id === "audiencias-617" || next.challenge.id === "sin-rojos")) {
    next.politicalCapital += 2;
  }
  if (bonus) next.politicalCapital += bonus;
  if (next.quarter === 2 || (span === 16 && next.quarter % 4 === 1)) {
    next.vote = makeVote(next, t, next.quarter === 2 ? "Plan de Desarrollo" : "Presupuesto anual");
    next.phase = "voto";
    maybeOfferComeback(next);
    return next;
  }
  openQuarter(next, t);
  maybeOfferComeback(next);
  return next;
}

function maybeOfferComeback(state: GameState) {
  if (state.mode === "explorador" || state.comebackUsed || state.quarter < 2) return;
  if (state.indicators.aprobacion < 58 || state.treasury < 0) state.comebackOffer = true;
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
  const fiscal = fiscalOver(state)
    ? (state.kind === "nacion" ? "con alerta de regla fiscal" : "con alerta de Ley 617")
    : (state.kind === "nacion" ? "con la regla fiscal en regla" : "con la Ley 617 en regla");
  return `${t.name} cierra el año con aprobación ${Math.round(state.indicators.aprobacion)}%, ${obrasTerminadasLabel(finished)} y ${fiscal}.`;
}

function quarterlyDebtService(t: Territory) {
  if (t.kind === "nacion") return Math.round((t.facts.pgn?.deuda ?? 0) / 4);
  const credito = t.facts.oec?.creditoNeto ?? 0;
  return credito < 0 ? Math.round(Math.abs(credito) / 4) : 0;
}

export function previewQuarterTreasury(state: GameState, t: Territory) {
  const incomeQ = Math.round(state.annualIncome / 4);
  const operatingQ = Math.round(state.operatingSpend / 4);
  const debtQ = quarterlyDebtService(t);
  const { continuity } = quarterlyMargin(state, incomeQ, operatingQ, debtQ);
  // El cierre mueve predial, obras y servicios antes de liquidar. El aviso usa esa misma caja final.
  const closing = closeQuarter(state, t).treasury;
  return { closing, incomeQ, spendQ: operatingQ + debtQ + continuity };
}

function settleQuarter(state: GameState, t: Territory) {
  const incomeQ = Math.round(state.annualIncome / 4);
  const operatingQ = Math.round(state.operatingSpend / 4);
  const debtQ = quarterlyDebtService(t);
  const { continuity } = quarterlyMargin(state, incomeQ, operatingQ, debtQ);
  const opening = state.quarterOpenTreasury ?? state.treasury;
  state.treasury += incomeQ - operatingQ - debtQ - continuity;
  state.cashClose = buildCashClose(state, t, opening, incomeQ, operatingQ, debtQ, continuity);
  state.log.unshift(
    `Cierre fiscal conciliado: caja inicial ${cop(opening)}, ingresos ${cop(incomeQ)}, nómina ${cop(operatingQ)}, deuda ${cop(debtQ)}, sostenimiento ${cop(continuity)} y obras ${cop(state.quarterWorks ?? 0)}. Caja final ${cop(state.treasury)}.`,
  );
  if (state.treasury < 0) {
    state.indicators.finanzas = clamp(state.indicators.finanzas - 6);
    state.log.unshift("La caja cerró en déficit. Hay que recortar gasto o aplazar obras.");
    const floor = -Math.round(state.annualIncome * 0.1);
    if (state.treasury < floor) state.treasury = floor;
  }
  refreshCashClose(state, t);
}

function refreshCashClose(state: GameState, t: Territory) {
  if (!state.cashClose) return;
  const incomeQ = Math.round(state.annualIncome / 4);
  const operatingQ = Math.round(state.operatingSpend / 4);
  const debtQ = quarterlyDebtService(t);
  const { continuity } = quarterlyMargin(state, incomeQ, operatingQ, debtQ);
  const opening = state.quarterOpenTreasury ?? state.cashClose.opening;
  state.cashClose = buildCashClose(state, t, opening, incomeQ, operatingQ, debtQ, continuity);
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
  if (next.quarter >= mandateEnd(next)) {
    next.phase = "fin";
    learn(next, "noree");
    next.log.unshift("Cierra el cuatrienio. Rinde cuentas y no hay reelección inmediata.");
    return next;
  }
  next.quarter += 1;
  next.politicalCapital = 5;
  next.vote = makeVote(next, t, "Presupuesto anual");
  next.phase = "voto";
  return next;
}

export function fastForward(state: GameState, t: Territory): GameState {
  let next = structuredClone(state);
  next.fast = true;
  if (next.phase === "briefing" && next.cards?.length && !next.cardPick) next = chooseCardSafe(next);
  if (next.phase === "briefing") next = continueBriefing(next);
  while (next.phase === "audience") next = answerAudience(next, t, "left");
  if (next.phase === "obra") next = skipProject(next, t);
  if (next.phase === "medios") next = answerMedia(next, t, "datos");
  if (next.debate?.active) {
    next = answerDebateSafe(next, t);
  }
  if (next.pactOffer?.length && !next.pactPick) next = choosePactSafe(next, t);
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
  const nationEase = next.kind === "nacion" && next.challengeMode !== "realista" ? 10 : 0;
  const favor = clamp(next.indicators.aprobacion + nationEase + ((next.relations.concejo ?? 50) - 50) * 0.4, 18, 90) / 100;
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
  if ((next.vote.title === "Plan de Desarrollo" || next.vote.title === "Plan de Desarrollo ajustado") && next.plan) {
    next.plan = { ...next.plan, status: next.vote.passed ? "aprobado" : "rechazado" };
    if (!next.vote.passed) {
      next.politicalCapital = Math.max(0, (next.politicalCapital ?? 4) - 2);
      next.relations.concejo = clamp((next.relations.concejo ?? 50) - 8);
      next.indicators.confianza = clamp(next.indicators.confianza - 3);
      next.log.unshift("El Concejo rechazó el Plan de Desarrollo. Se pierden 2 de capital político, el Concejo queda molesto y no se abren obras nuevas hasta aprobar un plan ajustado.");
    }
  }
  if (next.vote.passed) {
    next.mandateStats = next.mandateStats ?? { clean617: 0, calmTariff: 0, votesWon: 0, audienceFullQuarters: 0 };
    next.mandateStats.votesWon += 1;
  }
  settlePotVote(next, t);
  settleReformVote(next, t);
  if (next.vote.passed) judgeMedals(next, t);
  reactToAction(next, t, "voto");
  return next;
}

export function afterVote(state: GameState, t: Territory): GameState {
  const next = structuredClone(state);
  const potVote = next.potReview?.status === "aprobado" || next.potReview?.status === "rechazado";
  const reformVote = next.reformVote?.status === "aprobado" || next.reformVote?.status === "rechazado";
  const back = reformVote ? next.reformVote?.returnPhase : potVote ? next.potReview?.returnPhase : undefined;
  next.vote = null;
  if (back && back !== "voto") {
    next.phase = back;
    if (potVote && next.potReview) next.potReview = { status: next.potReview.status };
    if (reformVote && next.reformVote) next.reformVote = { id: next.reformVote.id, status: next.reformVote.status };
    if (back === "briefing" && next.audienceIndex >= next.audiences.length) openQuarter(next, t);
    return next;
  }
  openQuarter(next, t);
  return next;
}

export function decideSocial(state: GameState, t: Territory, key: "pae" | "transporte" | "subsidiado" | "acueductoVeredal"): GameState {
  const next = structuredClone(state);
  if (t.kind !== "municipio") return next;
  next.social = next.social ?? { pae: false, transporte: false, subsidiado: false, acueductoVeredal: false };
  if (next.social[key]) {
    next.log.unshift("Ese servicio social ya quedó comprometido en este mandato.");
    return next;
  }
  const cost = Math.round(next.annualIncome * (key === "subsidiado" ? 0.012 : 0.008));
  if (next.treasury < cost) {
    next.log.unshift(`No hay caja para ese servicio social. El costo estimado es ${cop(cost)}.`);
    return next;
  }
  const fund = key === "subsidiado" ? "salud" : key === "pae" || key === "transporte" ? "educacion" : "agua";
  const blocked = chargeFund(next, t, key === "acueductoVeredal" ? "acueducto" : key === "subsidiado" ? "hospital" : "colegio", cost);
  if (blocked) {
    next.log.unshift(blocked);
    return next;
  }
  next.treasury -= cost;
  next.quarterWorks = (next.quarterWorks ?? 0) + cost;
  next.social[key] = true;
  if (key === "pae") next.indicators.educacion = clamp(next.indicators.educacion + 3);
  if (key === "transporte") next.indicators.equidad = clamp(next.indicators.equidad + 4);
  if (key === "subsidiado") next.indicators.salud = clamp(next.indicators.salud + 3);
  if (key === "acueductoVeredal") next.indicators.agua = clamp(next.indicators.agua + 4);
  next.log.unshift(`Servicio social comprometido por ${cop(cost)}. Fuente ${fundLabel(fund)}. Cifra estimada de juego, no es una asignación FUT.`);
  applyCombos(next);
  return next;
}

export function resubmitPlan(state: GameState, t: Territory): GameState {
  const next = structuredClone(state);
  if (next.plan?.status !== "rechazado" || next.phase === "voto") return next;
  next.vote = makeVote(next, t, "Plan de Desarrollo ajustado");
  next.phase = "voto";
  next.log.unshift("Se radica un Plan de Desarrollo ajustado. El Concejo vuelve a votar.");
  return next;
}

export function continueBriefing(state: GameState): GameState {
  const next = structuredClone(state);
  if (next.cards?.length && !next.cardPick) return next;
  if (next.pactOffer?.length && !next.pactPick) return next;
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

export function cofinanceMunicipality(
  state: GameState,
  t: Territory,
  muniId: string,
  name: string,
  kind: "via" | "hospital" | "acueducto",
): GameState {
  const next = structuredClone(hydrateGame(state, t));
  if (t.kind === "municipio") return next;
  next.cofinanced ??= [];
  if (next.cofinanced.some((item) => item.id === muniId)) {
    next.log.unshift(`${name} ya tiene una obra estratégica cofinanciada en este mandato.`);
    return next;
  }
  const cost = Math.round(next.annualIncome * (t.kind === "nacion" ? 0.004 : 0.025));
  if (next.treasury < cost) {
    next.log.unshift(`No hay caja para cofinanciar ${name}.`);
    return next;
  }
  next.treasury -= cost;
  next.quarterWorks = (next.quarterWorks ?? 0) + cost;
  next.cofinanced.push({ id: muniId, name, kind: t.kind === "nacion" ? "nacion" : kind });
  next.indicators.aprobacion = clamp(next.indicators.aprobacion + 3);
  next.indicators.confianza = clamp(next.indicators.confianza + 2);
  if (kind === "via") next.indicators.vias = clamp(next.indicators.vias + 3);
  if (kind === "hospital") next.indicators.salud = clamp(next.indicators.salud + 3);
  if (kind === "acueducto") next.indicators.agua = clamp(next.indicators.agua + 3);
  const label = kind === "via" ? "vía secundaria" : kind === "hospital" ? "hospital" : "acueducto";
  next.log.unshift(
    t.kind === "nacion"
      ? `La Nación cofinancia una obra estratégica en ${name} con recursos del PGN.`
      : `La gobernación cofinancia ${label} en ${name} con regalías.`,
  );
  refreshApproval(next);
  return next;
}

export function assistPotMunicipality(state: GameState, t: Territory, muniId: string, name: string): GameState {
  const next = structuredClone(hydrateGame(state, t));
  if (t.kind !== "departamento") return next;
  next.potAssisted ??= [];
  if (next.potAssisted.includes(muniId)) {
    next.log.unshift(`${name} ya recibió asistencia técnica para el POT en este mandato.`);
    return next;
  }
  const cost = Math.round(next.annualIncome * 0.012);
  if (next.treasury < cost) {
    next.log.unshift(`No hay caja para enviar asistencia técnica a ${name}.`);
    return next;
  }
  next.treasury -= cost;
  next.quarterWorks = (next.quarterWorks ?? 0) + cost;
  next.potAssisted.push(muniId);
  next.indicators.transparencia = clamp(next.indicators.transparencia + 2);
  next.indicators.aprobacion = clamp(next.indicators.aprobacion + 2);
  next.log.unshift(`La gobernación envió asistencia técnica a ${name} para actualizar el POT, PBOT o EOT.`);
  refreshApproval(next);
  return next;
}

export function pactGovernor(state: GameState, t: Territory, muniId: string, name: string, department: string): GameState {
  const next = structuredClone(hydrateGame(state, t));
  if (t.kind !== "nacion") return next;
  const deptId = muniId.slice(0, 2);
  next.pacts ??= [];
  if (next.pacts.includes(deptId)) {
    next.log.unshift(`Ya hay un pacto vigente con la gobernación de ${department}.`);
    return next;
  }
  next.pacts.push(deptId);
  next.indicators.confianza = clamp(next.indicators.confianza + 3);
  next.indicators.aprobacion = clamp(next.indicators.aprobacion + 2);
  next.log.unshift(`La Presidencia pacta con la gobernación de ${department} desde ${name}.`);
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

function choosePactSafe(state: GameState, t: Territory): GameState {
  const id = state.pactOffer?.[0];
  if (!id) return state;
  return choosePact(state, t, id);
}

export function retryVote(state: GameState, t: Territory): GameState {
  const next = structuredClone(state);
  if (!next.vote?.done || next.vote.passed) return next;
  next.voteAttempts = (next.voteAttempts ?? 0) + 1;
  next.vote = makeVote(next, t, next.vote.title);
  next.log.unshift(`Intentar de nuevo la votación. Intento ${next.voteAttempts + 1}. El Concejo vuelve a contar curules sobre el mismo texto.`);
  return next;
}

function chooseCardSafe(state: GameState): GameState {
  const id = state.cards?.[0]?.id;
  return id ? chooseCard(state, id) : state;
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
