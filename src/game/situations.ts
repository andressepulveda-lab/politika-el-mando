import type { CrisisKind, EmergencyCrisis, SituationAction, Territory } from "../types";
import { fitShelter, metersBetween, type UrbanMap, type UrbanPoi, type UrbanRoad, type UrbanWater } from "./osmUrban";
import { eligibleFromProfile, factsOnlyProfile, pickFromProfile, type RiskEvidence, type RiskProfile } from "./riesgosReales";

const VEHICLE = new Set(["motorway", "trunk", "primary", "secondary", "tertiary", "unclassified", "residential", "living_street"]);
const MOUNTAIN = new Set(["andino", "cafetero"]);

export const SITUATION_LABEL: Record<CrisisKind, string> = {
  inundacion: "Inundación o creciente",
  deslizamiento: "Deslizamiento en la vía",
  paro: "Paro o bloqueo",
  agua: "Corte de agua o racionamiento",
  apagon: "Apagón o falla de energía",
  dengue: "Brote de dengue",
  inseguridad: "Inseguridad o extorsión",
  desplazamiento: "Familias desplazadas o migrantes",
  basuras: "Crisis de basuras",
  huecos: "Huecos y movilidad",
  mineria: "Minería ilegal o contaminación",
  fiscal: "Crisis fiscal",
  vendaval: "Vendaval",
  incendio: "Incendio forestal",
};

export const BANK: CrisisKind[] = [
  "inundacion",
  "deslizamiento",
  "paro",
  "agua",
  "apagon",
  "dengue",
  "inseguridad",
  "desplazamiento",
  "basuras",
  "huecos",
  "mineria",
  "fiscal",
];

export interface SituationPlaces {
  water: UrbanWater | null;
  waterName: string | null;
  bridge: UrbanRoad | null;
  bridgeNearWater: boolean;
  road: UrbanRoad | null;
  roadName: string;
  school: UrbanPoi | null;
  schoolName: string;
  hospital: UrbanPoi | null;
  hospitalName: string;
  police: UrbanPoi | null;
  policeName: string;
  square: UrbanPoi | null;
  squareName: string;
}

function roadMid(road: UrbanRoad) {
  const mid = road.coords[Math.floor(road.coords.length / 2)] ?? road.coords[0];
  return { lat: mid?.[1] ?? 0, lng: mid?.[0] ?? 0 };
}

function closestOnWater(water: UrbanWater, point: { lat: number; lng: number }) {
  let best = { lat: water.coords[0][1], lng: water.coords[0][0] };
  let bestD = Infinity;
  for (const [lng, lat] of water.coords) {
    const d = metersBetween({ lat, lng }, point);
    if (d < bestD) {
      bestD = d;
      best = { lat, lng };
    }
  }
  return { point: best, meters: bestD };
}

function vehicleBridges(map: UrbanMap) {
  return map.roads.filter((road) => road.bridge && VEHICLE.has(road.highway) && road.coords.length);
}

function nearestBridge(map: UrbanMap, water: UrbanWater) {
  let best: UrbanRoad | null = null;
  let bestD = Infinity;
  for (const bridge of vehicleBridges(map)) {
    const d = closestOnWater(water, roadMid(bridge)).meters;
    if (d < bestD) {
      bestD = d;
      best = bridge;
    }
  }
  return best && bestD <= 800 ? { bridge: best, meters: bestD } : null;
}

function waterTier(water: UrbanWater) {
  const named = Boolean(water.name);
  if (water.waterway === "river" && named) return 0;
  if (water.waterway === "river") return 1;
  if (named && (water.waterway === "stream" || water.waterway === "canal")) return 2;
  if (water.waterway === "stream" || water.waterway === "canal") return 3;
  return 4;
}

export function pickWaterCrossing(map: UrbanMap) {
  let best: { water: UrbanWater; bridge: UrbanRoad; tier: number; score: number } | null = null;
  for (const water of map.waters) {
    if (water.waterway !== "river" && water.waterway !== "stream" && water.waterway !== "canal") continue;
    if (!water.coords.length) continue;
    const hit = nearestBridge(map, water);
    if (!hit) continue;
    const nearCenter = closestOnWater(water, map.center).meters;
    if (nearCenter > Math.max(map.radiusM, 2800) + 800) continue;
    const tier = waterTier(water);
    const score = metersBetween(roadMid(hit.bridge), map.center) + nearCenter * 0.2;
    if (!best || tier < best.tier || (tier === best.tier && score < best.score)) {
      best = { water, bridge: hit.bridge, tier, score };
    }
  }
  return best;
}

