import { clamp, cop } from "../format";
import type { GameState, Territory, UtilitiesState, UtilityRegulation } from "../types";
import { officialProviders, type SecretariasCatalog } from "./secretarias";

export interface ProviderCard {
  name: string;
  service: string;
  known: boolean;
}

const KNOWN: Record<string, ProviderCard[]> = {
  "76147": [
    { name: "Emcartago", service: "Acueducto, alcantarillado y aseo", known: true },
    { name: "Celsia", service: "Energía en el Valle del Cauca", known: true },
  ],
  "76001": [
    { name: "EMCALI", service: "Acueducto, energía y telecomunicaciones", known: true },
  ],
  "05001": [
    { name: "EPM", service: "Acueducto, alcantarillado, aseo y energía", known: true },
  ],
  "11001": [
    { name: "EAAB", service: "Acueducto y alcantarillado", known: true },
    { name: "Enel", service: "Energía", known: true },
  ],
  "08001": [
    { name: "Triple A", service: "Acueducto, alcantarillado y aseo", known: true },
    { name: "Air-e", service: "Energía", known: true },
  ],
  "13001": [
    { name: "Aguas de Cartagena", service: "Acueducto y alcantarillado", known: true },
    { name: "Afinia", service: "Energía", known: true },
  ],
  "66001": [
    { name: "Aguas y Aguas", service: "Acueducto y alcantarillado", known: true },
    { name: "EEP", service: "Energía de Pereira", known: true },
  ],
  "68001": [
    { name: "AMB", service: "Acueducto de Bucaramanga", known: true },
    { name: "ESSA", service: "Energía", known: true },
  ],
  "27001": [
    { name: "EPQ", service: "Servicios públicos de Quibdó", known: true },
  ],
  "76109": [
    { name: "Hidropacífico", service: "Acueducto", known: true },
    { name: "SAAB", service: "Aseo y saneamiento", known: true },
  ],
};

const DEPARTMENT_WATER: Record<string, string> = {
  "76": "Acuavalle",
  "05": "Aguas de Antioquia",
};

export function providersFor(t: Territory, catalog?: SecretariasCatalog | null): ProviderCard[] {
  const official = officialProviders(t, catalog ?? null);
  if (official.length) {
    return official.map((item) => ({
      name: item.nombre,
      service: "Servicios públicos verificados en el portal .gov.co",
      known: true,
    }));
  }
  if (t.kind === "nacion") {
    return [
      { name: "Prestadores vigilados por la SSPD", service: "Acueducto, alcantarillado, aseo, energía y gas", known: true },
      { name: "Air-e y Afinia", service: "Energía en la Costa, seguimiento nacional", known: true },
    ];
  }
  if (t.kind === "departamento") {
    return [
      { name: DEPARTMENT_WATER[t.id] ?? `Empresa departamental de aguas de ${t.name}`, service: "Plan Departamental de Aguas", known: Boolean(DEPARTMENT_WATER[t.id]) },
      { name: `Prestadores municipales de ${t.name}`, service: "Acueducto, alcantarillado y aseo", known: false },
    ];
  }
  return KNOWN[t.id] ?? [
    { name: `E.S.P. Municipal de ${t.name}`, service: "Acueducto, alcantarillado y aseo", known: false },
    { name: `Comercializador regional de ${t.departmentName}`, service: "Energía", known: false },
  ];
}

function households(t: Territory) {
  const pop = t.facts.population.value ?? 20_000;
  return Math.max(800, Math.round(pop / 3.4));
}

const FSRI_BASE = { subsidy1: 50, subsidy2: 30, subsidy3: 10, contribution: 15 };

export function fsriOf(t: Territory, policy: Pick<UtilitiesState, "subsidy1" | "subsidy2" | "subsidy3" | "contribution">) {
  const homes = households(t);
  const bill = 52_000;
  const subsidy = homes * 12 * bill * (
    0.22 * policy.subsidy1 / 100
    + 0.32 * policy.subsidy2 / 100
    + 0.24 * policy.subsidy3 / 100
  );
  const contribution = homes * 12 * bill * (0.12 + 0.1) * policy.contribution / 100;
  return Math.round(contribution - subsidy);
}

export function fsriPlayBalance(t: Territory, policy: Pick<UtilitiesState, "subsidy1" | "subsidy2" | "subsidy3" | "contribution">) {
  return fsriOf(t, policy) - fsriOf(t, FSRI_BASE);
}

