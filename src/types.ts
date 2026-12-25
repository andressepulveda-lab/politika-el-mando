export type TerritoryKind = "municipio" | "departamento" | "nacion";
export type PlayMode = "ciudadano" | "gobernante";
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
  | "ptar";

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
  };
  challengeMode?: ChallengeMode;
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