function nearestNamedWater(map: UrbanMap) {
  let best: UrbanWater | null = null;
  let bestD = Infinity;
  for (const water of map.waters) {
    if (!water.name || (water.waterway !== "river" && water.waterway !== "stream")) continue;
    if (!water.coords.length) continue;
    const near = closestOnWater(water, map.center).meters;
    if (near > Math.max(map.radiusM, 2800) + 800) continue;
    const rank = water.waterway === "river" ? near : near + 900;
    if (rank < bestD) {
      bestD = rank;
      best = water;
    }
  }
  return best;
}

function squareOf(map: UrbanMap) {
  const pool = map.pois.filter((item) => item.kind === "square" && item.name && !item.name.includes("sin nombre") && !item.name.includes("aproximad"));
  const ranked = [...pool].sort((a, b) => {
    const rank = (poi: UrbanPoi) => (/plaza/i.test(poi.name) ? 0 : /parque/i.test(poi.name) ? 1 : 2);
    return rank(a) - rank(b) || metersBetween(a, map.center) - metersBetween(b, map.center);
  });
  return ranked[0] ?? map.pois.find((item) => item.kind === "square") ?? null;
}

function mainRoad(map: UrbanMap) {
  const rank = ["trunk", "primary", "secondary", "tertiary", "unclassified", "residential"];
  for (const highway of rank) {
    const candidates = map.roads.filter((road) => road.highway === highway && road.coords.length > 1);
    if (!candidates.length) continue;
    const named = candidates.filter((road) => road.name);
    const pool = named.length ? named : candidates;
    return [...pool].sort((a, b) => metersBetween(roadMid(a), map.center) - metersBetween(roadMid(b), map.center))[0];
  }
  return map.roads[0] ?? null;
}

function poi(map: UrbanMap, kind: UrbanPoi["kind"], fallback: string) {
  const named = map.pois.filter((item) => item.kind === kind && item.name && !item.name.includes("sin nombre") && !item.name.includes("aproximad"));
  const pool = named.length ? named : map.pois.filter((item) => item.kind === kind);
  const any = [...pool].sort((a, b) => metersBetween(a, map.center) - metersBetween(b, map.center))[0] ?? null;
  return { poi: any, name: any?.name ?? fallback };
}

export function readPlaces(map: UrbanMap): SituationPlaces {
  const crossing = pickWaterCrossing(map);
  const namedWater = nearestNamedWater(map);
  const looseWater = (crossing && waterTier(crossing.water) <= 1 ? crossing.water : null)
    ?? namedWater
    ?? crossing?.water
    ?? map.waters.find((water) => water.waterway === "river" || water.waterway === "stream")
    ?? null;
  const road = mainRoad(map);
  const schoolPool = map.pois.filter((item) => fitShelter(item));
  const schoolPick = [...schoolPool].sort((a, b) => metersBetween(a, map.center) - metersBetween(b, map.center))[0] ?? null;
  const school = { poi: schoolPick, name: schoolPick?.name ?? "el colegio de la cabecera" };
  const hospitalPick = poi(map, "hospital", "");
  const clinicPick = poi(map, "clinic", "");
  const hospital = hospitalPick.poi ?? clinicPick.poi;
  const police = poi(map, "police", "la estación de policía");
  const squarePoi = squareOf(map);
  const square = { poi: squarePoi, name: squarePoi?.name ?? "la plaza principal" };
  const bridge = crossing && looseWater && crossing.water.id === looseWater.id
    ? crossing.bridge
    : (looseWater ? nearestBridge(map, looseWater)?.bridge ?? crossing?.bridge ?? null : crossing?.bridge ?? null);
  return {
    water: looseWater,
    waterName: looseWater?.name ?? (looseWater ? (looseWater.waterway === "river" ? "el río de la cabecera" : "la quebrada de la cabecera") : null),
    bridge,
    bridgeNearWater: Boolean(bridge && looseWater),
    road,
    roadName: road?.name ?? "la vía principal",
    school: school.poi,
    schoolName: school.name,
    hospital,
    hospitalName: hospital?.name || "el puesto de salud",
    police: police.poi,
    policeName: police.name,
    square: square.poi,
    squareName: square.name,
  };
}

export function eligibleSituations(t: Territory, _map: UrbanMap, profile?: RiskProfile | null): CrisisKind[] {
  return eligibleFromProfile(profile ?? factsOnlyProfile(t));
}

