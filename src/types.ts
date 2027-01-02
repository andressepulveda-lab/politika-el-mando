export type TerritoryKind = "municipio" | "departamento" | "nacion";
export type PlayMode = "explorador" | "ciudadano" | "mando";
export type ChallengeMode = "estandar" | "crisis" | "realista";
export type RegionId = "andino" | "cafetero" | "caribe" | "pacifico" | "llano" | "amazonia" | "ciudad";
export type FactStatus = "oficial" | "estimado" | "faltante";

export interface FactBlock {
  value?: number | null;
  source: string;
  status: FactStatus;
  year?: number | null;
  [key: string]: unknown;
}

export interface Territory {
  id: string;
  kind: TerritoryKind;
  name: string;
  departmentId: string;
  departmentName: string;
  lat: number;
  lon: number;
  region: RegionId;
  pdet: boolean;
  pdetSubregion?: string | null;
  border: boolean;
  ruralShare: number | null;
  seats: number;
  facts: {
    population: FactBlock & { cabecera?: number | null; rural?: number | null };
    irca: (FactBlock & { nivel?: string; urbano?: number | null; rural?: number | null }) | null;
    mdm: (FactBlock & { grupo?: string }) | null;
    ley617: (FactBlock & {
      categoria?: string | null;
      limiteFuncionamientoPct?: number | null;
      icld?: number | null;
      gastosFuncionamiento?: number | null;
      gfSobreIcldPct?: number | null;
    }) | null;
    oec: (FactBlock & {
      ingresosTotales?: number | null;
      predial?: number | null;
      ica?: number | null;
      sobretasaGasolina?: number | null;
      cerveza?: number | null;
      licores?: number | null;
      cigarrillos?: number | null;
      registro?: number | null;
      vehiculos?: number | null;
      funcionamiento?: number | null;
      tributarios?: number | null;
      transferenciasCorrientes?: number | null;
      regalias?: number | null;
      cofinanciacion?: number | null;
      transferenciasNacionCapital?: number | null;
      creditoNeto?: number | null;
    }) | null;
    secop: (FactBlock & {
      contratosDesde2024?: number;
      valorDesde2024?: number;
      modalidades?: Record<string, { contratos: number; valor: number }>;
    }) | null;
    pgn?: FactBlock & {
      total: number;
      funcionamiento: number;
      deuda: number;
      inversion: number;
    };
    deudaPib?: FactBlock;
    sgpNacional?: FactBlock & {
      total: number;
      educacion: number;
      salud: number;
      agua: number;
      propositoGeneral: number;
      asignacionesEspeciales: number;
    };
  };
}

export interface Catalog {
  counts: Record<string, number | string[]>;
  sources: { id: string; name: string; url: string }[];
  territories: Territory[];
  departments: Territory[];
  nation: Territory;
}

export type IndicatorId =
  | "agua"
  | "salud"
  | "educacion"
  | "vias"
  | "seguridad"
  | "empleo"
  | "ambiente"
  | "finanzas"
  | "transparencia"
  | "confianza"
  | "equidad"
  | "clima"
  | "aprobacion";

export type GroupId =
  | "campesinos"
  | "comerciantes"
  | "transportadores"
  | "docentes"
  | "jovenes"
  | "empresarios"
  | "hogares"
  | "ambientalistas"
  | "victimas";

export type ProjectKind =
  | "acueducto"
  | "placa"
  | "hospital"
  | "colegio"
  | "solar"
  | "camaras"
  | "ptar"
  | "parque"
  | "cai"
  | "mercado";

export type ProjectStage = "licitacion" | "obra" | "terminada" | "elefante";
export type ContractMethod = "licitacion" | "abreviada" | "directa";

export interface Project {
  id: string;
  kind: ProjectKind;
  name: string;
  cost: number;
  method: ContractMethod;
  stage: ProjectStage;
  progress: number;
  quartersLeft: number;
  risk: number;
  waitMin?: 2 | 20;
  readyAt?: number;
  realDelivered?: boolean;
}

export interface Audience {
  id: string;
  character: string;
  title: string;
  body: string;
  left: string;
  right: string;
  leftHint?: string;
  rightHint?: string;
  promise?: string;
}

export interface StreetPost {
  id: string;
  outlet: string;
  handle: string;
  text: string;
  tone: "aplauso" | "reclamo" | "debate" | "viral";
  quarter: number;
}

