import { clamp } from "../format";
import type { GameState, SecurityDoctrine, SecurityPriority, SecurityState, Territory } from "../types";

const POLICE_RATIO: Record<string, number> = {
  Especial: 280,
  Primera: 320,
  Segunda: 360,
  Tercera: 400,
  Cuarta: 450,
  Quinta: 520,
  Sexta: 640,
};

const BRIGADE: Record<string, string> = {
  "05": "Cuarta Brigada",
  "08": "Segunda Brigada",
  "11": "Décima Tercera Brigada",
  "13": "Primera Brigada de Infantería de Marina, con apoyo de la Segunda Brigada",
  "15": "Primera Brigada",
  "17": "Octava Brigada",
  "18": "Décima Segunda Brigada",
  "19": "Vigésima Novena Brigada",
  "20": "Décima Brigada",
  "23": "Décima Primera Brigada",
  "25": "Décima Tercera Brigada",
  "27": "Décima Quinta Brigada",
  "41": "Novena Brigada",
  "44": "Décima Brigada",
  "47": "Primera División",
  "50": "Cuarta División",
  "52": "Vigésima Tercera Brigada",
  "54": "Trigésima Brigada",
  "63": "Octava Brigada",
  "66": "Octava Brigada",
  "68": "Quinta Brigada",
  "70": "Primera Brigada de Infantería de Marina",
  "73": "Sexta Brigada",
  "76": "Tercera Brigada",
  "81": "Décima Octava Brigada",
  "85": "Décima Sexta Brigada",
  "86": "Vigésima Séptima Brigada",
  "88": "Comando Específico de San Andrés y Providencia",
  "91": "Vigésima Sexta Brigada",
  "94": "Vigésima Octava Brigada",
  "95": "Vigésima Segunda Brigada",
  "97": "Trigésima Primera Brigada",
  "99": "Vigésima Octava Brigada",
};

const METRO: Record<string, string> = {
  "05": "Policía Metropolitana del Valle de Aburrá",
  "08": "Policía Metropolitana de Barranquilla",
  "11": "Policía Metropolitana de Bogotá",
  "13": "Policía Metropolitana de Cartagena",
  "54": "Policía Metropolitana de Cúcuta",
  "66": "Policía Metropolitana de Pereira",
  "68": "Policía Metropolitana de Bucaramanga",
  "76": "Policía Metropolitana de Santiago de Cali",
};

export const NATIONAL_FORCE = {
  militares: 220_000,
  policia: 160_000,
  note: "Cifras aproximadas de referencia para el juego: cerca de 220.000 en Fuerzas Militares y 160.000 en Policía Nacional.",
};

export const REGIONS = [
  { id: "andina", name: "Andina", share: 0.4 },
  { id: "caribe", name: "Caribe", share: 0.22 },
  { id: "pacifico", name: "Pacífico", share: 0.14 },
  { id: "orinoquia", name: "Orinoquía", share: 0.13 },
  { id: "amazonia", name: "Amazonía", share: 0.11 },
] as const;

export interface ForcePicture {
  policeLabel: string;
  officers: number;
  quadrants: number;
  stations: number;
  armyLabel: string;
  platoons: number;
  metro: string | null;
  estimated: boolean;
}

function population(t: Territory) {
  return t.facts.population.value ?? 20_000;
}

function category(t: Territory) {
  return t.facts.ley617?.categoria ?? (t.kind === "municipio" ? "Sexta" : "Especial");
}

export function armyUnit(t: Territory) {
  if (t.id === "76147") return "Batallón de Infantería N.° 23 Vencedores · Tercera Brigada";
  const brigade = BRIGADE[t.departmentId] ?? "Brigada con jurisdicción territorial";
  if (t.kind === "municipio") return `${brigade} · apoyo rural y de vías en ${t.name}`;
  if (t.kind === "departamento") return `${brigade} · ${t.name}`;
  return "Ejército Nacional, Armada y Fuerza Aeroespacial";
}