function baseHealth(t: Territory) {
  const irca = t.facts.irca?.value ?? (t.kind === "nacion" ? 12 : 18);
  return clamp(68 - irca * 0.35 - (t.pdet ? 8 : 0));
}

export function createUtilities(t: Territory): UtilitiesState {
  const policy = { subsidy1: 50, subsidy2: 30, subsidy3: 10, contribution: 15 };
  const irca = t.facts.irca?.value ?? (t.pdet ? 28 : 12);
  return {
    tariffPct: 0,
    ...policy,
    espHealth: baseHealth(t),
    fsriBalance: fsriPlayBalance(t, policy),
    irca,
    continuity: clamp(94 - irca * 0.25 - (t.ruralShare ?? 0.2) * 8),
    deficitQuarters: 0,
    sspd: "estable",
    protest: false,
    pdaRounds: 0,
    foes: 12,
    regulation: "estable",
    sgpFocus: false,
    intervened: null,
    note: null,
    applied: { hogares: 0, comerciantes: 0, empresarios: 0, agua: 0, finanzas: 0 },
  };
}

function policyEffect(state: UtilitiesState) {
  const tariff = state.tariffPct;
  const subsidyRelief = (state.subsidy1 - 50) * 0.08 + (state.subsidy2 - 30) * 0.05 + (state.subsidy3 - 10) * 0.04;
  const contributionBite = (state.contribution - 15) * 0.35;
  return {
    hogares: clampDelta(-tariff * 0.55 + subsidyRelief * 4),
    comerciantes: clampDelta(-tariff * 0.25 - contributionBite),
    empresarios: clampDelta(-contributionBite * 1.2 - Math.max(0, tariff) * 0.15),
    agua: clampDelta(tariff * 0.22),
    finanzas: clampDelta(tariff * 0.12 - Math.max(0, -state.fsriBalance) / 8_000_000_000),
  };
}

function clampDelta(value: number) {
  return Math.max(-18, Math.min(18, value));
}

function applyPolicyDelta(game: GameState, utilities: UtilitiesState) {
  const next = policyEffect(utilities);
  const prev = utilities.applied;
  game.groups.hogares = clamp(game.groups.hogares + next.hogares - prev.hogares);
  game.groups.comerciantes = clamp(game.groups.comerciantes + next.comerciantes - prev.comerciantes);
  game.groups.empresarios = clamp(game.groups.empresarios + next.empresarios - prev.empresarios);
  game.indicators.agua = clamp(game.indicators.agua + next.agua - prev.agua);
  game.indicators.finanzas = clamp(game.indicators.finanzas + next.finanzas - prev.finanzas);
  utilities.applied = next;
}

function refreshUtilityFlags(game: GameState, t: Territory, utilities: UtilitiesState) {
  utilities.fsriBalance = fsriPlayBalance(t, utilities);
  utilities.espHealth = clamp(
    baseHealth(t)
    + utilities.tariffPct * 0.7
    + utilities.pdaRounds * 3
    + (utilities.regulation === "ajuste" ? 4 : utilities.regulation === "alivio" ? -3 : 0)
    - (utilities.fsriBalance < 0 ? 8 : 0)
    - (utilities.tariffPct < 0 ? 6 : 0),
  );
  const officialIrca = t.facts.irca?.value ?? (t.pdet ? 28 : 12);
  utilities.irca = clamp(officialIrca - utilities.tariffPct * 0.08 - utilities.pdaRounds * 0.8 + (utilities.espHealth < 40 ? 6 : 0), 0, 80);
  utilities.continuity = clamp(96 - utilities.irca * 0.28 - (utilities.espHealth < 45 ? 8 : 0) + utilities.pdaRounds, 55, 99);
  utilities.protest = utilities.tariffPct >= 12 || (utilities.tariffPct >= 8 && utilities.subsidy1 < 40);
  if (utilities.sspd === "intervencion" && utilities.espHealth >= 42 && utilities.deficitQuarters === 0 && utilities.irca < 35) {
    utilities.sspd = "alerta";
  }
  if (utilities.sspd !== "intervencion") {
    utilities.sspd = utilities.espHealth < 40 || utilities.irca >= 35 || utilities.continuity < 78 || utilities.deficitQuarters >= 2 ? "alerta" : "estable";
  }
  if (utilities.protest) {
    game.mood = game.indicators.aprobacion < 42 ? "paro" : "tension";
  }
}

