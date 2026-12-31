import { Worker } from "node:worker_threads";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { cpus } from "node:os";
import { BASELINE, type Ruleset } from "../src/sim/play.ts";

const rulesets: Record<string, Ruleset> = {
  base: BASELINE,
  situaciones: { ...BASELINE, id: "situaciones", situationEvery: 1, situationWeight: 1.35 },
  promesas: { ...BASELINE, id: "promesas", promiseBite: 2 },
  cadena: { ...BASELINE, id: "cadena", chain: true },
  caja: { ...BASELINE, id: "caja", tight: 0.72 },
  corto: { ...BASELINE, id: "corto", quarters: 4 },
  cartas: { ...BASELINE, id: "cartas", cards: true },
  alerta: { ...BASELINE, id: "alerta", forecast: true },
  rescate: { ...BASELINE, id: "rescate", rescue: true },
  sinergia: { ...BASELINE, id: "sinergia", synergy: true },
  cierre: { ...BASELINE, id: "cierre", closing: true },
  miel: { ...BASELINE, id: "miel", honeymoon: true },
  sorpresa: { ...BASELINE, id: "sorpresa", surprise: true },
};

function arg(name: string, fallback: string) {
  const hit = process.argv.find((item) => item.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : fallback;
}

const rules = rulesets[arg("rules", "base")] ?? BASELINE;
const total = Number(arg("games", "20000"));
const out = arg("out", `/tmp/r14/${rules.id}.json`);
const workers = Math.max(1, Math.min(cpus().length, Number(arg("workers", String(cpus().length)))));
const ensayoEvery = Number(arg("ensayo", "40"));

function runWorker(offset: number, count: number, part: string) {
  return new Promise<number>((resolve, reject) => {
    const worker = new Worker(new URL("./sim-worker.ts", import.meta.url), {
      workerData: { rules, count, offset, stride: workers, ensayoEvery, out: part },
      execArgv: ["--experimental-strip-types", "--import", "./scripts/register-ts.mjs"],
    });
    worker.on("message", (message: { type: string; games?: number }) => {
      if (message.type === "done") resolve(message.games ?? 0);
    });
    worker.on("error", reject);
    worker.on("exit", (code) => {
      if (code !== 0) reject(new Error(`worker ${code}`));
    });
  });
}

const started = Date.now();
mkdirSync("/tmp/r14", { recursive: true });
const share = Math.floor(total / workers);
const parts = Array.from({ length: workers }, (_, index) => `${out}.${index}.ndjson`);
const jobs = parts.map((part, index) => {
  const count = index === workers - 1 ? total - share * (workers - 1) : share;
  return runWorker(index, count, part);
});
const counts = await Promise.all(jobs);
const games = counts.reduce((sum, count) => sum + count, 0);
const merged = parts.map((part) => readFileSync(part, "utf8")).filter(Boolean).join("\n");
writeFileSync(out, merged);
writeFileSync(`${out}.meta.json`, JSON.stringify({ rules: rules.id, games, ms: Date.now() - started, workers }));
console.log(JSON.stringify({ rules: rules.id, games, ms: Date.now() - started, workers }));