export function forcePicture(t: Territory, security: SecurityState): ForcePicture {
  const pop = population(t);
  if (t.kind === "nacion") {
    return {
      policeLabel: "Policía Nacional",
      officers: NATIONAL_FORCE.policia + security.recruits,
      quadrants: 0,
      stations: 0,
      armyLabel: "Fuerzas Militares",
      platoons: NATIONAL_FORCE.militares,
      metro: null,
      estimated: false,
    };
  }

  const ratio = t.kind === "departamento" ? 380 : (POLICE_RATIO[category(t)] ?? 640);
  let officers = Math.round(pop / ratio);
  if (t.pdet) officers = Math.round(officers * 1.18);
  if (t.border) officers = Math.round(officers * 1.08);
  officers = Math.max(t.kind === "municipio" ? 8 : 400, officers) + security.extraOfficers;

  const quadrants = Math.max(1, Math.round(officers / 10));
  const stations = t.kind === "departamento"
    ? Math.max(8, Math.round(pop / 90_000))
    : Math.max(1, Math.round(pop / 45_000));
  const platoons = (t.kind === "departamento"
    ? Math.max(4, Math.round(pop / 280_000))
    : Math.max(1, (category(t) === "Sexta" || category(t) === "Quinta" ? 1 : 2) + (t.pdet ? 2 : 0) + ((t.ruralShare ?? 0) > 0.35 ? 1 : 0)))
    + security.extraPlatoons;

  return {
    policeLabel: t.kind === "departamento" ? `Departamento de Policía ${t.name}` : `Policía Nacional en ${t.name}`,
    officers,
    quadrants,
    stations,
    armyLabel: armyUnit(t),
    platoons,
    metro: t.kind === "departamento" ? METRO[t.id] ?? null : METRO[t.departmentId] && (t.id.endsWith("001") || t.id === "11001") ? METRO[t.departmentId] : null,
    estimated: true,
  };
}

export function fonsetCost(t: Territory, kind: "patrullas" | "camaras" | "prevencion" | "prioridad" | "estacion") {
  const income = t.kind === "nacion" ? (t.facts.pgn?.total ?? 1) : (t.facts.oec?.ingresosTotales ?? 12_000_000_000);
  const share = kind === "prioridad" || kind === "estacion" ? 0.006 : 0.004;
  return Math.max(60_000_000, Math.round(income * share));
}

export function createSecurity(t: Territory): SecurityState {
  const income = t.kind === "nacion" ? (t.facts.pgn?.total ?? 546_975_198_920_436) : (t.facts.oec?.ingresosTotales ?? 12_000_000_000);
  const risk = t.pdet || t.border ? 42 : 58;
  return {
    fonset: Math.round(income * 0.012),
    fonsetRaised: 0,
    patrols: 0,
    cameras: 0,
    prevention: t.pdet ? 28 : 36,
    extraOfficers: 0,
    extraPlatoons: 0,
    councils: 0,
    forcePressure: 18,
    humanRights: 72,
    control: risk,
    priority: "ninguna",
    recruits: 0,
    taskForce: null,
    doctrine: "equilibrio",
    alert: t.pdet ? "Territorio PDET: el consejo de seguridad debe vigilar el orden público." : null,
    note: null,
  };
}

export function accrueFonset(state: GameState, contractValue: number) {
  if (!state.security) return;
  const levy = Math.round(contractValue * 0.05);
  state.security.fonset += levy;
  state.security.fonsetRaised += levy;
  state.log.unshift(`FONSET recibió ${levy.toLocaleString("es-CO")} pesos, el 5% de la obra pública (Ley 418 de 1997).`);
}

function spendFonset(state: GameState, cost: number, label: string) {
  const security = state.security!;
  if (security.fonset < cost) {
    security.note = `El FONSET no alcanza para ${label}. Saldo disponible insuficiente.`;
    return false;
  }
  security.fonset -= cost;
  return true;
}

function refreshAlert(state: GameState, t: Territory) {
  const security = state.security!;
  if (state.indicators.seguridad < 42 || security.control < 40) {
    security.alert = `Alerta de orden público en ${t.name}. El pie de fuerza y la prevención no están alcanzando.`;
  } else if (security.forcePressure > 62 && security.prevention < 34) {
    security.alert = "El uso repetido de fuerza, sin prevención social, está tensionando derechos humanos y legitimidad.";
  } else if (t.pdet && security.control < 50) {
    security.alert = "Territorio PDET: el consejo de seguridad debe vigilar el orden público.";
  } else {
    security.alert = null;
  }
}