export interface CivicPromise {
  id: string;
  character: string;
  text: string;
  kind: "placa" | "obra" | "cabildo" | "prensa" | "tramite";
  dueQuarter: number;
  kept: boolean;
  broken: boolean;
  collected: boolean;
}

export interface QuarterChallenge {
  id: string;
  title: string;
  detail: string;
  progress: number;
  done: boolean;
  claimed: boolean;
  reward: string;
}

export interface Headline {
  id: string;
  outlet: string;
  text: string;
  heat: number;
  fake: boolean;
}

export interface Capsule {
  title: string;
  body: string;
}

export interface VoteState {
  title: string;
  seats: number;
  results: Array<"si" | "no" | "abst" | "pend">;
  done: boolean;
  passed: boolean | null;
}

export type SecurityPriority = "ninguna" | "corredores" | "subregiones" | "alerta";
export type SecurityDoctrine = "equilibrio" | "ofensiva" | "sustitucion" | "derechos";
export type UtilityRegulation = "estable" | "alivio" | "ajuste";
export type SspdStatus = "estable" | "alerta" | "intervencion";

export interface SecurityState {
  fonset: number;
  fonsetRaised: number;
  patrols: number;
  cameras: number;
  prevention: number;
  extraOfficers: number;
  extraPlatoons: number;
  councils: number;
  forcePressure: number;
  humanRights: number;
  control: number;
  priority: SecurityPriority;
  recruits: number;
  taskForce: string | null;
  doctrine: SecurityDoctrine;
  alert: string | null;
  note: string | null;
}

export interface UtilitiesState {
  tariffPct: number;
  subsidy1: number;
  subsidy2: number;
  subsidy3: number;
  contribution: number;
  espHealth: number;
  fsriBalance: number;
  irca: number;
  continuity: number;
  deficitQuarters: number;
  sspd: SspdStatus;
  protest: boolean;
  pdaRounds: number;
  foes: number;
  regulation: UtilityRegulation;
  sgpFocus: boolean;
  intervened: string | null;
  note: string | null;
  applied: {
    hogares: number;
    comerciantes: number;
    empresarios: number;
    agua: number;
    finanzas: number;
  };
}

export interface CabinetState {
  spent: number;
  mandates: { name: string; area: string; cost: number; quarter: number }[];
  actions: { entity: string; kind: string; action: "capital" | "auditoria" | "cobertura"; cost: number; quarter: number }[];
  report: string[];
  note: string | null;
}

