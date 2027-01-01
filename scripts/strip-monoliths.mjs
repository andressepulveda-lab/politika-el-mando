import fs from "node:fs";
import path from "node:path";

const dist = path.resolve(import.meta.dirname, "..", "dist", "data");
const drop = [
  "catalog.json",
  "municipalities.geojson",
  "departments.geojson",
  "politika-mapas-municipios.json",
  "politika-pot-municipios.json",
  "politika-1103-plazas.json",
  "politika-secretarias-municipios.json",
];
for (const name of drop) {
  const file = path.join(dist, name);
  if (fs.existsSync(file)) fs.rmSync(file);
}