export function setUtilityPolicy(
  state: GameState,
  t: Territory,
  patch: Partial<Pick<UtilitiesState, "tariffPct" | "subsidy1" | "subsidy2" | "subsidy3" | "contribution" | "foes" | "regulation">>,
): GameState {
  const next = structuredClone(state);
  const utilities = next.utilities ?? createUtilities(t);
  next.utilities = utilities;
  if (patch.tariffPct != null) utilities.tariffPct = clamp(Math.round(patch.tariffPct), -10, 25);
  if (patch.subsidy1 != null) utilities.subsidy1 = clamp(Math.round(patch.subsidy1), 0, 70);
  if (patch.subsidy2 != null) utilities.subsidy2 = clamp(Math.round(patch.subsidy2), 0, 40);
  if (patch.subsidy3 != null) utilities.subsidy3 = clamp(Math.round(patch.subsidy3), 0, 15);
  if (patch.contribution != null) utilities.contribution = clamp(Math.round(patch.contribution), 0, 20);
  if (patch.foes != null) utilities.foes = clamp(Math.round(patch.foes), 0, 40);
  if (patch.regulation) utilities.regulation = patch.regulation;
  refreshUtilityFlags(next, t, utilities);
  applyPolicyDelta(next, utilities);
  if (utilities.protest) {
    utilities.note = "El alza de tarifas ya se siente en el bolsillo. Hay riesgo de protesta y el radar de medios lo está mirando.";
    next.headlines = touchHeadline(next, `En ${t.name} crece el malestar por la tarifa de servicios públicos.`, 74);
  } else if (utilities.fsriBalance < 0 && utilities.tariffPct <= 0) {
    utilities.note = "Los subsidios no están fondeados del todo. El Fondo de Solidaridad queda en déficit y la E.S.P. pierde caja.";
    next.headlines = touchHeadline(next, `El fondo de subsidios de ${t.name} queda corto frente a la tarifa congelada.`, 58);
  } else {
    utilities.note = "La tarifa y los subsidios quedaron ajustados. La caja de la E.S.P. y el bolsillo ciudadano se mueven en sentidos opuestos.";
  }
  if (utilities.sspd === "alerta") {
    next.headlines = touchHeadline(next, `Superservicios enciende alerta sobre la E.S.P. de ${t.name}.`, 68);
  }
  next.log.unshift(utilities.note);
  return next;
}

export function actUtilities(
  state: GameState,
  t: Territory,
  action: "pda" | "plantas" | "apoyo" | "sgp" | "intervenir",
  choice?: string,
): GameState {
  const next = structuredClone(state);
  const utilities = next.utilities ?? createUtilities(t);
  next.utilities = utilities;

  if (action === "pda" || action === "plantas" || action === "apoyo") {
    const cost = Math.round(next.annualIncome * (action === "apoyo" ? 0.008 : 0.012));
    if (next.treasury < cost) {
      utilities.note = "No hay caja suficiente para esa cofinanciación del Plan Departamental de Aguas.";
      return next;
    }
    next.treasury -= cost;
    utilities.pdaRounds += 1;
    if (action === "pda") {
      next.indicators.agua = clamp(next.indicators.agua + 4);
      next.indicators.equidad = clamp(next.indicators.equidad + 3);
      utilities.note = "El PDA cofinancia acueductos rurales. La caja departamental baja y el agua veredal mejora.";
    } else if (action === "plantas") {
      next.indicators.agua = clamp(next.indicators.agua + 3);
      next.indicators.ambiente = clamp(next.indicators.ambiente + 3);
      utilities.note = "Se cofinancian plantas de tratamiento. Mejora el saneamiento y baja la presión ambiental.";
    } else {
      next.indicators.agua = clamp(next.indicators.agua + 2);
      next.groups.hogares = clamp(next.groups.hogares + 3);
      utilities.note = "Hay apoyo tarifario a municipios de categoría 5 y 6. Los hogares sienten el alivio y la gobernación pone caja.";
    }
    next.headlines = touchHeadline(next, `${t.name} mueve el Plan Departamental de Aguas.`, 56);
  }

  if (action === "sgp") {
    if ((next.politicalCapital ?? 0) <= 0) {
      utilities.note = "No queda Capital Político para priorizar el giro de agua potable.";
      return next;
    }
    next.politicalCapital -= 1;
    utilities.sgpFocus = true;
    next.indicators.agua = clamp(next.indicators.agua + 3);
    utilities.note = "Se prioriza el SGP de Agua Potable y Saneamiento Básico. Esa plata sigue atada: no pasa a caja libre.";
    next.headlines = touchHeadline(next, "La Nación prioriza giros del SGP de agua potable y saneamiento.", 52);
  }

  if (action === "intervenir") {
    if ((next.politicalCapital ?? 0) <= 0) {
      utilities.note = "No queda Capital Político para una intervención de la Superservicios.";
      return next;
    }
    next.politicalCapital -= 1;
    utilities.intervened = choice || "Air-e";
    utilities.sspd = "intervencion";
    next.indicators.confianza = clamp(next.indicators.confianza + 2);
    next.indicators.agua = clamp(next.indicators.agua + 2);
    utilities.note = `La SSPD interviene a ${utilities.intervened}. El control gerencial local se suspende mientras dura la medida.`;
    next.headlines = touchHeadline(next, `Superservicios interviene a ${utilities.intervened}.`, 76);
  }

  refreshUtilityFlags(next, t, utilities);
  next.log.unshift(utilities.note ?? "Decisión de servicios registrada.");
  return next;
}