export interface GameState {
  version: 1;
  mode: PlayMode;
  territoryId: string;
  kind: TerritoryKind;
  seed: number;
  rng: number;
  quarter: number;
  phase: "briefing" | "audience" | "obra" | "medios" | "cierre" | "cabildo" | "periodico" | "voto" | "fin";
  treasury: number;
  annualIncome: number;
  icld: number;
  operatingCap: number;
  operatingSpend: number;
  tied: number;
  freeInvestment: number;
  indicators: Record<IndicatorId, number>;
  groups: Record<GroupId, number>;
  groupWeight: Record<GroupId, number>;
  projects: Project[];
  reforms: string[];
  relations: Record<string, number>;
  audiences: Audience[];
  audienceIndex: number;
  headlines: Headline[];
  mediaAnswered: boolean;
  crisis: string | null;
  climate: "neutro" | "nina" | "nino";
  mood: "calma" | "tension" | "paro";
  log: string[];
  capsules: Capsule[];
  learned: string[];
  vote: VoteState | null;
  cabildoPick: string | null;
  newspaper: { year: number; headline: string; deck: string; score: number } | null;
  fast: boolean;
  score: number;
  politicalCapital: number;
  security?: SecurityState;
  utilities?: UtilitiesState;
  cabinet?: CabinetState;
  feed?: StreetPost[];
  promises?: CivicPromise[];
  challenge?: QuarterChallenge | null;
  medals?: string[];
  medalFlash?: string | null;
  inauguration?: string | null;
  quarterFlags?: {
    audiences: number;
    mandated: boolean;
    licensed: boolean;
    mediaDatos: boolean;
    emergency?: boolean;
  };
  challengeMode?: ChallengeMode;
  /** 4 = mandato corto de un año de juego. 16 = cuatrienio. Ausente en partidas viejas: 16. */
  mandateSpan?: 4 | 16;
  tutorialDone?: boolean;
  comebackOffer?: boolean;
  comebackUsed?: boolean;
  comebackWon?: boolean;
  streak?: number;
  mandateStats?: {
    clean617: number;
    calmTariff: number;
    votesWon: number;
    audienceFullQuarters: number;
  };
  debate?: DebateState | null;
  debatesHeld?: number;
  lastDebateYear?: number;
  challengeCode?: string | null;
  living?: LivingTown;
  potReview?: {
    status: "idle" | "pending" | "aprobado" | "rechazado";
    returnPhase?: GameState["phase"];
  } | null;
  fiscalDeficit?: number;
  cofinanced?: { id: string; name: string; kind: "via" | "hospital" | "acueducto" | "nacion" }[];
  potAssisted?: string[];
  pacts?: string[];
  reformVote?: {
    id: string;
    status: "pending" | "aprobado" | "rechazado";
    returnPhase?: GameState["phase"];
  } | null;
  emergency?: EmergencyState | null;
  city?: import("./game/citySim").CityState | null;
  lugar?: import("./game/subdivisiones").LugarElegido | null;
  fundSpent?: Partial<Record<"educacion" | "salud" | "agua" | "proposito" | "sgr" | "libre", number>>;
  quarterOpenTreasury?: number;
  quarterWorks?: number;
  quarterLogros?: number;
  ayudaUsada?: boolean;
  carreraUnlocks?: string[];
  congresoAgenda?: boolean;
  cashClose?: {
    quarter: number;
    opening: number;
    income: { label: string; amount: number; source: string }[];
    detail?: { label: string; amount: number; source: string }[];
    expense: { label: string; amount: number; source: string }[];
    closing: number;
    reconciled: boolean;
  } | null;
  icldEstimated?: boolean;
  social?: {
    pae: boolean;
    transporte: boolean;
    subsidiado: boolean;
    acueductoVeredal: boolean;
  };
  plan?: {
    status: "pendiente" | "aprobado" | "rechazado";
    mdmBaseline: number;
    mdmSource: string;
    goals: { id: string; label: string; indicator: string; baseline: number; target: number; work: string }[];
  } | null;
  cards?: { id: string; title: string; detail: string }[];
  cardPick?: string | null;
  forecast?: "neutro" | "nina" | "nino" | null;
  forecastNote?: string | null;
  forecastReady?: boolean;
  rescueOffer?: "findeter" | "cofinanciacion" | null;
  rescueUsed?: boolean;
  rescueDebt?: number;
  synergyOn?: boolean;
  pactOffer?: Array<"gobernacion" | "regalias" | "cooperacion" | "app"> | null;
  pactPick?: "gobernacion" | "regalias" | "cooperacion" | "app" | null;
  pactApp?: boolean;
  pactRegalias?: boolean;
  comboFlash?: string | null;
  combos?: string[];
  barrioNeeds?: {
    agua: number;
    empleo: number;
    salud: number;
    seguridad: number;
    protest: boolean;
    note: string | null;
  };
  voteAttempts?: number;
  scoreTrail?: number[];
  pueblo?: import("./game/pueblo").PuebloState | null;
}

export type EmergencyStep = "detectar" | "disenar" | "revisar" | "impacto" | "responder" | "informe";
export type CrisisKind =
  | "inundacion"
  | "deslizamiento"
  | "paro"
  | "agua"
  | "apagon"
  | "dengue"
  | "inseguridad"
  | "desplazamiento"
  | "basuras"
  | "huecos"
  | "mineria"
  | "fiscal"
  | "vendaval"
  | "incendio";
export type DivertSide = "norte" | "sur" | "oriente" | "occidente" | "alterna";

export interface SituationAction {
  id: string;
  label: string;
}

export interface EmergencyMark {
  id: string;
  name: string;
  lat: number;
  lng: number;
  role: string;
}

export interface EmergencyPoint {
  lat: number;
  lng: number;
}

export interface EmergencyPlan {
  closeRisk: boolean;
  shelterId: string | null;
  shelterName: string | null;
  route: EmergencyPoint[];
  divert: DivertSide | null;
  vehiclesNegotiated: boolean;
  source: "mapa" | "orden" | "mixto";
  actions: string[];
  marks: EmergencyMark[];
}

export interface EmergencyEstimate {
  cost: number;
  extraMin: number;
  travelMin: number;
  baseMin: number;
}

export interface EmergencyReport {
  families: number;
  travelMin: number;
  extraMin: number;
  cost: number;
  classDaysLost: number;
  ending: "a_tiempo" | "aplazado";
  approval: number;
  summary: string;
}

