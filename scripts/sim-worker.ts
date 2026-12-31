import { parentPort, workerData } from "node:worker_threads";
import { readFileSync, writeFileSync } from "node:fs";
import { primePotCache } from "../src/game/territorio.ts";
import { buildSample } from "../src/sim/sample.ts";
import { playEnsayo, playGame, type Ruleset } from "../src/sim/play.ts";
import { NAMED, type StrategyId } from "../src/sim/bots.ts";
import type { Catalog, ChallengeMode } from "../src/types.ts";

const catalog = JSON.parse(readFileSync(new URL("../public/data/catalog.json", import.meta.url), "utf8")) as Catalog;
const potFile = JSON.parse(readFileSync(new URL("../public/data/politika-pot-municipios.json", import.meta.url), "utf8")) as { municipios: Record<string, never> };
primePotCache(potFile.municipios);
const sample = buildSample(catalog, potFile.municipios as never);
const difficulties: ChallengeMode[] = ["estandar", "crisis", "realista"];

interface Job {
  rules: Ruleset;
  count: number;
  offset: number;
  stride: number;
  ensayoEvery: number;
  out: string;
}

const job = workerData as Job;
const lines: string[] = [];
let played = 0;
for (let index = job.offset; played < job.count; index += job.stride) {
  const strategy = NAMED[index % NAMED.length] as StrategyId;
  const difficulty = difficulties[Math.floor(index / NAMED.length) % difficulties.length];
  const town = sample[Math.floor(index / (NAMED.length * difficulties.length)) % sample.length];
  const seed = 10007 + index * 17;
  const result = playGame(town.territory, strategy, seed, difficulty, job.rules, { categoria: town.categoria });
  if (job.ensayoEvery > 0 && played % job.ensayoEvery === 0) {
    result.ensayoGap = playEnsayo(town.territory, seed, strategy);
  }
  const q4 = result.trace.find((item) => item.quarter === 4)?.score ?? result.score;
  lines.push(JSON.stringify({
    strategy: result.strategy,
    territoryId: result.territoryId,
    kind: result.kind,
    categoria: result.categoria,
    region: result.region,
    pdet: result.pdet,
    difficulty: result.difficulty,
    seed: result.seed,
    score: result.score,
    rank: result.rank,
    approval: Math.round(result.approval * 10) / 10,
    win: result.win,
    finished: result.finished,
    earlyCollapse: result.earlyCollapse,
    comeback: result.comeback,
    fiscalOk: result.fiscalOk,
    elephants: result.elephants,
    finishedWorks: result.finishedWorks,
    directa: result.directa,
    licitacion: result.licitacion,
    nearVote: result.nearVote,
    nearRank: result.nearRank,
    ensayoGap: result.ensayoGap,
    q4,
    risks: result.trace.map((item) => item.risk),
    crises: result.trace.map((item) => item.crisis ? 1 : 0),
    quarters: result.trace.map((item) => item.quarter),
    decisions: result.decisions,
    headlines: result.headlines.slice(0, 4),
    audiences: [...new Set(result.audiences)].slice(0, 8),
  }));
  played += 1;
}
writeFileSync(job.out, lines.join("\n"));
parentPort?.postMessage({ type: "done", games: played });
