import { geoArea } from "d3-geo";

export type LugarKind = "vereda" | "barrio" | "comuna";
export type GeometriaLugar = "poligono" | "punto" | "sin_geometria";

export interface LugarElegido {
  kind: LugarKind;
  id: string;
  name: string;
  lat: number;
  lng: number;
  fuente: string;
  tipo: GeometriaLugar;
  comuna: string | null;
  comunaTipo: string | null;
}

export interface SubdivisionFeature {
  id: string;
  kind: LugarKind;
  name: string;
  rawName: string;
  codigo: string | null;
  categoria: string | null;
  tipo: GeometriaLugar;
  fuente: string;
  lat: number;
  lng: number;
  area: number;
  rings: [number, number][][];
  polygons: [number, number][][][];
  point: [number, number] | null;
  comuna: string | null;
  comunaTipo: string | null;
  nombrePot: string | null;
}

export interface SubdivisionPack {
  divipola: string;
  veredas: SubdivisionFeature[];
  comunas: SubdivisionFeature[];
  barrios: SubdivisionFeature[];
  barriosEstado: "ok" | "sin_datos";
  veredasFuente: string;
  comunasFuente: string | null;
  barriosFuente: string | null;
  nombresFuente: string | null;
  nota: string | null;
}

interface IndiceRow {
  veredas_fuente?: string;
  barrios_fuente?: string | null;
  barrios_archivo?: string | null;
  comunas_fuente?: string | null;
  comunas_archivo?: string | null;
  barrios_nombres_archivo?: string | null;
  barrios_nombres_fuente?: string | null;
}

interface NombreOficial {
  numero_indice?: string;
  nombre?: string;
  nombre_en_plano?: string;
  tipo_en_plano?: string;
  comuna?: string;
  fuente?: string;
  geometria?: string | null;
}

const SMALL = new Set(["de", "del", "la", "las", "los", "el", "y", "e"]);
const cache = new Map<string, Promise<SubdivisionPack>>();
const ready = new Map<string, SubdivisionPack>();

export function nombreVisible(raw: string) {
  return raw.trim().toLocaleLowerCase("es-CO").split(/\s+/).map((word, index) => {
    if (index > 0 && SMALL.has(word)) return word;
    return word.charAt(0).toLocaleUpperCase("es-CO") + word.slice(1);
  }).join(" ");
}

export function claveNombre(raw: string) {
  return raw
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLocaleLowerCase("es-CO")
    .replace(/^(barrio|urbanizacion|urb|condominio|cond|sector)\.?\s+/u, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function pointInRing(lng: number, lat: number, ring: [number, number][]) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    const hit = yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / ((yj - yi) || 1e-12) + xi;
    if (hit) inside = !inside;
  }
  return inside;
}

export function pointInFeature(feature: SubdivisionFeature, lng: number, lat: number) {
  if (feature.tipo !== "poligono") return false;
  return feature.polygons.some((polygon) => {
    if (!polygon[0] || !pointInRing(lng, lat, polygon[0])) return false;
    return !polygon.slice(1).some((hole) => pointInRing(lng, lat, hole));
  });
}

function ringArea(ring: [number, number][]) {
  let area = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    area += ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
  }
  return Math.abs(area / 2);
}

function ringCentroid(ring: [number, number][]) {
  let x = 0;
  let y = 0;
  let a = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const cross = ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
    a += cross;
    x += (ring[j][0] + ring[i][0]) * cross;
    y += (ring[j][1] + ring[i][1]) * cross;
  }
  if (Math.abs(a) < 1e-12) {
    const lng = ring.reduce((sum, point) => sum + point[0], 0) / Math.max(1, ring.length);
    const lat = ring.reduce((sum, point) => sum + point[1], 0) / Math.max(1, ring.length);
    return { lng, lat };
  }
  return { lng: x / (3 * a), lat: y / (3 * a) };
}

