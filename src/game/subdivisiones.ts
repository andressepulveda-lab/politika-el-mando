import { geoArea } from "d3-geo";

export type LugarKind = "vereda" | "barrio" | "comuna";
export type GeometriaLugar = "poligono" | "punto" | "sin_geometria";
export type PrecisionBarrio = "oficial" | "osm" | "aproximado" | "sector_dane";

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
  precision: PrecisionBarrio | null;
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
  precision: PrecisionBarrio | null;
  referencia: boolean;
}

export interface SubdivisionPack {
  divipola: string;
  veredas: SubdivisionFeature[];
  comunas: SubdivisionFeature[];
  barrios: SubdivisionFeature[];
  barriosEstado: "ok" | "sin_datos";
  veredasFuente: string;
  comunasFuente: string | null;
  comunasOrigen: string | null;
  barriosFuente: string | null;
  barriosFuentesOficiales: string[];
  barriosPrecision: PrecisionBarrio | null;
  nombresFuente: string | null;
  nota: string | null;
}

interface IndiceRow {
  veredas_fuente?: string;
  veredas_archivo?: string | null;
  barrios_fuente?: string | null;
  barrios_archivo?: string | null;
  barrios_fuentes_oficiales?: string[] | null;
  comunas_fuente?: string | null;
  comunas_origen?: string | null;
  comunas_archivo?: string | null;
  barrios_nombres_archivo?: string | null;
  barrios_nombres_fuente?: string | null;
  barrios_precision?: string | null;
  barrios_fuentes?: string[] | null;
}