export interface RouteStep {
  id: string;
  label: string;
  norm: string;
  help: string;
  skipConsequence: string;
}

export interface DecisionOption {
  id: "institucional" | "operativo" | "minimo";
  title: string;
  sacrifice: string;
  costMin: number;
  costMax: number;
  cost: number;
  timeMin: number;
  timeMax: number;
  peopleMin: number;
  peopleMax: number;
  legalRisk: "bajo" | "medio" | "alto";
  trustMin: number;
  trustMax: number;
}

export interface AttemptSnapshot {
  attempt: number;
  kind: CrisisKind;
  strategy: string;
  actions: string[];
  routeDone: string[];
  skipped: string[];
  cost: number;
  families: number;
  travelMin: number;
  approval: number;
  legalFinding: string | null;
  summary: string;
}

export interface DecisionNote {
  day: number;
  minute: number;
  text: string;
}

export interface EmergencyCrisis {
  kind: CrisisKind;
  title: string;
  riskName: string;
  riskLat: number;
  riskLng: number;
  waterName: string | null;
  roadName: string | null;
  schoolName: string | null;
  hospitalName: string | null;
  coordinatorLine: string;
  fictionalNote: string;
  character: string;
  characterRole: string;
  designHint: string;
  pressQuestion: string;
  promiseAsker: string;
  promiseText: string;
  impactTimely: string;
  impactDelayed: string;
  required: string[];
  actions: SituationAction[];
  adaptNote: string | null;
  fuente: string | null;
  veces: number | null;
  anios: number[];
  evidencia: string | null;
  peopleLabel: string;
  timeLabel: string;
  daysLabel: string;
}

export interface EmergencyState {
  rulesVersion: string;
  challengeCode: string;
  territoryId: string;
  quarter: number;
  seed: number;
  rng: number;
  budgetStart: number;
  budget: number;
  population: number;
  approval: number;
  day: number;
  minute: number;
  paused: boolean;
  speed: 1 | 2 | 4;
  step: EmergencyStep;
  mapSource: "osm" | "aproximado" | "cargando";
  mapNote: string;
  fetchedAt: string | null;
  crisis: EmergencyCrisis | null;
  pendingKind: CrisisKind | null;
  situationChoice: "semilla" | "jugador";
  eligible: CrisisKind[];
  riskProfile?: import("./game/riesgosReales").RiskProfile | null;
  plan: EmergencyPlan;
  estimate: EmergencyEstimate | null;
  routeDone: string[];
  options: DecisionOption[];
  chosenOption: DecisionOption["id"] | null;
  legalFinding: string | null;
  attempts: AttemptSnapshot[];
  decisionLog: DecisionNote[];
  charged: boolean;
  delayed: boolean;
  routeCut: boolean;
  familiesArrived: number;
  promise: { text: string; dueDay: number; kept: boolean | null; answer: string | null } | null;
  pressAsked: boolean;
  pressAnswer: string | null;
  rectorAsked: boolean;
  report: EmergencyReport | null;
  orders: string[];
  log: string[];
  eventSeq: string[];
  fired: string[];
  open: boolean;
  completed: boolean;
  lastOrderHint: string | null;
  mapBefore?: string | null;
  mapAfter?: string | null;
}

export type LivingBuildingId = "salud" | "colegio" | "agua" | "via" | "cai" | "mercado" | "solar" | "parque";
export type LivingPlotRole = "build" | "plaza" | "sede" | "home" | "nature" | "river";
export type SoilClass = "urbano" | "expansion" | "rural" | "proteccion";
export type LivingHarvest = "caja" | "aprobacion" | "agua" | "orden" | "salud" | "educacion" | "vias" | "ambiente";

export interface LivingPlot {
  id: string;
  col: number;
  row: number;
  role: LivingPlotRole;
  building: LivingBuildingId | null;
  level: number;
  targetLevel: number;
  stage: "empty" | "obra" | "lista" | "elefante";
  progress: number;
  quartersLeft: number;
  harvestReady: boolean;
  growth: number;
  zone: SoilClass;
  projectId?: string;
}

export interface LivingTown {
  plots: LivingPlot[];
  level: 1 | 2 | 3 | 4;
  grown: number;
  zoneSeed?: string;
  zoneCustom?: boolean;
}

export interface DebateState {
  active: boolean;
  round: number;
  reason: string;
  citerName: string;
  citerRole: string;
  line: string;
  independentMood: number;
  answers: string[];
  result: "superado" | "desgaste" | "censura" | null;
}