export function rewindPolygons(polygons: [number, number][][][]): [number, number][][][] {
  const geometry = { type: "MultiPolygon" as const, coordinates: polygons };
  if (geoArea(geometry as never) <= Math.PI) return polygons;
  return polygons.map((polygon) => polygon.map((ring) => ring.slice().reverse()));
}

export function rewindRings(rings: [number, number][][]): [number, number][][] {
  if (!rings.length) return rings;
  return rewindPolygons([rings])[0] ?? rings;
}

function polygonsOf(geometry: { type?: string; coordinates?: unknown }): [number, number][][][] {
  if (!geometry?.coordinates) return [];
  if (geometry.type === "Polygon") {
    const rings = (geometry.coordinates as [number, number][][]).filter((ring) => ring.length >= 3);
    return rings.length ? [rings] : [];
  }
  if (geometry.type === "MultiPolygon") {
    return (geometry.coordinates as [number, number][][][])
      .map((polygon) => polygon.filter((ring) => ring.length >= 3))
      .filter((polygon) => polygon.length > 0);
  }
  return [];
}

function featureFrom(kind: LugarKind, index: number, raw: {
  properties?: Record<string, unknown>;
  geometry?: { type?: string; coordinates?: unknown };
}): SubdivisionFeature | null {
  const props = raw.properties ?? {};
  const rawName = typeof props.nombre === "string" ? props.nombre.trim() : "";
  if (!rawName) return null;
  const geometry = raw.geometry ?? {};
  const fuente = typeof props.fuente === "string"
    ? props.fuente
    : kind === "vereda"
      ? "DANE, Nivel de referencia de veredas 2025"
      : kind === "comuna"
        ? "Fuente de comunas"
        : "Fuente de barrios";
  const codigo = typeof props.codigo === "string" ? props.codigo : typeof props.osm_id === "string" ? props.osm_id : null;
  const categoria = typeof props.categoria === "string" ? props.categoria : typeof props.tipo === "string" ? props.tipo : null;
  const comuna = typeof props.comuna === "string" ? props.comuna : kind === "comuna" ? rawName : null;
  const comunaTipo = typeof props.comuna_tipo === "string" ? props.comuna_tipo : typeof props.tipo === "string" && kind === "comuna" ? props.tipo : null;
  const nombrePot = typeof props.nombre_pot === "string" ? props.nombre_pot : null;
  if (geometry.type === "Point" && Array.isArray(geometry.coordinates)) {
    const [lng, lat] = geometry.coordinates as [number, number];
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
    return {
      id: `${kind}-${codigo ?? index}`,
      kind,
      name: nombreVisible(rawName),
      rawName,
      codigo,
      categoria,
      tipo: "punto",
      fuente,
      lat,
      lng,
      area: 0,
      rings: [],
      polygons: [],
      point: [lng, lat],
      comuna,
      comunaTipo,
      nombrePot,
    };
  }
  const polygons = rewindPolygons(polygonsOf(geometry));
  const rings = polygons.flat();
  if (!rings.length) return null;
  const main = [...polygons].sort((a, b) => ringArea(b[0]) - ringArea(a[0]))[0][0];
  const center = ringCentroid(main);
  return {
    id: `${kind}-${codigo ?? index}`,
    kind,
    name: nombreVisible(rawName),
    rawName,
    codigo,
    categoria,
    tipo: "poligono",
    fuente,
    lat: center.lat,
    lng: center.lng,
    area: polygons.reduce((sum, polygon) => sum + ringArea(polygon[0]), 0),
    rings,
    polygons,
    point: null,
    comuna,
    comunaTipo,
    nombrePot,
  };
}

async function readJson(url: string) {
  const response = await fetch(url);
  if (!response.ok) return null;
  const type = response.headers.get("content-type") ?? "";
  if (type.includes("text/html")) return null;
  return response.json() as Promise<unknown>;
}

