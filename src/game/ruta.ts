import type { CrisisKind, DecisionOption, EmergencyState, RouteStep, Territory } from "../types";

function hashSeed(text: string) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const CMGRD: RouteStep = {
  id: "cmgrd",
  label: "Convocar el CMGRD",
  norm: "Ley 1523 de 2012, art. 27",
  help: "El Consejo Municipal de Gestión del Riesgo coordina la respuesta. Lo dirige el alcalde.",
  skipConsequence: "Sin CMGRD la respuesta queda sin la instancia que la Ley 1523 crea para coordinarla.",
};

const PLAN: RouteStep = {
  id: "plan",
  label: "Activar plan y EMRE",
  norm: "Ley 1523 de 2012, art. 32",
  help: "El plan municipal de gestión del riesgo y la Estrategia Municipal de Respuesta a Emergencias dicen quién hace qué.",
  skipConsequence: "Sin el plan y la EMRE, albergues, rutas y responsables se improvisan.",
};

const CALAMIDAD: RouteStep = {
  id: "calamidad",
  label: "Calamidad si no alcanza",
  norm: "Ley 1523 de 2012, arts. 57 a 59",
  help: "El alcalde puede declararla con concepto favorable del CMGRD, cuando la emergencia supera la capacidad local.",
  skipConsequence: "Pedir apoyo de la gobernación o de la UNGRD sin el soporte de la calamidad deja la solicitud incompleta.",
};

const URGENCIA: RouteStep = {
  id: "urgencia",
  label: "Urgencia y Contraloría",
  norm: "Ley 80 de 1993, arts. 42 y 43; Ley 1150 de 2007, art. 2",
  help: "La urgencia manifiesta se declara con acto motivado. El contrato y ese acto se remiten al control fiscal.",
  skipConsequence: "Gastar por urgencia sin ese acto, o sin remitirlo al control fiscal, abre un hallazgo.",
};

const SUBSIDIO: RouteStep = {
  id: "subsidio",
  label: "Pedir apoyo subsidiario",
  norm: "Ley 1523 de 2012, principio de subsidiariedad",
  help: "Si el municipio no tiene los medios, la gobernación y luego la UNGRD deben acudir. No reemplazan la primera respuesta local.",
  skipConsequence: "Esperar ayuda externa sin haber activado la capacidad local retrasa la respuesta.",
};

