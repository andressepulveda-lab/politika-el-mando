import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const src = path.join(root, "public", "data");
const out = path.join(src, "play");

function read(name) {
  return JSON.parse(fs.readFileSync(path.join(src, name), "utf8"));
}

function write(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(data));
}

function stub(t) {
  return {
    id: t.id,
    kind: t.kind,
    name: t.name,
    departmentId: t.departmentId,
    departmentName: t.departmentName,
    lat: t.lat,
    lon: t.lon,
    region: t.region,
    pdet: Boolean(t.pdet),
    border: Boolean(t.border),
    ruralShare: t.ruralShare,
    seats: t.seats,
    pop: t.facts.population?.value ?? null,
    popYear: t.facts.population?.year ?? null,
    irca: t.facts.irca?.value ?? null,
    mdm: t.facts.mdm?.value ?? null,
    categoria: t.facts.ley617?.categoria ?? null,
    leyStatus: t.facts.ley617?.status ?? null,
    ingresos: t.facts.oec?.ingresosTotales ?? null,
    regalias: t.facts.oec?.regalias ?? null,
  };
}

fs.rmSync(out, { recursive: true, force: true });

const catalog = read("catalog.json");
write(path.join(out, "index.json"), {
  counts: catalog.counts,
  sources: catalog.sources,
  nation: catalog.nation,
  departments: catalog.departments.map(stub),
  territories: catalog.territories.map(stub),
});

const all = [catalog.nation, ...catalog.departments, ...catalog.territories];
for (const territory of all) {
  write(path.join(out, "t", `${territory.id}.json`), territory);
}

const maps = read("politika-mapas-municipios.json");
const anm = read("areas-no-municipalizadas.json");
const pots = read("politika-pot-municipios.json");
const plazas = read("politika-1103-plazas.json");
const secretarias = read("politika-secretarias-municipios.json");
const geo = read("municipalities.geojson");
const deptGeo = read("departments.geojson");

write(path.join(out, "geo-departments.json"), deptGeo);
write(path.join(out, "maps-meta.json"), maps.meta ?? {});
write(path.join(out, "plazas-meta.json"), {
  fuente: plazas.fuente_divipola ?? plazas.descripcion ?? "Índice de plazas",
  total: plazas.total_municipios ?? Object.keys(plazas.municipios).length,
});

const byDeptMaps = {};
const byDeptPots = {};
const byDeptGeo = {};

const officialNames = new Map(catalog.territories.map((territory) => [territory.id, territory.name]));
officialNames.set("88001", "San Andrés");

for (const [id, map] of Object.entries(maps.municipios)) {
  const named = officialNames.get(id) && /^Q\d+$/.test(map.nombre) ? { ...map, nombre: officialNames.get(id) } : map;
  const pot = pots.municipios[id] ?? null;
  const plaza = plazas.municipios[id] ?? null;
  write(path.join(out, "m", `${id}.json`), { map: named, pot, plaza });
  const dept = id.slice(0, 2);
  byDeptMaps[dept] ??= {};
  byDeptPots[dept] ??= {};
  byDeptMaps[dept][id] = named;
  if (pot) byDeptPots[dept][id] = pot;
}

for (const [id, map] of Object.entries(anm.areas)) {
  const dept = id.slice(0, 2);
  byDeptMaps[dept] ??= {};
  byDeptMaps[dept][id] = map;
}

for (const feature of geo.features) {
  const dept = feature.properties?.departmentId ?? String(feature.properties?.id ?? "").slice(0, 2);
  byDeptGeo[dept] ??= [];
  byDeptGeo[dept].push(feature);
}

for (const dept of new Set([...Object.keys(byDeptMaps), ...Object.keys(byDeptGeo)])) {
  write(path.join(out, "d", `${dept}.json`), {
    maps: byDeptMaps[dept] ?? {},
    pots: byDeptPots[dept] ?? {},
  });
  write(path.join(out, "geo", `${dept}.json`), {
    type: "FeatureCollection",
    features: byDeptGeo[dept] ?? [],
  });
}

for (const [id, row] of Object.entries(secretarias.municipios ?? {})) {
  write(path.join(out, "sec", `${id}.json`), row);
}
for (const [id, row] of Object.entries(secretarias.departamentos ?? {})) {
  write(path.join(out, "sec-d", `${id}.json`), row);
}

const indexBytes = fs.statSync(path.join(out, "index.json")).size;
console.log(JSON.stringify({
  territories: catalog.territories.length,
  departments: catalog.departments.length,
  maps: Object.keys(maps.municipios).length,
  indexBytes,
}));
