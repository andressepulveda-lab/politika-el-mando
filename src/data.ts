import type { Catalog, Territory } from "./types";

interface TerritoryStub {
  id: string;
  kind: Territory["kind"];
  name: string;
  departmentId: string;
  departmentName: string;
  lat: number;
  lon: number;
  region: Territory["region"];
  pdet: boolean;
  border: boolean;
  ruralShare: number | null;
  seats: number;
  pop: number | null;
  popYear: number | null;
  irca: number | null;
  mdm: number | null;
  categoria: string | null;
  leyStatus: "oficial" | "estimado" | "faltante" | null;
  ingresos: number | null;
  regalias: number | null;
}

interface PlayIndex {
  counts: Catalog["counts"];
  sources: Catalog["sources"];
  nation: Territory;
  departments: TerritoryStub[];
  territories: TerritoryStub[];
}

let catalogPromise: Promise<Catalog> | null = null;
const territoryCache = new Map<string, Promise<Territory>>();

function fromStub(stub: TerritoryStub): Territory {
  return {
    id: stub.id,
    kind: stub.kind,
    name: stub.name,
    departmentId: stub.departmentId,
    departmentName: stub.departmentName,
    lat: stub.lat,
    lon: stub.lon,
    region: stub.region,
    pdet: stub.pdet,
    border: stub.border,
    ruralShare: stub.ruralShare,
    seats: stub.seats,
    facts: {
      population: {
        value: stub.pop,
        year: stub.popYear,
        source: "Proyección DANE del índice territorial. La ficha completa se abre al iniciar el mandato.",
        status: stub.pop == null ? "faltante" : "oficial",
      },
      irca: stub.irca == null ? null : { value: stub.irca, source: "IRCA, ficha del índice territorial", status: "oficial" },
      mdm: stub.mdm == null ? null : { value: stub.mdm, source: "MDM, ficha del índice territorial", status: "oficial" },
      ley617: stub.categoria || stub.leyStatus
        ? { source: "Ley 617, índice territorial", status: stub.leyStatus ?? "estimado", categoria: stub.categoria }
        : null,
      oec: stub.ingresos == null && stub.regalias == null
        ? null
        : {
            source: "DNP OEC, índice territorial",
            status: "oficial",
            ingresosTotales: stub.ingresos,
            regalias: stub.regalias,
          },
      secop: null,
    },
  };
}

export function loadCatalog(): Promise<Catalog> {
  if (!catalogPromise) {
    catalogPromise = fetch("/data/play/index.json").then(async (res) => {
      if (!res.ok) throw new Error("No se pudo cargar el índice territorial");
      const index = await res.json() as PlayIndex;
      return {
        counts: index.counts,
        sources: index.sources,
        nation: index.nation,
        departments: index.departments.map(fromStub),
        territories: index.territories.map(fromStub),
      };
    });
  }
  return catalogPromise;
}

export function loadTerritory(id: string): Promise<Territory> {
  const cached = territoryCache.get(id);
  if (cached) return cached;
  const pending = fetch(`/data/play/t/${id}.json`).then(async (res) => {
    if (!res.ok) throw new Error("No cargó la ficha de ese territorio");
    return res.json() as Promise<Territory>;
  });
  territoryCache.set(id, pending);
  return pending;
}

export function allPlayable(catalog: Catalog): Territory[] {
  return [catalog.nation, ...catalog.departments, ...catalog.territories];
}

export function findTerritory(catalog: Catalog, id: string): Territory | undefined {
  if (id === "CO") return catalog.nation;
  return catalog.departments.find((d) => d.id === id) ?? catalog.territories.find((t) => t.id === id);
}

export const FEATURED: { id: string; label: string; note: string }[] = [
  { id: "76147", label: "Cartago", note: "Alcaldía · Valle del Cauca" },
  { id: "15839", label: "Tutazá", note: "Municipio rural · Boyacá" },
  { id: "76246", label: "El Cairo", note: "Municipio rural · Valle del Cauca" },
  { id: "11001", label: "Bogotá D.C.", note: "Distrito Capital" },
  { id: "76109", label: "Buenaventura", note: "Puerto · zona PDET" },
  { id: "05001", label: "Medellín", note: "Alcaldía · Antioquia" },
  { id: "08001", label: "Barranquilla", note: "Alcaldía · Atlántico" },
  { id: "76", label: "Valle del Cauca", note: "Gobernación" },
  { id: "CO", label: "Presidencia", note: "Gobierno nacional" },
];