function featuresOf(file: unknown, kind: LugarKind) {
  const features = file && typeof file === "object" && Array.isArray((file as { features?: unknown }).features)
    ? (file as { features: { properties?: Record<string, unknown>; geometry?: { type?: string; coordinates?: unknown } }[] }).features
    : [];
  return features.flatMap((feature, index) => {
    const parsed = featureFrom(kind, index, feature);
    return parsed ? [parsed] : [];
  });
}

function anclaDeComuna(comunas: SubdivisionFeature[], veredas: SubdivisionFeature[], comuna: string | null) {
  if (!comuna) return null;
  const key = claveNombre(comuna);
  const directa = comunas.find((feature) => claveNombre(feature.rawName) === key || claveNombre(feature.name) === key);
  if (directa) return directa;
  return veredas.find((feature) => key.includes(claveNombre(feature.rawName)) || key.includes(claveNombre(feature.name))) ?? null;
}

function mezclarNombres(oficiales: NombreOficial[], geometrias: SubdivisionFeature[], comunas: SubdivisionFeature[], veredas: SubdivisionFeature[], fuenteLista: string) {
  const usados = new Set<string>();
  const porPlano = new Map<string, SubdivisionFeature>();
  const porNombre = new Map<string, SubdivisionFeature[]>();
  const planoKey = (raw: string) => raw.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("es-CO").replace(/[^a-z0-9]+/g, " ").trim();
  for (const feature of geometrias) {
    if (feature.nombrePot) porPlano.set(planoKey(feature.nombrePot), feature);
    const key = claveNombre(feature.rawName);
    porNombre.set(key, [...(porNombre.get(key) ?? []), feature]);
  }
  const barrios: SubdivisionFeature[] = [];
  const vinculados = new Map<number, SubdivisionFeature>();
  oficiales.forEach((item, index) => {
    const plano = item.nombre_en_plano ? planoKey(item.nombre_en_plano) : "";
    const linked = plano ? porPlano.get(plano) : undefined;
    if (linked && !usados.has(linked.id)) {
      usados.add(linked.id);
      vinculados.set(index, linked);
    }
  });
  oficiales.forEach((item, index) => {
    if (vinculados.has(index)) return;
    const rawName = (item.nombre ?? "").trim();
    const linked = (porNombre.get(claveNombre(rawName)) ?? []).find((feature) => !usados.has(feature.id));
    if (!linked) return;
    usados.add(linked.id);
    vinculados.set(index, linked);
  });
  const repetidos = new Map<string, number>();
  for (const item of oficiales) {
    const rawName = (item.nombre ?? "").trim();
    if (!rawName) continue;
    const key = claveNombre(rawName);
    repetidos.set(key, (repetidos.get(key) ?? 0) + 1);
  }
  oficiales.forEach((item, index) => {
    const rawName = (item.nombre ?? "").trim();
    if (!rawName) return;
    const usable = vinculados.get(index) ?? null;
    const comuna = item.comuna?.trim() || usable?.comuna || null;
    const ancla = usable ?? anclaDeComuna(comunas, veredas, comuna);
    const visible = nombreVisible(rawName);
    const tipoPlano = item.tipo_en_plano?.trim();
    const name = (repetidos.get(claveNombre(rawName)) ?? 0) > 1 && tipoPlano
      ? `${visible} (${tipoPlano})`
      : visible;
    barrios.push({
      id: `barrio-nombre-${item.numero_indice ?? index}`,
      kind: "barrio",
      name,
      rawName,
      codigo: item.numero_indice ?? null,
      categoria: item.tipo_en_plano ?? usable?.categoria ?? "barrio",
      tipo: usable ? usable.tipo : "sin_geometria",
      fuente: usable ? `${fuenteLista}. Geometría: ${usable.fuente}` : fuenteLista,
      lat: ancla?.lat ?? 0,
      lng: ancla?.lng ?? 0,
      area: usable?.area ?? 0,
      rings: usable?.rings ?? [],
      polygons: usable?.polygons ?? [],
      point: usable?.point ?? null,
      comuna,
      comunaTipo: usable?.comunaTipo ?? ancla?.comunaTipo ?? (comuna?.toLocaleLowerCase("es-CO").includes("localidad") ? "localidad" : "comuna"),
      nombrePot: item.nombre_en_plano ?? null,
    });
  });
  for (const feature of geometrias) {
    if (usados.has(feature.id)) continue;
    barrios.push(feature);
  }
  return barrios;
}