export function pickSituation(seed: number, t: Territory, _map: UrbanMap, profile?: RiskProfile | null): CrisisKind {
  return pickFromProfile(seed, profile ?? factsOnlyProfile(t));
}

function actions(list: [string, string][]): SituationAction[] {
  return list.map(([id, label]) => ({ id, label }));
}

function focusOf(kind: CrisisKind, map: UrbanMap, places: SituationPlaces) {
  if ((kind === "inundacion" || kind === "mineria") && places.bridge) return roadMid(places.bridge);
  if (kind === "inundacion" && places.water?.coords.length) {
    const mid = places.water.coords[Math.floor(places.water.coords.length / 2)];
    return { lat: mid[1], lng: mid[0] };
  }
  if (kind === "paro" || kind === "fiscal") {
    if (places.square) return { lat: places.square.lat, lng: places.square.lng };
  }
  if ((kind === "agua" || kind === "apagon" || kind === "dengue" || kind === "desplazamiento") && places.hospital) {
    return { lat: places.hospital.lat, lng: places.hospital.lng };
  }
  if (kind === "inseguridad" && places.police) return { lat: places.police.lat, lng: places.police.lng };
  if (places.road) return roadMid(places.road);
  return map.center;
}

const FICTION = "Cifras de personas, tiempos, presupuesto y aprobación: escenario ficticio.";

export function buildSituation(kind: CrisisKind, t: Territory, map: UrbanMap, seed: number, evidence?: RiskEvidence | null): EmergencyCrisis {
  const crisis = buildSituationBody(kind, t, map, seed);
  if (!evidence) return { ...crisis, fuente: null, veces: null, anios: [], evidencia: null };
  return {
    ...crisis,
    fuente: evidence.fuente,
    veces: evidence.veces,
    anios: evidence.anios,
    evidencia: evidence.detalle,
  };
}