export function routeFor(kind: CrisisKind): RouteStep[] {
  if (kind === "inundacion" || kind === "deslizamiento" || kind === "vendaval" || kind === "incendio") {
    return [CMGRD, PLAN, CALAMIDAD, URGENCIA];
  }
  if (kind === "paro" || kind === "inseguridad") {
    return [
      {
        id: "consejo",
        label: "Consejo de Seguridad",
        norm: "Ley 1801 de 2016, art. 19",
        help: "El Consejo de Seguridad y Convivencia es el espacio municipal para prevenir y reaccionar ante el orden público.",
        skipConsequence: "Sin consejo, Policía, alcaldía y comunidad responden cada uno por su lado.",
      },
      {
        id: "dialogo-inst",
        label: kind === "paro" ? "Mesa y desvío" : "Patrulla y comercio",
        norm: "Ley 1801 de 2016",
        help: "El alcalde es primera autoridad de policía. La medida tiene que cuidar la vida, el paso de ambulancias y la convivencia.",
        skipConsequence: "Una orden de policía sin coordinación deja el bloqueo o la extorsión sin una respuesta común.",
      },
      SUBSIDIO,
    ];
  }
  if (kind === "agua" || kind === "apagon" || kind === "basuras") {
    return [
      {
        id: "esp",
        label: "Coordinar con la E.S.P.",
        norm: "Ley 142 de 1994",
        help: "Acueducto, energía y aseo son servicios públicos domiciliarios. La empresa presta; el municipio vigila la continuidad.",
        skipConsequence: "Repartir carrotanques, plantas o rutas sin la empresa deja huecos y reclamos de tarifa.",
      },
      CMGRD,
      {
        id: "prioridad",
        label: "Priorizar hospital y colegios",
        norm: "Ley 142 de 1994",
        help: "La continuidad del servicio esencial va primero a quienes no pueden esperar el turno ordinario.",
        skipConsequence: "Si el hospital o el colegio quedan de últimos, la falla del servicio se vuelve riesgo para la vida o las clases.",
      },
    ];
  }
  if (kind === "dengue") {
    return [
      {
        id: "salud",
        label: "Activar Secretaría de Salud",
        norm: "Ley 1523 de 2012",
        help: "El brote se atiende con la Secretaría de Salud del municipio y la notificación al Instituto Nacional de Salud.",
        skipConsequence: "Sin esa coordinación, la fumigación y los puestos de salud no siguen un mismo conteo de casos.",
      },
      {
        id: "ins",
        label: "Notificar al INS",
        norm: "Instituto Nacional de Salud",
        help: "El INS recibe la notificación del brote y orienta la respuesta territorial. No reemplaza a la secretaría local.",
        skipConsequence: "Un brote sin notificación retrasa la alerta y el apoyo técnico.",
      },
      CMGRD,
    ];
  }
  if (kind === "desplazamiento") {
    return [
      {
        id: "victimas",
        label: "Activar Unidad de Víctimas",
        norm: "Ley 1448 de 2011",
        help: "La atención a víctimas y desplazados se coordina con la Unidad de Víctimas y el sistema de atención y reparación.",
        skipConsequence: "Un albergue sin ese registro deja a las familias fuera de la ruta de atención.",
      },
      {
        id: "cupos-inst",
        label: "Cupos, salud y albergue",
        norm: "Ley 1448 de 2011",
        help: "Albergue, salud y educación son la primera respuesta local mientras llega la atención de víctimas.",
        skipConsequence: "Si falta cupo o salud, las familias siguen en la plaza.",
      },
      CMGRD,
    ];
  }
  if (kind === "mineria") {
    return [
      {
        id: "car",
        label: "Avisar a la CAR",
        norm: "Ley 99 de 1993, arts. 23 y 31",
        help: "La corporación autónoma regional es la autoridad ambiental en su jurisdicción.",
        skipConsequence: "Tomar muestras o cerrar la fuente sin la CAR deja la medida sin autoridad ambiental.",
      },
      {
        id: "fiscalia",
        label: "Noticia a la Fiscalía",
        norm: "Fiscalía General de la Nación",
        help: "La Fiscalía investiga el delito. El municipio no reemplaza esa investigación ni inventa un operativo propio.",
        skipConsequence: "Sin noticia criminal, la contaminación sigue sin investigación.",
      },
      {
        id: "ejercito",
        label: "Coordinar con Ejército",
        norm: "Consejo de Seguridad · Ley 1801 de 2016, art. 19",
        help: "El acompañamiento de fuerza pública se decide en el Consejo de Seguridad, no por una orden aislada.",
        skipConsequence: "Un operativo sin consejo expone a la comunidad y a los funcionarios.",
      },
    ];
  }
  if (kind === "huecos") {
    return [
      {
        id: "via",
        label: "Señalizar y desviar",
        norm: "Ley 1523 de 2012, si hay riesgo para la vida",
        help: "Si buses y ambulancias no pasan, la vía deja de ser solo un hueco y entra a la respuesta municipal.",
        skipConsequence: "Dejar la vía sin señal ni desvío mantiene el retraso de ambulancias.",
      },
      CMGRD,
      URGENCIA,
    ];
  }
  return [
    {
      id: "caja",
      label: "Explicar la caja",
      norm: "Concejo municipal",
      help: "La nómina y la obra parada se explican con el flujo de caja. Las cifras de este ensayo son ficticias.",
      skipConsequence: "Sin explicación, la protesta en la plaza crece y la confianza baja.",
    },
    {
      id: "prioridad-fiscal",
      label: "Priorizar nómina u obra",
      norm: "Ley 617 de 2000, categoría del municipio",
      help: "La categoría fiscal limita el gasto de funcionamiento. El ensayo no reemplaza el presupuesto oficial.",
      skipConsequence: "Prometer nómina y obra al tiempo, sin caja, deja las dos promesas incumplidas.",
    },
    {
      id: "publicar",
      label: "Publicar el recorte",
      norm: "Concejo municipal",
      help: "El recorte se publica para que vecinos y concejo vean la misma cifra.",
      skipConsequence: "Un recorte que no se publica se lee como ocultamiento.",
    },
  ];
}

