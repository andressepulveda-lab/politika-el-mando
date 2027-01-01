import type { Identidad } from "./identidad";
import { metersBetween, type UrbanMap } from "./osmUrban";

export interface VeredaSitio {
  id: string;
  name: string;
  kind: "vereda" | "corregimiento" | "lugar";
  lat: number;
  lng: number;
  escuela: string | null;
  via: string | null;
  cultivo: string | null;
  fuente: string;
}

interface OverpassEl {
  type: string;
  id: number;
  lat?: number;
  lon?: number;
  tags?: Record<string, string>;
  geometry?: { lat: number; lon: number }[];
}

const ENDPOINTS = [
  "https://overpass.openstreetmap.fr/api/interpreter",
  "https://overpass-api.de/api/interpreter",
];

function kindOf(place: string | undefined): VeredaSitio["kind"] {
  if (place === "hamlet" || place === "isolated_dwelling") return "vereda";
  if (place === "village" || place === "suburb") return "corregimiento";
  return "lugar";
}

function nearestName(lat: number, lng: number, items: { name: string; lat: number; lng: number }[], maxM: number) {
  let best: { name: string; d: number } | null = null;
  for (const item of items) {
    const d = metersBetween({ lat, lng }, item);
    if (d <= maxM && (!best || d < best.d)) best = { name: item.name, d };
  }
  return best?.name ?? null;
}

export async function loadVeredas(map: UrbanMap, identity: Identidad | null): Promise<VeredaSitio[]> {
  const lat = map.center.lat;
  const lng = map.center.lng;
  const query = `[out:json][timeout:25];
(
  node["place"~"hamlet|village|isolated_dwelling"](around:7000,${lat},${lng});
  node["amenity"="school"](around:7000,${lat},${lng});
  way["amenity"="school"](around:7000,${lat},${lng});
  way["highway"~"track|path"](around:7000,${lat},${lng});
);
out center geom;`;
  let elements: OverpassEl[] = [];
  for (const url of ENDPOINTS) {
    try {
      const res = await fetch(url, { method: "POST", body: new URLSearchParams({ data: query }) });
      if (!res.ok) continue;
      const data = await res.json() as { elements?: OverpassEl[] };
      elements = data.elements ?? [];
      if (elements.length) break;
    } catch {
      /* siguiente espejo */
    }
  }
  const schools = elements.flatMap((el) => {
    if (el.tags?.amenity !== "school") return [];
    const point = el.lat != null && el.lon != null ? { lat: el.lat, lng: el.lon } : el.geometry?.[0] ? { lat: el.geometry[0].lat, lng: el.geometry[0].lon } : null;
    if (!point) return [];
    return [{ name: el.tags.name ?? "Escuela sin nombre en OSM", lat: point.lat, lng: point.lng }];
  });
  const tracks = elements.flatMap((el) => {
    if (!el.tags?.highway || !el.geometry?.length) return [];
    const mid = el.geometry[Math.floor(el.geometry.length / 2)];
    return [{ name: el.tags.name ?? (el.tags.highway === "track" ? "Vía destapada OSM" : "Camino OSM"), lat: mid.lat, lng: mid.lon }];
  });
  const places = elements.flatMap((el) => {
    if (el.type !== "node" || el.lat == null || el.lon == null || !el.tags?.name) return [];
    if (!/hamlet|village|isolated_dwelling/.test(el.tags.place ?? "")) return [];
    return [{ id: `v${el.id}`, name: el.tags.name, kind: kindOf(el.tags.place), lat: el.lat, lng: el.lon }];
  });
  const fallback = map.places
    .filter((place) => metersBetween(place, map.center) > 900)
    .map((place) => ({ id: place.id, name: place.name, kind: "lugar" as const, lat: place.lat, lng: place.lng }));
  const base = places.length ? places : fallback;
  const cultivo = identity?.producto ? `${identity.producto.nombre}. ${identity.producto.fuente}${identity.producto.estimado ? " · estimado" : ""}` : null;
  return base.slice(0, 8).map((place) => ({
    ...place,
    escuela: nearestName(place.lat, place.lng, schools, 1800),
    via: nearestName(place.lat, place.lng, tracks, 1800),
    cultivo,
    fuente: places.length ? "OpenStreetMap, consulta de lugares, escuelas y vías track/path" : "OpenStreetMap, lugares ya cargados en el mapa. Sin vereda nombrada en esta consulta.",
  }));
}