export function loadSubdivisiones(divipola: string) {
  const cached = cache.get(divipola);
  if (cached) return cached;
  const pending = (async () => {
    const indice = await readJson("/data/subdivisiones/indice.json");
    const row = indice && typeof indice === "object" ? (indice as Record<string, IndiceRow>)[divipola] : undefined;
    const [veredasFile, barriosFile, comunasFile, nombresFile] = await Promise.all([
      readJson(`/data/subdivisiones/veredas/${divipola}.geojson`),
      readJson(`/data/subdivisiones/barrios/${divipola}.geojson`),
      row?.comunas_archivo ? readJson(`/data/subdivisiones/${row.comunas_archivo}`) : readJson(`/data/subdivisiones/comunas/${divipola}.geojson`),
      row?.barrios_nombres_archivo ? readJson(`/data/subdivisiones/${row.barrios_nombres_archivo}`) : readJson(`/data/subdivisiones/barrios_nombres/${divipola}.json`),
    ]);
    const veredas = featuresOf(veredasFile, "vereda").filter((feature) => {
      if (divipola !== "76147") return true;
      return !/guan[aá]bano/i.test(feature.rawName);
    });
    const comunas = featuresOf(comunasFile, "comuna");
    const geometrias = featuresOf(barriosFile, "barrio");
    const lista = nombresFile && typeof nombresFile === "object" ? nombresFile as { fuente?: string; nombres?: NombreOficial[] } : null;
    const nombresFuente = lista?.fuente ?? row?.barrios_nombres_fuente ?? null;
    const barrios = lista?.nombres?.length
      ? mezclarNombres(lista.nombres, geometrias, comunas, veredas, nombresFuente ?? "Lista oficial de barrios")
      : geometrias;
    const pack: SubdivisionPack = {
      divipola,
      veredas,
      comunas,
      barrios,
      barriosEstado: barrios.length ? "ok" : "sin_datos",
      veredasFuente: row?.veredas_fuente ?? "DANE, Nivel de referencia de veredas 2025",
      comunasFuente: comunas.length ? (row?.comunas_fuente ?? comunas[0]?.fuente ?? null) : null,
      barriosFuente: geometrias.length ? (row?.barrios_fuente ?? geometrias[0]?.fuente ?? null) : null,
      nombresFuente,
      nota: divipola === "76147"
        ? "Guanábano es centro poblado 76147012, no una vereda. Las veredas del DANE 2025 son Cauca, Coloradas, La Grecia, Modin, Piedra de Moler y Zaragoza."
        : null,
    };
    ready.set(divipola, pack);
    return pack;
  })();
  cache.set(divipola, pending);
  return pending;
}

export function subdivisionesCargadas(divipola: string) {
  return ready.get(divipola) ?? null;
}

export function locateSubdivision(divipola: string, lat: number, lng: number): LugarElegido | null {
  const pack = ready.get(divipola);
  if (!pack) return null;
  const barrio = pack.barrios.find((feature) => pointInFeature(feature, lng, lat));
  const comuna = pack.comunas.find((feature) => pointInFeature(feature, lng, lat));
  const hit = barrio ?? comuna ?? pack.veredas.find((feature) => pointInFeature(feature, lng, lat));
  if (!hit) return null;
  return lugarDe(hit);
}

export function lugarDe(feature: SubdivisionFeature): LugarElegido {
  return {
    kind: feature.kind,
    id: feature.id,
    name: feature.name,
    lat: feature.lat,
    lng: feature.lng,
    fuente: feature.fuente,
    tipo: feature.tipo,
    comuna: feature.comuna,
    comunaTipo: feature.comunaTipo,
  };
}

