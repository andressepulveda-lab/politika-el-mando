import type { GameState, Territory } from "../types";
import { festivalQuarter, type Identidad, type RiesgoTipo } from "./identidad";
import type { UrbanMap } from "./osmUrban";

export type FestivalChoice = "banos" | "seguridad" | "pasar";
export type HarvestChoice = "vender" | "guardar" | "fiar";

export interface PuebloState {
  divipola: string;
  quarter: number;
  festival: null | {
    nombre: string;
    fuente: string;
    mesEstimado: boolean;
    open: boolean;
    choice: FestivalChoice | null;
    result: string | null;
  };
  harvest: null | {
    producto: string;
    tipo: string;
    fuente: string;
    price: number;
    prev: number;
    choice: HarvestChoice | null;
    result: string | null;
  };
  alert: null | {
    tipo: RiesgoTipo;
    label: string;
    fuente: string;
    open: boolean;
    left: number;
    endsAt: number | null;
    evacuated: string[];
    hit: string[];
    result: string | null;
  };
  voice: { who: string; text: string } | null;
  jump: { text: string; tone: "up" | "down" } | null;
  held?: boolean;
}

const RISK_LABEL: Record<RiesgoTipo, string> = {
  inundacion: "Creciente",
  avalancha: "Avalancha",
  derrumbe: "Derrumbe",
  sequia: "Sequía",
};

function hash(text: string) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function accentOf(region: Territory["region"]) {
  if (region === "caribe") return "caribe";
  if (region === "pacifico") return "pacifico";
  if (region === "llano") return "llano";
  if (region === "amazonia") return "amazonia";
  if (region === "cafetero") return "cafetero";
  return "andino";
}

export function localVoice(region: Territory["region"], who: "cura" | "jac" | "tendero" | "moto" | "concejal", beat: string) {
  const accent = accentOf(region);
  const call = accent === "caribe" ? "Ajá, alcalde"
    : accent === "pacifico" ? "Oiga, vea, alcalde"
      : accent === "llano" ? "Mire, compa alcalde"
        : accent === "amazonia" ? "Vecino alcalde"
          : accent === "cafetero" ? "Hombre, alcalde"
            : "Sumercé, alcalde";
  const lines: Record<typeof who, string> = {
    cura: accent === "caribe"
      ? `${call}, el parlante del atrio ya prendió y la plaza no cabe un alma. ${beat}`
      : accent === "pacifico"
        ? `${call}, la marimba no espera y la plaza ya está llena. ${beat}`
        : `${call}, la plaza ya tiene gente y el parlante del atrio no perdona. ${beat}`,
    jac: accent === "llano"
      ? `${call}, la JAC ya puso la olla y el café está tinto de verdad. ${beat}`
      : `${call}, la JAC ya puso la olla. ${beat}`,
    tendero: accent === "cafetero"
      ? `${call}, yo fío el tinto, pero el precio de la cosecha no se fía solo. ${beat}`
      : `${call}, yo fío la gaseosa, pero el precio de la cosecha no se fía solo. ${beat}`,
    moto: accent === "amazonia"
      ? `${call}, si el caño crece yo no cruzo ni con la moto ni con la canoa. ${beat}`
      : `${call}, si el barrio se inunda yo no paso con la moto. ${beat}`,
    concejal: `${call}, el pueblo vecino ya publicó su marcador y yo no me voy a quedar callado. ${beat}`,
  };
  return { who: who === "jac" ? "Presidenta de la JAC" : who === "cura" ? "El cura" : who === "tendero" ? "El tendero" : who === "moto" ? "El mototaxista" : "El concejal de la oposición", text: lines[who] };
}

function priceFor(id: string, quarter: number, base: number) {
  const swing = ((hash(`${id}:${quarter}:precio`) % 37) - 18) / 100;
  return Math.max(40, Math.round(base * (1 + swing)));
}

