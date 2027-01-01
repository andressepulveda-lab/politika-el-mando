import { cpSync, existsSync, mkdirSync, rmSync } from "node:fs";

const target = "public/data/subdivisiones";
const store = "/cursor/stores/store-5b664994-cf69-4065-b535-afad6c773813/politika-subdivisiones";
const candidates = [
  process.env.SUBDIVISIONES_DIR,
  existsSync(store) ? store : null,
  "data/subdivisiones",
  target,
].filter(Boolean);

const source = candidates.find((path) => existsSync(path));
if (!source) {
  console.log(JSON.stringify({ subdivisiones: "ausente" }));
  process.exit(0);
}

if (source !== target) {
  rmSync(target, { recursive: true, force: true });
  mkdirSync(target, { recursive: true });
  cpSync(source, target, { recursive: true });
}
console.log(JSON.stringify({ subdivisiones: "listo", source, target }));