export function tickUtilities(state: GameState, t: Territory) {
  const utilities = state.utilities ?? createUtilities(t);
  state.utilities = utilities;
  refreshUtilityFlags(state, t, utilities);

  if (utilities.fsriBalance < 0) {
    const charge = Math.round(Math.abs(utilities.fsriBalance) / 4);
    state.treasury = Math.max(0, state.treasury - charge);
    utilities.deficitQuarters += 1;
    state.indicators.finanzas = clamp(state.indicators.finanzas - 2);
    state.log.unshift(`El déficit del Fondo de Solidaridad cargó ${cop(charge)} al presupuesto de este trimestre.`);
  } else {
    utilities.deficitQuarters = 0;
  }

  if (utilities.tariffPct < 0 && utilities.subsidy1 < 55) {
    utilities.espHealth = clamp(utilities.espHealth - 4);
    state.log.unshift("Bajar la tarifa sin fondear subsidios dejó a la E.S.P. con menos caja para operar.");
  }

  if (utilities.espHealth >= 60 && utilities.tariffPct > 0) {
    state.indicators.agua = clamp(state.indicators.agua + 1);
    state.log.unshift("Con mejor caja, la E.S.P. renovó redes: menos pérdidas y menos riesgo de cortes.");
  }

  if (t.kind === "nacion" && utilities.foes > 12) {
    const cost = Math.round(state.annualIncome * 0.0004 * (utilities.foes - 12));
    state.treasury = Math.max(0, state.treasury - cost);
    state.groups.hogares = clamp(state.groups.hogares + 1);
    state.log.unshift("El subsidio nacional de energía y gas (FOES y opción tarifaria) alivió hogares y usó caja del PGN.");
  }

  if (utilities.protest) {
    state.groups.hogares = clamp(state.groups.hogares - 3);
    state.indicators.confianza = clamp(state.indicators.confianza - 2);
    state.mood = "tension";
    if (!state.crisis) state.crisis = `Protesta por tarifas de servicios públicos en ${t.name}.`;
    state.headlines = touchHeadline(state, `Cacerolazo y reclamo tarifario en ${t.name}.`, 78);
  }

  if ((utilities.deficitQuarters >= 2 || utilities.espHealth < 32 || utilities.irca >= 40) && utilities.sspd !== "intervencion") {
    utilities.sspd = "alerta";
    state.indicators.confianza = clamp(state.indicators.confianza - 3);
    if (!state.crisis) state.crisis = `La Superservicios vigila a la E.S.P. de ${t.name} por déficit o mala calidad del agua.`;
    state.headlines = touchHeadline(state, `Alerta SSPD: la E.S.P. de ${t.name} entra en vigilancia.`, 72);
  }

  if (utilities.deficitQuarters >= 3 || utilities.espHealth < 26) {
    utilities.sspd = "intervencion";
    state.indicators.confianza = clamp(state.indicators.confianza - 4);
    state.politicalCapital = Math.max(0, (state.politicalCapital ?? 4) - 1);
    state.crisis = `La SSPD interviene la E.S.P. de ${t.name}. El mandatario pierde el control gerencial temporal.`;
    state.headlines = touchHeadline(state, `Intervención de la SSPD en ${t.name}.`, 84);
  }
}

export function regulationLabel(value: UtilityRegulation) {
  if (value === "alivio") return "Alivio al usuario";
  if (value === "ajuste") return "Ajuste para la empresa";
  return "Regulación estable";
}

function touchHeadline(state: GameState, text: string, heat: number) {
  const rest = state.headlines.filter((item) => item.id !== "esp");
  return [{ id: "esp", outlet: "Radar de servicios", text, heat, fake: false }, ...rest].slice(0, 4);
}