export function ensurePueblo(game: GameState, territory: Territory, identity: Identidad | null, map: UrbanMap | null): GameState {
  if (game.pueblo && game.pueblo.divipola === territory.id && game.pueblo.quarter === game.quarter) {
    if (!game.pueblo.held || !game.tutorialDone || game.mode === "explorador") return game;
    const released = structuredClone(game);
    const pueblo = released.pueblo!;
    pueblo.held = false;
    if (pueblo.alert && !pueblo.alert.result) {
      pueblo.alert.open = true;
      pueblo.alert.endsAt = null;
      pueblo.alert.left = 16;
    }
    if (pueblo.festival && !pueblo.festival.choice) pueblo.festival.open = true;
    return released;
  }
  const next = structuredClone(game);
  const fest = identity?.fiesta ? festivalQuarter(territory.id, identity.fiesta) : null;
  const yearQuarter = ((game.quarter - 1) % 4) + 1;
  const festivalOn = Boolean(fest && fest.quarter === yearQuarter);
  const product = identity?.producto ?? null;
  const base = product?.tipo === "ganaderia" ? 180 : 120;
  const price = product ? priceFor(territory.id, game.quarter, base) : 0;
  const prev = product ? priceFor(territory.id, Math.max(1, game.quarter - 1), base) : 0;
  const risks = identity?.riesgos ?? [];
  const risk = risks[0] ?? null;
  const openedLast = (game.city?.works ?? []).some((work) => work.stage === "apertura" && work.openedQuarter === game.quarter - 1);
  const alertOn = Boolean(!openedLast && risk && map && (hash(`${territory.id}:${game.quarter}:riesgo`) % 3 !== 0 || game.climate === "nina" || game.climate === "nino"));
  const held = game.mode !== "explorador" && !game.tutorialDone;
  next.pueblo = {
    divipola: territory.id,
    quarter: game.quarter,
    festival: festivalOn && identity?.fiesta && fest ? {
      nombre: identity.fiesta.nombre,
      fuente: identity.fiesta.fuente,
      mesEstimado: fest.mesEstimado,
      open: !held,
      choice: null,
      result: null,
    } : null,
    harvest: product ? {
      producto: product.nombre,
      tipo: product.tipo,
      fuente: product.fuente,
      price,
      prev,
      choice: null,
      result: null,
    } : null,
    alert: alertOn && risk ? {
      tipo: risk.tipo,
      label: RISK_LABEL[risk.tipo],
      fuente: `${risk.fuente}. ${risk.eventos} eventos de ese tipo en el municipio`,
      open: !held,
      left: 16,
      endsAt: null,
      evacuated: [],
      hit: [],
      result: null,
    } : null,
    voice: held
      ? localVoice(territory.region, "jac", "Primero decide en la plaza. El resto del trimestre viene después.")
      : festivalOn
      ? localVoice(territory.region, "jac", "Si no hay baños, la fiesta se nos vuelve un reclamo.")
      : alertOn
        ? localVoice(territory.region, "moto", "Toque los barrios de la orilla antes de que llegue el agua.")
        : product
          ? localVoice(territory.region, "tendero", price >= prev ? "Hoy la cosecha se paga mejor que el trimestre pasado." : "El precio bajó y en la tienda ya lo están comentando.")
          : null,
    jump: null,
    held,
  };
  return next;
}

function keepCity(next: GameState, game: GameState) {
  next.city = game.city;
  return next;
}

function bump(game: GameState, text: string, tone: "up" | "down") {
  if (!game.pueblo) return;
  game.pueblo.jump = { text, tone };
}

export function chooseFestival(game: GameState, territory: Territory, choice: FestivalChoice): GameState {
  const next = structuredClone(game);
  const fest = next.pueblo?.festival;
  if (!fest || !fest.open) return game;
  fest.open = false;
  fest.choice = choice;
  if (choice === "banos") {
    next.treasury -= 18_000_000;
    next.indicators.salud = Math.min(100, next.indicators.salud + 2);
    next.indicators.aprobacion = Math.min(100, next.indicators.aprobacion + 2);
    fest.result = "Puso baños. La plaza quedó usable y la JAC lo contó en la misa.";
    bump(next, "+2 aprobación", "up");
  } else if (choice === "seguridad") {
    next.treasury -= 24_000_000;
    next.indicators.seguridad = Math.min(100, next.indicators.seguridad + 3);
    next.indicators.aprobacion = Math.min(100, next.indicators.aprobacion + 1);
    fest.result = "Reforzó la seguridad. Hubo música hasta tarde y menos empujones.";
    bump(next, "+3 seguridad", "up");
  } else {
    next.indicators.salud = Math.max(0, next.indicators.salud - 3);
    next.indicators.aprobacion = Math.max(0, next.indicators.aprobacion - 3);
    next.mood = "tension";
    fest.result = "Lo dejó pasar. Al otro día la plaza amaneció con basura y un reclamo en la emisora.";
    bump(next, "−3 aprobación", "down");
  }
  next.pueblo!.voice = localVoice(territory.region, choice === "pasar" ? "concejal" : "cura", fest.result);
  next.log.unshift(`${fest.nombre}: ${fest.result}`);
  return keepCity(next, game);
}

export function chooseHarvest(game: GameState, territory: Territory, choice: HarvestChoice): GameState {
  const next = structuredClone(game);
  const harvest = next.pueblo?.harvest;
  if (!harvest || harvest.choice) return game;
  harvest.choice = choice;
  const up = harvest.price >= harvest.prev;
  if (choice === "vender") {
    const gain = Math.round(harvest.price * 180_000);
    next.treasury += gain;
    harvest.result = up
      ? `Vendió con el precio arriba. Entraron ${Math.round(gain / 1_000_000)} millones del juego.`
      : `Vendió aunque el precio bajó. Entró caja, pero el tendero torció la boca.`;
    bump(next, `+${Math.round(gain / 1_000_000)} millones`, "up");
  } else if (choice === "guardar") {
    next.indicators.empleo = Math.min(100, next.indicators.empleo + 1);
    harvest.result = up
      ? "Guardó la cosecha. El precio venía subiendo y el pueblo espera vender después."
      : "Guardó la cosecha para no regalarla. Las bodegas quedaron llenas.";
    bump(next, "cosecha guardada", "up");
  } else {
    next.treasury -= 12_000_000;
    next.indicators.aprobacion = Math.min(100, next.indicators.aprobacion + 2);
    harvest.result = "Fió un apoyo a los productores. La plaza lo agradeció y la caja lo sintió.";
    bump(next, "+2 aprobación", "up");
  }
  next.pueblo!.voice = localVoice(territory.region, "tendero", harvest.result);
  next.log.unshift(`${harvest.producto}: ${harvest.result}`);
  return keepCity(next, game);
}