function buildSituationBody(kind: CrisisKind, t: Territory, map: UrbanMap, seed: number): EmergencyCrisis {
  const places = readPlaces(map);
  const focus = focusOf(kind, map, places);
  const strike = ["camioneros", "campesinos", "mototaxistas", "estudiantes"][seed % 4];
  const riskName = kind === "inundacion"
    ? (places.bridge?.name ?? (places.waterName ? `puente sobre ${places.waterName}` : places.roadName))
    : kind === "paro"
      ? places.squareName
      : kind === "agua" || kind === "apagon" || kind === "dengue"
        ? places.hospitalName
        : kind === "inseguridad"
          ? places.policeName
          : kind === "mineria"
            ? (places.waterName ?? places.roadName)
            : kind === "fiscal"
              ? places.squareName
              : places.roadName;

  const adaptNote = adaptation(kind, t, map, places);
  const base = {
    kind,
    riskName,
    riskLat: focus.lat,
    riskLng: focus.lng,
    waterName: places.waterName,
    roadName: places.roadName,
    schoolName: places.schoolName,
    hospitalName: places.hospitalName,
    fictionalNote: FICTION,
    adaptNote,
    fuente: null,
    veces: null,
    anios: [],
    evidencia: null,
  };

  if (kind === "inundacion") {
    const water = places.waterName ?? "la quebrada";
    return {
      ...base,
      title: `Creciente de ${water} amenaza ${riskName} en ${t.name}.`,
      character: "Coordinadora de Gestión del Riesgo",
      characterRole: "Gestión del Riesgo",
      coordinatorLine: `Alcalde, si cerramos ${riskName}, ¿por dónde pasan las ambulancias? El agua de ${water} ya cubre el acceso.`,
      designHint: `Cierra ${riskName}, marca ${places.schoolName} como albergue y traza la ruta alterna sobre las vías reales.`,
      pressQuestion: `Alcalde, ¿cuándo volverán las clases en ${places.schoolName}?`,
      promiseAsker: "Rectora",
      promiseText: `Reabrir ${places.schoolName} cuando las familias tengan otro techo.`,
      impactTimely: `Barreras en ${riskName}. Las ambulancias toman la ruta alterna y las familias llegan a ${places.schoolName}.`,
      impactDelayed: `Se aplazó el cierre. El agua de ${water} cortó la ruta original junto a ${riskName}.`,
      required: ["cerrar", "albergue", "desviar"],
      actions: actions([
        ["cerrar", `Cerrar ${riskName}`],
        ["albergue", `Habilitar ${places.schoolName}`],
        ["desviar", "Desviar ambulancias"],
      ]),
      peopleLabel: "Familias atendidas",
      timeLabel: "Tiempo de viaje",
      daysLabel: "Días de clase perdidos",
    };
  }

  if (kind === "deslizamiento") {
    return {
      ...base,
      title: `Deslizamiento corta ${places.roadName} en ${t.name}.`,
      character: "Coordinadora de Gestión del Riesgo",
      characterRole: "Gestión del Riesgo",
      coordinatorLine: `Alcalde, el derrumbe tapó ${places.roadName}. Si cerramos el paso, ¿por dónde pasan las ambulancias hacia ${places.hospitalName}?`,
      designHint: `Cierra ${places.roadName}, traza el desvío y marca un punto de atención en ${places.schoolName} o ${places.hospitalName}.`,
      pressQuestion: `¿Cuándo se puede volver a pasar por ${places.roadName}?`,
      promiseAsker: "Líder de la vía",
      promiseText: `Reabrir ${places.roadName} cuando el paso sea seguro.`,
      impactTimely: `La vía ${places.roadName} quedó cerrada a tiempo. Buses y ambulancias usan el desvío.`,
      impactDelayed: `El derrumbe terminó de cortar ${places.roadName}. El desvío se armó tarde.`,
      required: ["cerrar", "desviar", "albergue"],
      actions: actions([
        ["cerrar", `Cerrar ${places.roadName}`],
        ["desviar", "Trazar desvío"],
        ["albergue", `Punto de atención en ${places.schoolName}`],
      ]),
      peopleLabel: "Personas atendidas",
      timeLabel: "Tiempo de viaje",
      daysLabel: "Días de vía cerrada",
    };
  }

  if (kind === "vendaval") {
    return {
      ...base,
      title: `Vendaval destecha viviendas y corta ${places.roadName} en ${t.name}.`,
      character: "Coordinadora de Gestión del Riesgo",
      characterRole: "Gestión del Riesgo",
      coordinatorLine: `Alcalde, el vendaval dejó techos en ${places.roadName}. Hay que cerrar el paso, abrir ${places.schoolName} y atender a las familias.`,
      designHint: `Cierra ${places.roadName}, marca ${places.schoolName} como albergue y pide apoyo para los techos.`,
      pressQuestion: `¿Cuántas familias quedaron sin techo y cuándo vuelve el paso por ${places.roadName}?`,
      promiseAsker: "Vocera de familias",
      promiseText: `Atender los techos y reabrir ${places.roadName} cuando no haya riesgo.`,
      impactTimely: `El paso por ${places.roadName} quedó cerrado y las familias llegaron a ${places.schoolName}.`,
      impactDelayed: `Los techos siguieron en ${places.roadName} y las familias esperaron sin albergue.`,
      required: ["cerrar", "albergue", "techos"],
      actions: actions([
        ["cerrar", `Cerrar ${places.roadName}`],
        ["albergue", `Habilitar ${places.schoolName}`],
        ["techos", "Atender techos afectados"],
      ]),
      peopleLabel: "Familias atendidas",
      timeLabel: "Horas hasta el albergue",
      daysLabel: "Días sin techo",
    };
  }

  if (kind === "incendio") {
    return {
      ...base,
      title: `Incendio forestal avanza hacia ${places.roadName} en ${t.name}.`,
      character: "Comandante de Bomberos",
      characterRole: "Bomberos",
      coordinatorLine: `Alcalde, el incendio se acerca a ${places.roadName}. Hay que cerrar el acceso, evacuar hacia ${places.schoolName} y cuidar ${places.hospitalName}.`,
      designHint: `Cierra ${places.roadName}, marca la evacuación hacia ${places.schoolName} y deja libre el acceso a ${places.hospitalName}.`,
      pressQuestion: `¿Hay familias evacuadas y el incendio sigue hacia ${places.roadName}?`,
      promiseAsker: "Comandante de Bomberos",
      promiseText: `Sostener el cierre y el punto de evacuación hasta que baje el incendio.`,
      impactTimely: `Bomberos trabajó con el acceso cerrado y las familias esperaron en ${places.schoolName}.`,
      impactDelayed: `El incendio alcanzó ${places.roadName} antes del cierre y la evacuación.`,
      required: ["cerrar", "evacuar", "hospital"],
      actions: actions([
        ["cerrar", `Cerrar ${places.roadName}`],
        ["evacuar", `Evacuar hacia ${places.schoolName}`],
        ["hospital", `Dejar libre ${places.hospitalName}`],
      ]),
      peopleLabel: "Personas evacuadas",
      timeLabel: "Horas hasta la evacuación",
      daysLabel: "Días de acceso cerrado",
    };
  }

  if (kind === "paro") {
    return {
      ...base,
      title: `Paro de ${strike} bloquea ${places.squareName} y ${places.roadName} en ${t.name}.`,
      character: `Vocero de ${strike}`,
      characterRole: "Paro y bloqueo",
      coordinatorLine: `Alcalde, los ${strike} cerraron ${places.squareName}. Si no hay mesa ni desvío, el comercio y las ambulancias se quedan quietos.`,
      designHint: `Marca el bloqueo en ${places.squareName} o ${places.roadName}, desvía el tráfico y abre una mesa de diálogo. El abastecimiento puede ir por otra vía.`,
      pressQuestion: `¿Habrá mesa con los ${strike} hoy y cómo se abastece ${t.name}?`,
      promiseAsker: `Vocero de ${strike}`,
      promiseText: `Sostener la mesa de diálogo y levantar el bloqueo de ${places.squareName}.`,
      impactTimely: `Hay desvío, mesa abierta y carrotanques o camiones de abastecimiento rodean ${places.squareName}.`,
      impactDelayed: `El bloqueo de ${strike} se endureció en ${places.roadName}. El comercio cerró y el tráfico quedó atrapado.`,
      required: ["bloquear", "desviar", "dialogo"],
      actions: actions([
        ["bloquear", `Ubicar bloqueo en ${places.squareName}`],
        ["desviar", "Desviar tráfico"],
        ["dialogo", "Abrir mesa de diálogo"],
        ["abastecer", "Ruta de abastecimiento"],
      ]),
      peopleLabel: "Personas que recuperaron paso",
      timeLabel: "Demora del desvío",
      daysLabel: "Días de bloqueo",
    };
  }

  if (kind === "agua") {
    return {
      ...base,
      title: `Racionamiento de agua en ${t.name}: el acueducto no cubre la cabecera.`,
      character: "Gerente de la E.S.P.",
      characterRole: "Acueducto y alcantarillado",
      coordinatorLine: `Alcalde, el tanque no alcanza. ¿Mandamos carrotanques por barrios y priorizamos ${places.hospitalName} y ${places.schoolName}?`,
      designHint: `Marca barrios para carrotanques, prioriza ${places.hospitalName} y ${places.schoolName}, y acuerda tarifa o subsidio con la E.S.P.`,
      pressQuestion: `¿Qué barrios reciben carrotanque primero y qué pasa con la tarifa?`,
      promiseAsker: "Gerente de la E.S.P.",
      promiseText: `Restablecer el servicio continuo y revisar el subsidio con la E.S.P.`,
      impactTimely: `Carrotanques salen hacia los barrios marcados. ${places.hospitalName} y ${places.schoolName} quedan priorizados.`,
      impactDelayed: `El racionamiento se alargó. ${places.hospitalName} reporta presión baja y los colegios recortan jornada.`,
      required: ["carrotanque", "hospital", "colegio"],
      actions: actions([
        ["carrotanque", "Carrotanques por barrios"],
        ["hospital", `Priorizar ${places.hospitalName}`],
        ["colegio", `Priorizar ${places.schoolName}`],
        ["tarifa", "Acordar tarifa y subsidio"],
      ]),
      peopleLabel: "Personas con agua de emergencia",
      timeLabel: "Horas hasta el primer carrotanque",
      daysLabel: "Días de racionamiento",
    };
  }

  if (kind === "apagon") {
    return {
      ...base,
      title: `Apagón en la cabecera de ${t.name}.`,
      character: "Técnico de energía",
      characterRole: "Operador de red",
      coordinatorLine: `Alcalde, se cayó el circuito que alimenta ${places.hospitalName} y ${places.roadName}. ¿Dónde ponemos la planta y qué ruta sigue la cuadrilla?`,
      designHint: `Prioriza ${places.hospitalName}, marca ${places.schoolName} como punto con planta y traza la ruta de la cuadrilla.`,
      pressQuestion: `¿Cuándo vuelve la luz a ${places.hospitalName} y a los barrios?`,
      promiseAsker: "Técnico de energía",
      promiseText: `Restablecer el circuito de ${places.hospitalName} y publicar la hora de retorno.`,
      impactTimely: `La planta cubre ${places.hospitalName}. La cuadrilla avanza por la ruta marcada.`,
      impactDelayed: `El apagón siguió de noche. ${places.hospitalName} operó a media marcha y el comercio cerró.`,
      required: ["hospital", "planta", "desviar"],
      actions: actions([
        ["hospital", `Planta en ${places.hospitalName}`],
        ["planta", `Punto de energía en ${places.schoolName}`],
        ["desviar", "Ruta de la cuadrilla"],
      ]),
      peopleLabel: "Usuarios con energía de respaldo",
      timeLabel: "Horas de cuadrilla",
      daysLabel: "Días con falla",
    };
  }

  if (kind === "dengue") {
    return {
      ...base,
      title: `Brote de dengue en ${t.name}.`,
      character: "Secretaria de Salud",
      characterRole: "Salud pública",
      coordinatorLine: `Alcalde, hay casos alrededor de ${places.schoolName} y ${places.hospitalName}. ¿Fumigamos por sectores y abrimos campaña?`,
      designHint: `Marca sectores de fumigación, refuerza ${places.hospitalName} y lanza la campaña en ${places.schoolName}.`,
      pressQuestion: `¿Cuántos sectores se fumigan y qué hace ${places.schoolName}?`,
      promiseAsker: "Secretaria de Salud",
      promiseText: `Cerrar el ciclo de fumigación y entregar el reporte de casos.`,
      impactTimely: `Las brigadas fumigan los sectores marcados y ${places.hospitalName} abre puestos de atención.`,
      impactDelayed: `El brote creció. ${places.hospitalName} se saturó y ${places.schoolName} suspendió clases.`,
      required: ["fumigar", "hospital", "campana"],
      actions: actions([
        ["fumigar", "Fumigar sectores"],
        ["hospital", `Reforzar ${places.hospitalName}`],
        ["campana", `Campaña en ${places.schoolName}`],
      ]),
      peopleLabel: "Personas cubiertas por la campaña",
      timeLabel: "Días hasta la primera brigada",
      daysLabel: "Días de clase perdidos",
    };
  }

  if (kind === "inseguridad") {
    return {
      ...base,
      title: `Ola de extorsión al comercio cerca de ${places.roadName} en ${t.name}.`,
      character: "Comandante de Policía",
      characterRole: "Policía Nacional",
      coordinatorLine: `Alcalde, el comercio de ${places.roadName} pide patrulla. ¿Dónde van las cámaras, el CAI y el consejo de seguridad?`,
      designHint: `Marca patrullaje en ${places.roadName}, ubica cámara o CAI y cita consejo con Policía y Ejército en ${places.policeName}.`,
      pressQuestion: `¿Qué cambia esta semana para el comercio de ${places.roadName}?`,
      promiseAsker: "Comandante de Policía",
      promiseText: `Sostener el patrullaje y rendir el consejo de seguridad.`,
      impactTimely: `Hay patrulla en ${places.roadName}, punto de cámara y consejo citado en ${places.policeName}.`,
      impactDelayed: `La extorsión siguió. Varios locales de ${places.roadName} cerraron antes de tiempo.`,
      required: ["patrulla", "camara", "consejo"],
      actions: actions([
        ["patrulla", `Patrulla en ${places.roadName}`],
        ["camara", "Cámara o CAI"],
        ["consejo", "Consejo de seguridad"],
      ]),
      peopleLabel: "Comercios cubiertos",
      timeLabel: "Minutos de respuesta",
      daysLabel: "Días de alerta",
    };
  }

  if (kind === "desplazamiento") {
    return {
      ...base,
      title: `Llegan familias desplazadas a ${t.name}.`,
      character: "Enlace de la Unidad de Víctimas",
      characterRole: "Unidad de Víctimas",
      coordinatorLine: `Alcalde, las familias están en ${places.squareName}. Necesitan albergue en ${places.schoolName}, cupos escolares y atención en ${places.hospitalName}.`,
      designHint: `Habilita ${places.schoolName} como albergue, marca cupos escolares y el puesto de ${places.hospitalName}.`,
      pressQuestion: `¿Dónde duermen las familias y hay cupo en ${places.schoolName}?`,
      promiseAsker: "Enlace de la Unidad de Víctimas",
      promiseText: `Pasar a las familias de ${places.schoolName} a un alojamiento más estable.`,
      impactTimely: `${places.schoolName} recibe a las familias. Hay cupos y atención en ${places.hospitalName}.`,
      impactDelayed: `Las familias siguieron en ${places.squareName}. Faltaron cupos y la atención llegó tarde.`,
      required: ["albergue", "cupos", "hospital"],
      actions: actions([
        ["albergue", `Albergue en ${places.schoolName}`],
        ["cupos", "Cupos escolares"],
        ["hospital", `Salud en ${places.hospitalName}`],
      ]),
      peopleLabel: "Familias alojadas",
      timeLabel: "Horas hasta el albergue",
      daysLabel: "Días de clase afectados",
    };
  }

  if (kind === "basuras") {
    return {
      ...base,
      title: `La recolección de basuras se detuvo en ${t.name}.`,
      character: "Operador de aseo",
      characterRole: "Empresa de aseo",
      coordinatorLine: `Alcalde, el carro no está pasando por ${places.roadName}. Si no hay punto temporal y ruta, la plaza y el mercado se llenan.`,
      designHint: `Marca un punto temporal, traza la ruta de recolección por ${places.roadName} y explica el plan a los vecinos.`,
      pressQuestion: `¿Cuándo vuelve el carro por ${places.roadName}?`,
      promiseAsker: "Operador de aseo",
      promiseText: `Restablecer la recolección y retirar el punto temporal.`,
      impactTimely: `Hay punto temporal y la ruta de recolección vuelve a pasar por ${places.roadName}.`,
      impactDelayed: `La basura se acumuló en ${places.squareName} y sobre ${places.roadName}.`,
      required: ["punto", "desviar", "explicar"],
      actions: actions([
        ["punto", "Punto temporal de acopio"],
        ["desviar", "Ruta de recolección"],
        ["explicar", "Explicar a los vecinos"],
      ]),
      peopleLabel: "Hogares con recolección",
      timeLabel: "Horas hasta la primera ruta",
      daysLabel: "Días sin recolección",
    };
  }

  if (kind === "huecos") {
    return {
      ...base,
      title: `${places.roadName} está llena de huecos en ${t.name}.`,
      character: "Vocero de transportadores",
      characterRole: "Buses y ambulancias",
      coordinatorLine: `Alcalde, los buses y las ambulancias se retrasan en ${places.roadName}. ¿Cerramos el tramo, desviamos y parchamos?`,
      designHint: `Marca el tramo dañado de ${places.roadName}, traza el desvío de buses y ambulancias y ordena el parche provisional.`,
      pressQuestion: `¿Cuándo queda transitable ${places.roadName}?`,
      promiseAsker: "Vocero de transportadores",
      promiseText: `Entregar el parche de ${places.roadName} y revisar el resto del corredor.`,
      impactTimely: `El tramo de ${places.roadName} quedó señalizado. Buses y ambulancias usan el desvío mientras llega el parche.`,
      impactDelayed: `Los huecos de ${places.roadName} empeoraron. Una ambulancia perdió el turno hacia ${places.hospitalName}.`,
      required: ["marcar-via", "desviar", "parche"],
      actions: actions([
        ["marcar-via", `Marcar huecos en ${places.roadName}`],
        ["desviar", "Desviar buses y ambulancias"],
        ["parche", "Parche provisional"],
      ]),
      peopleLabel: "Viajes recuperados",
      timeLabel: "Minutos extra de viaje",
      daysLabel: "Días de vía deteriorada",
    };
  }

  if (kind === "mineria") {
    const water = places.waterName ?? "la fuente hídrica";
    return {
      ...base,
      title: `Alerta por minería ilegal y contaminación de ${water} en ${t.name}.`,
      character: "Funcionario de la CAR",
      characterRole: "Autoridad ambiental",
      coordinatorLine: `Alcalde, hay indicios sobre ${water}. La CAR, la Fiscalía y el Ejército pueden entrar si usted cierra el paso y cuida el acueducto.`,
      designHint: `Marca ${water}, avisa a la CAR y coordina el operativo con Fiscalía y Ejército sin inventar un cierre ilegal.`,
      pressQuestion: `¿Qué pasa con el agua de ${water} y quién entra al operativo?`,
      promiseAsker: "Funcionario de la CAR",
      promiseText: `Entregar el muestreo de ${water} y el informe del operativo.`,
      impactTimely: `La CAR toma muestras en ${water}. Fiscalía y Ejército acompañan el operativo y el acueducto queda vigilado.`,
      impactDelayed: `La mancha siguió bajando por ${water}. El acueducto restringió captación.`,
      required: ["fuente", "car", "operativo"],
      actions: actions([
        ["fuente", `Marcar ${water}`],
        ["car", "Avisar a la CAR"],
        ["operativo", "Operativo con Fiscalía y Ejército"],
      ]),
      peopleLabel: "Personas con agua vigilada",
      timeLabel: "Horas hasta el muestreo",
      daysLabel: "Días de restricción",
    };
  }

  return {
    ...base,
    title: `La caja de ${t.name} no alcanza para la nómina o hay una obra parada.`,
    character: "Secretaria de Hacienda",
    characterRole: "Hacienda municipal",
    coordinatorLine: `Alcalde, los vecinos llegan a ${places.squareName}. Si no explica la caja y prioriza nómina u obra, la protesta crece.`,
    designHint: `Reúne a los vecinos en ${places.squareName}, prioriza nómina o la obra parada y publica el recorte.`,
    pressQuestion: `¿Se paga la nómina este mes y qué pasa con la obra?`,
    promiseAsker: "Vocera de vecinos",
    promiseText: `Publicar el flujo de caja y la fecha de pago o de reinicio de obra.`,
    impactTimely: `Hay explicación en ${places.squareName}, prioridad de nómina y un recorte publicado.`,
    impactDelayed: `Los vecinos siguieron en ${places.squareName}. La nómina quedó en duda y la obra siguió parada.`,
    required: ["plaza", "priorizar", "explicar"],
    actions: actions([
      ["plaza", `Explicar en ${places.squareName}`],
      ["priorizar", "Priorizar nómina u obra"],
      ["explicar", "Publicar el recorte"],
    ]),
    peopleLabel: "Vecinos atendidos",
    timeLabel: "Días hasta el pago o reinicio",
    daysLabel: "Días de obra o nómina en duda",
  };
}