export function investSecurity(
  state: GameState,
  t: Territory,
  action: "patrullas" | "camaras" | "prevencion" | "consejo" | "ejercito" | "prioridad" | "estacion" | "refuerzo" | "incorporar" | "despliegue" | "doctrina",
  choice?: string,
): GameState {
  const next = structuredClone(state);
  const security = next.security ?? createSecurity(t);
  next.security = security;

  if (action === "patrullas" || action === "camaras" || action === "prevencion") {
    const cost = fonsetCost(t, action);
    const label = action === "patrullas" ? "patrullas y motos" : action === "camaras" ? "cámaras y drones" : "prevención social";
    if (!spendFonset(next, cost, label)) return next;
    if (action === "patrullas") {
      security.patrols += 1;
      next.indicators.seguridad = clamp(next.indicators.seguridad + 4);
      security.control = clamp(security.control + 5);
      security.note = "La dotación de patrullas mejora la respuesta operativa y baja la presión de hurto y extorsión. No gastó Capital Político.";
    } else if (action === "camaras") {
      security.cameras += 1;
      next.indicators.seguridad = clamp(next.indicators.seguridad + 3);
      next.indicators.confianza = clamp(next.indicators.confianza + 1);
      security.note = "Cámaras y drones acortan el tiempo de reacción. El FONSET pagó la inversión.";
    } else {
      security.prevention = clamp(security.prevention + 12);
      next.indicators.confianza = clamp(next.indicators.confianza + 3);
      next.groups.jovenes = clamp(next.groups.jovenes + 3);
      next.groups.hogares = clamp(next.groups.hogares + 2);
      security.note = "Iluminación, entornos escolares y casas de justicia bajan la violencia con el tiempo y suben la confianza.";
    }
    next.headlines = touchHeadline(next, `FONSET invierte en ${label} en ${t.name}.`, 58);
  }

  if (action === "consejo" || action === "ejercito" || action === "refuerzo") {
    if ((next.politicalCapital ?? 0) <= 0) {
      security.note = "No queda Capital Político este trimestre para convocar el consejo o pedir refuerzo.";
      return next;
    }
    next.politicalCapital = Math.max(0, (next.politicalCapital ?? 4) - 1);
    const bond = next.relations.enlace ?? 50;
    const granted = bond >= 42 || security.councils === 0;
    security.councils += 1;
    security.forcePressure = clamp(security.forcePressure + 14);
    if (!granted) {
      security.note = "La Nación o la Gobernación no envió el refuerzo. La relación institucional está débil y el consejo gastó Capital Político.";
      next.indicators.confianza = clamp(next.indicators.confianza - 2);
      next.headlines = touchHeadline(next, `El consejo de seguridad de ${t.name} pidió refuerzo y no llegó completo.`, 66);
    } else if (action === "ejercito") {
      security.extraPlatoons += 1;
      security.extraOfficers += t.kind === "municipio" ? 12 : 40;
      security.control = clamp(security.control + 7);
      next.indicators.seguridad = clamp(next.indicators.seguridad + 5);
      security.note = "Llegó patrullaje mixto con el Ejército. Sube el control territorial; si se repite sin prevención, pesa sobre derechos humanos.";
      next.headlines = touchHeadline(next, `${t.name} activa patrullaje mixto con el Ejército.`, 64);
    } else {
      const extra = t.kind === "nacion" ? 0 : t.kind === "departamento" ? 80 : 18;
      security.extraOfficers += extra;
      security.control = clamp(security.control + 6);
      next.indicators.seguridad = clamp(next.indicators.seguridad + 4);
      security.note = t.kind === "departamento"
        ? "MinDefensa envió refuerzo al departamento. El gobernador actúa como agente del Presidente para el orden público."
        : "La Policía Nacional reforzó cuadrantes. El alcalde, como jefe de policía, pidió el apoyo en consejo de seguridad.";
      next.headlines = touchHeadline(next, `${t.name} recibe refuerzo de pie de fuerza.`, 60);
    }
    if (security.councils >= 3 && security.prevention < 40) {
      security.humanRights = clamp(security.humanRights - 8);
      next.indicators.confianza = clamp(next.indicators.confianza - 4);
      next.groups.victimas = clamp(next.groups.victimas - 4);
      security.note = `${security.note} El uso seguido de fuerza sin prevención social tensiona derechos humanos y legitimidad.`;
    }
  }

  if (action === "prioridad" || action === "estacion") {
    const cost = fonsetCost(t, action);
    if (!spendFonset(next, cost, action === "prioridad" ? "la prioridad territorial" : "la cofinanciación")) return next;
    if (action === "prioridad") {
      const priority = (choice as SecurityPriority) || "corredores";
      security.priority = priority;
      security.control = clamp(security.control + 4);
      next.indicators.seguridad = clamp(next.indicators.seguridad + 3);
      if (priority === "corredores") next.indicators.vias = clamp(next.indicators.vias + 2);
      security.note = priority === "corredores"
        ? "El FONSET departamental priorizó corredores viales."
        : priority === "subregiones"
          ? "El FONSET departamental priorizó subregiones críticas."
          : "El FONSET departamental priorizó municipios en alerta.";
    } else {
      security.cameras += 1;
      security.control = clamp(security.control + 3);
      next.indicators.seguridad = clamp(next.indicators.seguridad + 2);
      security.note = "La gobernación cofinanció estación y tecnología de seguridad.";
    }
    next.headlines = touchHeadline(next, `${t.name} mueve el FONSET hacia ${security.note?.toLowerCase() ?? "seguridad"}.`, 54);
  }

  if (action === "incorporar") {
    const cost = Math.round(next.annualIncome * 0.003);
    if (next.treasury < cost) {
      security.note = "El PGN no tiene caja libre suficiente para incorporar nuevos uniformados este trimestre.";
      return next;
    }
    next.treasury -= cost;
    security.recruits += 4_000;
    next.indicators.seguridad = clamp(next.indicators.seguridad + 3);
    next.indicators.finanzas = clamp(next.indicators.finanzas - 1);
    security.note = "Se incorporan 4.000 uniformados. El gasto entra al PGN de Defensa y la caja nacional baja.";
    next.headlines = touchHeadline(next, "La Nación incorpora nuevos uniformados con cargo al presupuesto de Defensa.", 62);
  }

  if (action === "despliegue") {
    if ((next.politicalCapital ?? 0) <= 0) {
      security.note = "No queda Capital Político para ordenar un despliegue.";
      return next;
    }
    next.politicalCapital -= 1;
    security.taskForce = choice || "Pacífico";
    security.forcePressure = clamp(security.forcePressure + 10);
    security.control = clamp(security.control + 6);
    next.indicators.seguridad = clamp(next.indicators.seguridad + 5);
    security.note = `Se despliega una Fuerza de Tarea hacia ${security.taskForce}. El control sube en esa región.`;
    next.headlines = touchHeadline(next, `Fuerza de Tarea desplegada hacia ${security.taskForce}.`, 70);
  }

  if (action === "doctrina") {
    const doctrine = (choice as SecurityDoctrine) || "equilibrio";
    security.doctrine = doctrine;
    if (doctrine === "ofensiva") {
      next.indicators.seguridad = clamp(next.indicators.seguridad + 4);
      security.humanRights = clamp(security.humanRights - 5);
      security.forcePressure = clamp(security.forcePressure + 8);
      security.note = "La prioridad pasa a la ofensiva militar y policial. El orden mejora rápido y la legitimidad queda más expuesta.";
    } else if (doctrine === "sustitucion") {
      next.indicators.empleo = clamp(next.indicators.empleo + 3);
      next.indicators.confianza = clamp(next.indicators.confianza + 2);
      security.prevention = clamp(security.prevention + 6);
      security.note = "La prioridad pasa a sustitución e inversión social. El efecto en seguridad es más lento y más estable.";
    } else if (doctrine === "derechos") {
      security.humanRights = clamp(security.humanRights + 6);
      next.indicators.confianza = clamp(next.indicators.confianza + 3);
      next.groups.victimas = clamp(next.groups.victimas + 4);
      security.note = "La prioridad pasa a derechos humanos. Sube la legitimidad y se modera el uso de la fuerza.";
    } else {
      security.note = "Se mantiene el equilibrio entre fuerza, inversión social y derechos humanos.";
    }
    next.headlines = touchHeadline(next, `Cambia el balance de seguridad: ${security.note}`, 57);
  }

  refreshAlert(next, t);
  next.log.unshift(security.note ?? "Decisión de seguridad registrada.");
  return next;
}

export function tickSecurity(state: GameState, t: Territory) {
  const security = state.security ?? createSecurity(t);
  state.security = security;
  const preventionGain = security.prevention >= 48 ? 2 : security.prevention >= 36 ? 1 : 0;
  state.indicators.seguridad = clamp(state.indicators.seguridad + preventionGain + (security.patrols > 0 ? 1 : 0) - (t.pdet ? 1 : 0));
  if (security.prevention >= 48) state.indicators.confianza = clamp(state.indicators.confianza + 1);
  if (security.forcePressure > 55 && security.prevention < 36) {
    security.humanRights = clamp(security.humanRights - 3);
    state.indicators.confianza = clamp(state.indicators.confianza - 2);
  }
  security.forcePressure = clamp(security.forcePressure - 4);
  security.control = clamp(security.control + (state.indicators.seguridad - 50) * 0.04);
  refreshAlert(state, t);
  if (security.alert && !state.crisis) state.crisis = security.alert;
}

function touchHeadline(state: GameState, text: string, heat: number) {
  const rest = state.headlines.filter((item) => item.id !== "seg");
  return [{ id: "seg", outlet: "Radar de orden público", text, heat, fake: false }, ...rest].slice(0, 4);
}