export function etiquetaLugar(lugar: LugarElegido) {
  const clase = lugar.kind === "vereda"
    ? "la vereda"
    : lugar.kind === "comuna"
      ? (lugar.comunaTipo === "localidad" ? "la localidad" : lugar.comunaTipo === "corregimiento" ? "el corregimiento" : "la comuna")
      : "el barrio";
  const donde = `${clase} ${lugar.name}`;
  if (lugar.kind === "barrio" && lugar.comuna) return `${donde}, en ${lugar.comuna}`;
  return donde;
}

export function buscarSubdivision(pack: SubdivisionPack, query: string) {
  const q = claveNombre(query);
  if (q.length < 2) return [];
  return [...pack.barrios, ...pack.comunas, ...pack.veredas]
    .filter((feature) => claveNombre(feature.name).includes(q) || claveNombre(feature.rawName).includes(q) || (feature.comuna ? claveNombre(feature.comuna).includes(q) : false))
    .slice(0, 12);
}

export function elegirLugar(state: import("../types").GameState, lugar: LugarElegido) {
  const next = structuredClone(state);
  next.lugar = lugar;
  const detalle = lugar.tipo === "sin_geometria"
    ? " No hay geometría publicada de ese barrio: queda ubicado en su comuna, sin un límite inventado."
    : "";
  next.log.unshift(`El despacho queda en ${etiquetaLugar(lugar)}. Fuente: ${lugar.fuente}.${detalle}`);
  if (next.pueblo?.voice) {
    const marca = ` Atención en ${etiquetaLugar(lugar)}.`;
    if (!next.pueblo.voice.text.includes(marca.trim())) {
      next.pueblo.voice = { ...next.pueblo.voice, text: `${next.pueblo.voice.text}${marca}` };
    }
  }
  return next;
}

export function decidirEnLugar(state: import("../types").GameState, pick: "escuchar" | "obra" | "problema") {
  if (!state.lugar) return state;
  const next = structuredClone(state);
  const where = etiquetaLugar(state.lugar);
  if (pick === "escuchar") {
    next.indicators.aprobacion = Math.min(100, next.indicators.aprobacion + 1);
    next.log.unshift(`Decisión ubicada en ${where}: el despacho escuchó a la gente de allí. El efecto es del juego.`);
  } else if (pick === "obra") {
    next.log.unshift(`La próxima obra queda ubicada en ${where}.`);
  } else {
    next.log.unshift(`El problema de este turno se atiende en ${where}. No se inventó un hecho nuevo: se ubicó allí la atención del despacho.`);
  }
  return next;
}

export function atribucionSubdivision(pack: SubdivisionPack) {
  const parts = [`Veredas: ${pack.veredasFuente}.`];
  if (pack.comunasFuente) {
    const osm = /openstreetmap|odbl/i.test(pack.comunasFuente);
    parts.push(osm ? "Comunas: © colaboradores de OpenStreetMap, ODbL." : `Comunas: ${pack.comunasFuente}.`);
  }
  if (pack.barriosFuente) {
    const osm = /openstreetmap|odbl/i.test(pack.barriosFuente);
    parts.push(osm ? "Barrios: © colaboradores de OpenStreetMap, ODbL." : `Barrios: ${pack.barriosFuente}.`);
  } else if (!pack.nombresFuente) {
    parts.push("Barrios: sin datos en las fuentes cargadas.");
  }
  if (pack.nombresFuente) parts.push(`Nombres de barrios: ${pack.nombresFuente}.`);
  const text = parts.join(" ");
  if (/openstreetmap|odbl/i.test(`${pack.comunasFuente ?? ""} ${pack.barriosFuente ?? ""} ${pack.barrios.map((feature) => feature.fuente).join(" ")}`) && !/ODbL/.test(text)) {
    parts.push("© colaboradores de OpenStreetMap, ODbL.");
  }
  return parts.join(" ");
}
