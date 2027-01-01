export interface BarrioHit {
  name: string;
  lat: number;
  lng: number;
  fuente: string;
}

export async function buscarBarrio(query: string, municipio: string): Promise<BarrioHit[]> {
  const q = query.trim();
  if (q.length < 3) return [];
  const url = new URL("https://nominatim.openstreetmap.org/search");
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("countrycodes", "co");
  url.searchParams.set("limit", "5");
  url.searchParams.set("q", `${q}, ${municipio}, Colombia`);
  const res = await fetch(url, { headers: { Accept: "application/json" } });
  if (!res.ok) return [];
  const rows = await res.json() as { display_name?: string; lat?: string; lon?: string }[];
  return rows.flatMap((row) => {
    const lat = Number(row.lat);
    const lng = Number(row.lon);
    if (!row.display_name || !Number.isFinite(lat) || !Number.isFinite(lng)) return [];
    return [{ name: row.display_name, lat, lng, fuente: "OpenStreetMap Nominatim" }];
  });
}
