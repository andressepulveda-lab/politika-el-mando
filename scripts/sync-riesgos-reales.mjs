import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";

const target = "public/data/riesgos-municipios.json";
const candidates = [
  process.env.RIESGOS_JSON,
  "data/riesgos-municipios.json",
  target,
  "/cursor/stores/store-5b664994-cf69-4065-b535-afad6c773813/politika-riesgos-reales/riesgos-municipios.json",
].filter(Boolean);

const source = candidates.find((path) => existsSync(path));
if (!source) {
  console.log(JSON.stringify({ riesgos: "ausente" }));
  process.exit(0);
}

if (source !== target) {
  mkdirSync(dirname(target), { recursive: true });
  copyFileSync(source, target);
}
console.log(JSON.stringify({ riesgos: "listo", source, target }));
