import type { Catalog, Territory } from "../types";
import type { PotRecord } from "../game/territorio";

export interface SampleTown {
  territory: Territory;
  categoria: string;
  pot: string;
  popBand: "pequeno" | "medio" | "grande";
  ruralBand: "urbano" | "mixto" | "rural";
  role: "alcalde" | "gobernador" | "presidente";
}

const REQUIRED = ["76147", "15407", "05001", "15839", "76109"];
const DEPARTMENTS = ["76", "05", "15", "27", "44", "91"];

function popBand(value: number): SampleTown["popBand"] {
  if (value < 20000) return "pequeno";
  if (value < 100000) return "medio";
  return "grande";
}

function ruralBand(share: number | null): SampleTown["ruralBand"] {
  const rural = share ?? 0.4;
  if (rural < 0.25) return "urbano";
  if (rural < 0.6) return "mixto";
  return "rural";
}

function hash(text: string) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

export function buildSample(catalog: Catalog, pot: Record<string, PotRecord>): SampleTown[] {
  const towns = catalog.territories.map((territory) => {
    const record = pot[territory.id];
    return {
      territory,
      categoria: territory.facts.ley617?.categoria || "sin",
      pot: record?.tipo_instrumento || record?.tipo_legal_ley_388 || "sin",
      popBand: popBand(territory.facts.population.value ?? 0),
      ruralBand: ruralBand(territory.ruralShare),
      role: "alcalde" as const,
    };
  });
  const picked = new Map<string, SampleTown>();
  for (const id of REQUIRED) {
    const town = towns.find((item) => item.territory.id === id);
    if (town) picked.set(id, town);
  }
  const buckets = new Map<string, SampleTown[]>();
  for (const town of towns) {
    const key = [
      town.categoria,
      town.territory.region,
      town.popBand,
      town.ruralBand,
      town.territory.pdet ? "pdet" : "no",
      town.pot,
    ].join("|");
    const list = buckets.get(key) ?? [];
    list.push(town);
    buckets.set(key, list);
  }
  const keys = [...buckets.keys()].sort();
  for (const key of keys) {
    const list = buckets.get(key)!.slice().sort((a, b) => hash(a.territory.id) - hash(b.territory.id));
    const choice = list[0];
    if (choice && picked.size < 42) picked.set(choice.territory.id, choice);
  }
  for (const categoria of ["Especial", "Primera", "Segunda", "Tercera", "Cuarta", "Quinta", "Sexta"]) {
    if ([...picked.values()].some((town) => town.categoria === categoria)) continue;
    const town = towns.find((item) => item.categoria === categoria);
    if (town) picked.set(town.territory.id, town);
  }
  for (const region of ["andino", "cafetero", "caribe", "pacifico", "llano", "amazonia", "ciudad"]) {
    if ([...picked.values()].some((town) => town.territory.region === region)) continue;
    const town = towns.find((item) => item.territory.region === region);
    if (town) picked.set(town.territory.id, town);
  }
  const sample = [...picked.values()];
  for (const id of DEPARTMENTS) {
    const territory = catalog.departments.find((item) => item.id === id);
    if (!territory) continue;
    sample.push({
      territory,
      categoria: territory.facts.ley617?.categoria || "depto",
      pot: "departamento",
      popBand: popBand(territory.facts.population.value ?? 0),
      ruralBand: ruralBand(territory.ruralShare),
      role: "gobernador",
    });
  }
  sample.push({
    territory: catalog.nation,
    categoria: "nacion",
    pot: "nacion",
    popBand: "grande",
    ruralBand: "mixto",
    role: "presidente",
  });
  return sample;
}