export function evacuateSector(game: GameState, territory: Territory, sectorId: string, sectorName: string): GameState {
  const next = structuredClone(game);
  const alert = next.pueblo?.alert;
  if (!alert || !alert.open) return game;
  if (!alert.evacuated.includes(sectorId)) alert.evacuated.push(sectorId);
  next.pueblo!.voice = localVoice(territory.region, "moto", `${sectorName} ya va saliendo hacia la plaza.`);
  bump(next, `${sectorName} evacuado`, "up");
  return keepCity(next, game);
}

export function armAlert(game: GameState): GameState {
  const alert = game.pueblo?.alert;
  if (!alert?.open || alert.endsAt || game.pueblo?.festival?.open) return game;
  const next = structuredClone(game);
  next.pueblo!.alert!.endsAt = Date.now() + 16000;
  next.pueblo!.alert!.left = 16;
  return keepCity(next, game);
}

export function tickAlert(game: GameState, territory: Territory, sectorIds: string[]): GameState {
  const alert = game.pueblo?.alert;
  if (!alert || !alert.open) return game;
  if (game.pueblo?.festival?.open) return game;
  if (!alert.endsAt) return game;
  const next = structuredClone(game);
  const live = next.pueblo!.alert!;
  live.left = Math.max(0, Math.ceil((live.endsAt! - Date.now()) / 1000));
  if (live.left > 0) return keepCity(next, game);
  live.open = false;
  const missed = sectorIds.filter((id) => !live.evacuated.includes(id));
  live.hit = missed.slice(0, live.tipo === "sequia" ? 1 : 3);
  if (live.hit.length === 0) {
    next.indicators.aprobacion = Math.min(100, next.indicators.aprobacion + 3);
    live.result = `${live.label}: evacuó a tiempo. El agua o el polvo no encontraron gente en la orilla.`;
    bump(next, "+3 aprobación", "up");
  } else {
    next.indicators.salud = Math.max(0, next.indicators.salud - live.hit.length);
    next.indicators.aprobacion = Math.max(0, next.indicators.aprobacion - 2 - live.hit.length);
    next.mood = "tension";
    live.result = `${live.label}: ${live.hit.length} barrios no alcanzaron a salir. Quedó daño visible y un reclamo.`;
    bump(next, "barrios golpeados", "down");
  }
  next.pueblo!.voice = localVoice(territory.region, "jac", live.result);
  next.log.unshift(live.result);
  return keepCity(next, game);
}

export function settlePueblo(game: GameState, territory: Territory): GameState {
  const pueblo = game.pueblo;
  if (!pueblo || pueblo.divipola !== territory.id || pueblo.quarter !== game.quarter) return game;
  let next = game;
  if (pueblo.festival?.open) next = chooseFestival(next, territory, "pasar");
  if (pueblo.alert?.open) {
    const sectors = next.city?.sectors.map((sector) => sector.id) ?? [];
    const forced = structuredClone(next);
    if (forced.pueblo?.alert) {
      forced.pueblo.alert.endsAt = Date.now() - 1;
      forced.pueblo.alert.left = 0;
    }
    next = tickAlert(forced, territory, sectors);
  }
  return next;
}

export function neighborTable(territory: Territory, catalog: { id: string; name: string; departmentId: string; lat: number; lon: number; kind: string }[], score: number, approval: number, quarter = 1) {
  const peers = catalog
    .filter((item) => item.kind === "municipio" && item.departmentId === territory.departmentId && item.id !== territory.id)
    .map((item) => {
      const d = Math.hypot(item.lat - territory.lat, item.lon - territory.lon);
      const rival = 42 + (hash(`${item.id}:marcador:${quarter}`) % 36);
      return { id: item.id, name: item.name, d, score: rival, approval: 38 + (hash(`${item.id}:aprob:${quarter}`) % 30) };
    })
    .sort((a, b) => a.d - b.d)
    .slice(0, 4);
  const rows = [
    { id: territory.id, name: territory.name, score, approval, you: true },
    ...peers.map((item) => ({ id: item.id, name: item.name, score: item.score, approval: item.approval, you: false })),
  ].sort((a, b) => b.score - a.score);
  return rows;
}