function span(seed: number, salt: string, base: number, spread: number) {
  const wobble = (hashSeed(`${seed}|${salt}`) % 1000) / 1000;
  const mid = Math.round(base * (0.92 + wobble * 0.16));
  const min = Math.max(0, Math.round(mid - spread));
  const max = Math.round(mid + spread);
  const cost = min + (hashSeed(`${seed}|${salt}|pick`) % Math.max(1, max - min + 1));
  return { min, max, cost };
}

export function skippedSteps(kind: CrisisKind, done: string[]) {
  return routeFor(kind).filter((step) => !done.includes(step.id));
}

export function legalFinding(kind: CrisisKind, done: string[], optionId: DecisionOption["id"] | null) {
  const skipped = skippedSteps(kind, done);
  if (optionId === "minimo") return skipped[0]?.skipConsequence ?? null;
  const urgent = skipped.find((step) => step.id === "urgencia");
  if (urgent && optionId === "operativo") return urgent.skipConsequence;
  if (skipped.length >= 2) return skipped[0].skipConsequence;
  if (skipped.length === 1 && optionId !== "institucional") return skipped[0].skipConsequence;
  return null;
}

export function buildOptions(em: EmergencyState, _t?: Territory): DecisionOption[] {
  const kind = em.crisis?.kind ?? "inundacion";
  const skipped = skippedSteps(kind, em.routeDone ?? []);
  const base = Math.max(25_000_000, Math.round(em.budgetStart * 0.14));
  const pop = em.population || 8000;
  const people = Math.max(40, Math.round(Math.min(pop, 180000) / 700));
  const inst = span(em.seed, `${kind}|inst`, base, Math.round(base * 0.12));
  const oper = span(em.seed, `${kind}|oper`, base * 0.72, Math.round(base * 0.1));
  const mini = span(em.seed, `${kind}|mini`, base * 0.28, Math.round(base * 0.06));
  const finding = skipped.length > 0;
  const dengue = kind === "dengue";
  return [
    {
      id: "institucional",
      title: dengue ? "Brigada y control de criaderos" : "Ruta institucional",
      sacrifice: finding
        ? "Cuesta más y toma el tiempo de completar los pasos que faltan."
        : "Cuesta más y tarda la sesión del consejo, a cambio de menos riesgo legal.",
      costMin: inst.min,
      costMax: inst.max,
      cost: inst.cost,
      timeMin: 18,
      timeMax: 36,
      peopleMin: people,
      peopleMax: people + 40,
      legalRisk: finding ? "medio" : "bajo",
      trustMin: 2,
      trustMax: 6,
    },
    {
      id: "operativo",
      title: dengue ? "Fumigación sin censo" : "Solo lo operativo",
      sacrifice: "Atiende más rápido en el mapa y deja más riesgo legal si se saltó la ruta.",
      costMin: oper.min,
      costMax: oper.max,
      cost: oper.cost,
      timeMin: 10,
      timeMax: 24,
      peopleMin: Math.max(20, people - 25),
      peopleMax: people + 10,
      legalRisk: finding ? "alto" : "medio",
      trustMin: -1,
      trustMax: 3,
    },
    {
      id: "minimo",
      title: dengue ? "Solo el comunicado de salud" : "Respuesta mínima",
      sacrifice: "Gasta poco ahora. Atiende a menos gente y la confianza baja.",
      costMin: mini.min,
      costMax: mini.max,
      cost: mini.cost,
      timeMin: 28,
      timeMax: 55,
      peopleMin: Math.max(10, Math.round(people * 0.45)),
      peopleMax: Math.max(20, Math.round(people * 0.7)),
      legalRisk: "alto",
      trustMin: -8,
      trustMax: -2,
    },
  ];
}

export function recommendedPractice(kind: CrisisKind) {
  return routeFor(kind).map((step) => `${step.label}: ${step.norm}.`);
}

export const CHECKLIST = [
  "Inventario de albergues, con cupo, agua y responsable.",
  "Rutas alternas dibujadas sobre las vías reales, incluida la del hospital.",
  "Contactos vigentes del CMGRD y de la Secretaría de Salud.",
  "Saldo y reglas del fondo municipal de gestión del riesgo (Ley 1523 de 2012, art. 54).",
  "Borrador de acto de urgencia manifiesta y ruta de remisión al control fiscal.",
  "Directorio de la empresa de servicios, la CAR, la Unidad de Víctimas y la Fiscalía, según el riesgo.",
];