function adaptation(kind: CrisisKind, t: Territory, map: UrbanMap, places: SituationPlaces) {
  if (kind === "inundacion" && !places.bridgeNearWater) {
    return places.waterName
      ? `No hay puente vehicular junto al agua en el recorte OSM. La creciente se adapta a ${places.waterName}.`
      : "No hay río ni puente en el recorte OSM. La creciente usa un cauce aproximado y se marca como escenario.";
  }
  if (kind === "deslizamiento" && !MOUNTAIN.has(t.region)) {
    return `Este territorio no es de montaña andina. El deslizamiento se adapta a ${places.roadName}.`;
  }
  if (kind === "mineria" && !places.waterName) {
    return "No hay fuente con nombre en OSM. La alerta usa la vía y el acueducto de la cabecera.";
  }
  if (map.source === "aproximado") return "Mapa aproximado: los nombres de lugares son de cabecera, no un trazado OSM completo.";
  return null;
}

export function orderSynonyms(kind: CrisisKind): Record<string, string[]> {
  const common: Record<string, string[]> = {
    cerrar: ["cierra", "cerrar", "cierre", "clausura"],
    albergue: ["albergue", "colegio", "escuela", "habilita", "habilitar"],
    desviar: ["desvia", "desviar", "desvio", "ruta", "norte", "sur", "oriente", "occidente"],
    bloquear: ["bloqueo", "bloquear", "paro", "plaza"],
    dialogo: ["dialogo", "mesa", "negociar", "negociacion"],
    abastecer: ["abastec", "camion", "suministro"],
    carrotanque: ["carrotanque", "carrotanques", "tanque"],
    hospital: ["hospital", "salud", "puesto"],
    colegio: ["colegio", "escuela"],
    tarifa: ["tarifa", "subsidio", "esp"],
    planta: ["planta", "energia", "luz"],
    fumigar: ["fumiga", "fumigar", "brigada"],
    campana: ["campana", "campaña", "prevencion"],
    patrulla: ["patrulla", "patrullaje"],
    camara: ["camara", "cai", "camara"],
    consejo: ["consejo", "ejercito", "seguridad"],
    cupos: ["cupo", "cupos", "matricula"],
    punto: ["punto", "acopio", "basura"],
    explicar: ["explica", "explicar", "vecinos", "recorte"],
    "marcar-via": ["hueco", "huecos", "via", "marcar"],
    parche: ["parche", "tapar", "bacheo"],
    fuente: ["fuente", "rio", "quebrada", "agua"],
    car: ["car", "ambiental"],
    operativo: ["operativo", "fiscalia", "ejercito"],
    plaza: ["plaza", "vecinos", "cabildo"],
    priorizar: ["nomina", "obra", "prioriza", "priorizar"],
  };
  void kind;
  return common;
}