interface NombreOficial {
  numero_indice?: string;
  codigo?: string;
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

export function precisionBarrio(precision: string | null | undefined): PrecisionBarrio | null {
  if (precision === "oficial" || precision === "osm" || precision === "aproximado" || precision === "sector_dane") return precision;
  return null;
}

export function etiquetaPrecision(precision: PrecisionBarrio | null | undefined) {
  if (precision === "oficial") return "Límite oficial";
  if (precision === "osm") return "OpenStreetMap";
  if (precision === "aproximado") return "Límite aproximado";
  if (precision === "sector_dane") return "Sector DANE (sin nombre oficial)";
  return null;
}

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
    .replace(/^\d+\s+/u, "")
    .replace(/^(barrio|barriio|urbanizacion|urb|condominio|cond|sector|ind)\.?\s+/u, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function planoKey(raw: string) {
  return raw
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLocaleLowerCase("es-CO")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/^\d+\s+/u, "");
}

function nucleoNombre(raw: string) {
  return planoKey(raw)
    .replace(/^(barrio|barriio|urbanizacion|urb|condominio|cond|sector|ind)\s+/u, "")
    .replace(/\by\b/g, " ")
    .replace(/\s+/g, " ")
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
  const precision = kind === "barrio" ? precisionBarrio(typeof props.precision === "string" ? props.precision : null) : null;
  const referencia = props.referencia === true;
  const visibleName = precision === "sector_dane" ? rawName : nombreVisible(rawName);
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
      name: visibleName,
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
      precision,
      referencia,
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
    name: visibleName,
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
    precision,
    referencia,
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

function anclaMunicipio(veredas: SubdivisionFeature[], comunas: SubdivisionFeature[]) {
  const base = comunas.length ? comunas : veredas;
  if (!base.length) return null;
  return {
    lat: base.reduce((sum, feature) => sum + feature.lat, 0) / base.length,
    lng: base.reduce((sum, feature) => sum + feature.lng, 0) / base.length,
  };
}

function elegirGeometria(item: NombreOficial, candidatas: SubdivisionFeature[]) {
  if (!candidatas.length) return null;
  const pedida = item.geometria === "punto" ? "punto" : item.geometria === "poligono" ? "poligono" : null;
  const delTipo = pedida ? candidatas.filter((feature) => feature.tipo === pedida) : candidatas;
  const pool = delTipo.length ? delTipo : candidatas;
  const comuna = item.comuna?.trim();
  if (comuna) {
    const misma = pool.filter((feature) => feature.comuna && claveNombre(feature.comuna) === claveNombre(comuna));
    if (misma.length === 1) return misma[0];
    if (misma.length > 1) return null;
  }
  return pool.length === 1 ? pool[0] : null;
}

function mezclarNombres(oficiales: NombreOficial[], geometrias: SubdivisionFeature[], comunas: SubdivisionFeature[], veredas: SubdivisionFeature[], fuenteLista: string) {
  const usados = new Set<string>();
  const vinculados = new Map<number, SubdivisionFeature>();
  const libres = () => geometrias.filter((feature) => !usados.has(feature.id));
  const tomar = (index: number, feature: SubdivisionFeature | null) => {
    if (!feature || usados.has(feature.id) || vinculados.has(index)) return;
    usados.add(feature.id);
    vinculados.set(index, feature);
  };
  const orden = oficiales.map((_, index) => index).sort((a, b) => Number(Boolean(oficiales[b].geometria)) - Number(Boolean(oficiales[a].geometria)));

  for (const index of orden) {
    const item = oficiales[index];
    const plano = planoKey(item.nombre_en_plano || item.nombre || "");
    if (!plano) continue;
    const porPot = libres().filter((feature) => feature.nombrePot && planoKey(feature.nombrePot) === plano);
    tomar(index, elegirGeometria(item, porPot.length ? porPot : libres().filter((feature) => planoKey(feature.rawName) === plano)));
  }
  for (const index of orden) {
    if (vinculados.has(index)) continue;
    const item = oficiales[index];
    const nucleo = nucleoNombre(item.nombre_en_plano || item.nombre || "");
    if (!nucleo) continue;
    tomar(index, elegirGeometria(item, libres().filter((feature) => nucleoNombre(feature.rawName) === nucleo || (feature.nombrePot ? nucleoNombre(feature.nombrePot) === nucleo : false))));
  }

  const repetidos = new Map<string, number>();
  for (const item of oficiales) {
    const rawName = (item.nombre ?? "").trim();
    if (!rawName) continue;
    const key = nucleoNombre(rawName);
    repetidos.set(key, (repetidos.get(key) ?? 0) + 1);
  }
  const municipio = anclaMunicipio(veredas, comunas);
  const barrios: SubdivisionFeature[] = [];
  oficiales.forEach((item, index) => {
    const rawName = (item.nombre ?? "").trim();
    if (!rawName) return;
    const usable = vinculados.get(index) ?? null;
    const comuna = item.comuna?.trim() || usable?.comuna || null;
    const ancla = usable ?? anclaDeComuna(comunas, veredas, comuna) ?? municipio;
    const visible = nombreVisible(rawName);
    const tipoPlano = item.tipo_en_plano?.trim();
    const name = (repetidos.get(nucleoNombre(rawName)) ?? 0) > 1 && tipoPlano
      ? `${visible} (${tipoPlano})`
      : visible;
    const codigo = item.numero_indice ?? item.codigo ?? null;
    barrios.push({
      id: `barrio-nombre-${index}-${codigo ?? "s"}`,
      kind: "barrio",
      name,
      rawName,
      codigo,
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
      comunaTipo: comuna ? (usable?.comunaTipo ?? (comuna.toLocaleLowerCase("es-CO").includes("localidad") ? "localidad" : "comuna")) : null,
      nombrePot: item.nombre_en_plano ?? null,
      precision: usable?.precision ?? null,
      referencia: false,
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
    const veredasPath = row?.veredas_archivo ?? (row ? null : `veredas/${divipola}.geojson`);
    const barriosPath = row?.barrios_archivo ?? (row ? null : `barrios/${divipola}.geojson`);
    const comunasPath = row?.comunas_archivo ?? null;
    const nombresPath = row?.barrios_nombres_archivo ?? null;
    const [veredasFile, barriosFile, comunasFile, nombresFile] = await Promise.all([
      veredasPath ? readJson(`/data/subdivisiones/${veredasPath}`) : Promise.resolve(null),
      barriosPath ? readJson(`/data/subdivisiones/${barriosPath}`) : Promise.resolve(null),
      comunasPath ? readJson(`/data/subdivisiones/${comunasPath}`) : Promise.resolve(null),
      nombresPath ? readJson(`/data/subdivisiones/${nombresPath}`) : Promise.resolve(null),
    ]);
    const veredas = featuresOf(veredasFile, "vereda").filter((feature) => {
      if (divipola !== "76147") return true;
      return !/guan[aá]bano/i.test(feature.rawName);
    });
    const comunas = featuresOf(comunasFile, "comuna");
    const geometrias = featuresOf(barriosFile, "barrio").filter((feature) => !feature.referencia);
    const lista = nombresFile && typeof nombresFile === "object" ? nombresFile as { fuente?: string; nombres?: NombreOficial[] } : null;
    const nombresFuente = lista?.fuente ?? row?.barrios_nombres_fuente ?? null;
    const barrios = geometrias.length
      ? geometrias
      : lista?.nombres?.length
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
      comunasOrigen: comunas.length ? (row?.comunas_origen ?? (comunas.some((feature) => /derivad/i.test(feature.fuente)) ? "derivada" : null)) : null,
      barriosFuente: geometrias.length ? (row?.barrios_fuente ?? geometrias[0]?.fuente ?? null) : null,
      barriosFuentesOficiales: row?.barrios_fuentes_oficiales?.filter(Boolean) ?? row?.barrios_fuentes?.filter(Boolean) ?? [],
      barriosPrecision: precisionBarrio(row?.barrios_precision) ?? geometrias.find((feature) => feature.precision)?.precision ?? null,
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
    precision: feature.precision,
  };
}

export function etiquetaLugar(lugar: LugarElegido) {
  if (lugar.kind === "barrio" && lugar.precision === "sector_dane") {
    return lugar.comuna ? `${lugar.name}, en ${lugar.comuna}` : lugar.name;
  }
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
  const raw = query
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLocaleLowerCase("es-CO")
    .replace(/\s+/g, " ")
    .trim();
  const q = claveNombre(query);
  if (raw.length < 2) return [];
  const fold = (value: string) => value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLocaleLowerCase("es-CO");
  return [...pack.barrios, ...pack.comunas, ...pack.veredas]
    .filter((feature) => {
      const names = [feature.name, feature.rawName, feature.comuna ?? ""].map(fold);
      if (names.some((name) => name.includes(raw))) return true;
      if (q.length < 2) return false;
      return claveNombre(feature.name).includes(q) || claveNombre(feature.rawName).includes(q) || (feature.comuna ? claveNombre(feature.comuna).includes(q) : false);
    })
    .slice(0, 12);
}

export function elegirLugar(state: import("../types").GameState, lugar: LugarElegido) {
  const next = structuredClone(state);
  next.lugar = lugar;
  const detalle = lugar.tipo === "sin_geometria"
    ? (lugar.comuna
      ? " No hay geometría publicada de ese barrio: queda ubicado en su comuna, sin un límite inventado."
      : " No hay geometría publicada de ese barrio: queda ubicado en el municipio, sin un límite inventado.")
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
  if (pack.comunasFuente || pack.comunasOrigen === "derivada") {
    const derivada = pack.comunasOrigen === "derivada" || /derivad/i.test(pack.comunasFuente ?? "");
    const osm = /openstreetmap|odbl/i.test(pack.comunasFuente ?? "");
    if (derivada) {
      parts.push("Comunas: derivadas de la unión de los barrios de barrios_deval (IDE del Valle). No son un límite oficial publicado como capa propia.");
    } else if (osm) {
      parts.push("Comunas: © colaboradores de OpenStreetMap, ODbL.");
    } else if (pack.comunasFuente) {
      parts.push(`Comunas: ${pack.comunasFuente}.`);
    }
  }
  const fuentes = `${pack.barriosFuente ?? ""} ${pack.barriosFuentesOficiales.join(" ")} ${pack.barrios.map((feature) => feature.fuente).join(" ")}`;
  const precisiones = new Set(pack.barrios.map((feature) => feature.precision).filter(Boolean));
  if (pack.barriosFuentesOficiales.length) parts.push(`Barrios: ${pack.barriosFuentesOficiales.join("; ")}.`);
  else if (pack.barriosFuente) parts.push(`Barrios: ${pack.barriosFuente}.`);
  if (precisiones.has("aproximado")) parts.push("Los límites aproximados usan nombres reales sobre el casco urbano y no son un lindero oficial.");
  if (precisiones.has("sector_dane") || /mgn|dane/i.test(fuentes)) parts.push("Sectores urbanos: DANE, MGN 2025.");
  if (/igac/i.test(fuentes)) parts.push("Casco urbano y nombres geográficos: IGAC, CC BY 4.0.");
  if (/openstreetmap|odbl|overture/i.test(`${pack.comunasFuente ?? ""} ${fuentes}`)) {
    parts.push("Barrios y comunas de OpenStreetMap u Overture: © colaboradores de OpenStreetMap, ODbL.");
  }
  return parts.join(" ");
}
