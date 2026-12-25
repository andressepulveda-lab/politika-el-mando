import type { Catalog, Territory } from "./types";

let catalogPromise: Promise<Catalog> | null = null;

export function loadCatalog(): Promise<Catalog> {
  if (!catalogPromise) {
    catalogPromise = fetch("/data/catalog.json").then((res) => {
      if (!res.ok) throw new Error("No se pudo cargar el catálogo territorial");
      return res.json() as Promise<Catalog>;
    });
  }
  return catalogPromise;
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
  { id: "76246", label: "El Cairo", note: "Municipio rural · Valle del Cauca" },
  { id: "11001", label: "Bogotá D.C.", note: "Distrito Capital" },
  { id: "76109", label: "Buenaventura", note: "Puerto · PDET" },
  { id: "05001", label: "Medellín", note: "Alcaldía · Antioquia" },
  { id: "08001", label: "Barranquilla", note: "Alcaldía · Atlántico" },
  { id: "76", label: "Valle del Cauca", note: "Gobernación" },
  { id: "CO", label: "Presidencia", note: "Gobierno nacional" },
];
