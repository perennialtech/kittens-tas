#!/usr/bin/env node
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Worker } from "node:worker_threads";
import { SeededRng } from "../engine/kg-headless.mjs";
import { SPLITS } from "../engine/splits.mjs";
import {
  DEFAULT_PARAMS,
  STRATEGY_VERSION,
  mutateParams,
  crossoverParams
} from "./strategy.mjs";
import { TelemetryDB } from "./db.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WORKER_FILE = path.join(__dirname, "worker.mjs");

const CAMPAIGN = process.env.OPTIMIZER_CAMPAIGN || "orbital-launch";
const WORKER_COUNT = Math.max(
  1,
  Number(process.env.OPTIMIZER_WORKERS) || Math.min(os.availableParallelism(), 4)
);
const MODE = process.env.OPTIMIZER_MODE || "continuous";
const MAX_WAVES = Number(process.env.OPTIMIZER_MAX_WAVES) || 0;
const WAVE_PAUSE_MS = Number(process.env.OPTIMIZER_WAVE_PAUSE_MS) || 2000;
const MAX_TICKS = (Number(process.env.OPTIMIZER_MAX_YEARS) || 75) * 4000;

// Diverse fixed seed suite covering Cold Winters, Warm Springs, meteors, and Zebra titanium RNG
const MULTI_SEEDS = [42, 1337, 2025, 7777];
const RNG_MANIP_SEEDS = [101, 202, 303, 404, 505, 606, 707, 808];

function parseCliArgs() {
  const args = process.argv.slice(2);
  let waves = MAX_WAVES;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--waves" && args[i + 1]) {
      waves = Number(args[i + 1]);
    }
  }
  return { waves };
}

function scoreRun(res) {
  let furthestOrder = 0;
  for (const s of SPLITS) {
    if (res.splits[s.id] !== undefined && s.order > furthestOrder) {
      furthestOrder = s.order;
    }
  }
  // Primary: completed (Orbital Launch) & lowest endTicks.
  // Secondary (before full completion): furthest split reached, then speed to that split + kitten scaling.
  if (res.completed) {
    return res.endTicks;
  }
  const splitBonus = (SPLITS.length - furthestOrder) * 1e7;
  const lastSplitTicks = furthestOrder > 0 ? res.splits[SPLITS[furthestOrder - 1].id] : MAX_TICKS;
  return 1e8 + splitBonus + lastSplitTicks - res.kittensPeak * 100 + res.rngEvents.starvedKittens * 5000;
}

class WorkerPool {
  constructor(count) {
    this.count = count;
    this.workers = [];
    this.queue = [];
    this.pending = new Map();
    this.nextJobId = 1;
    this.stats = { runsTotal: 0, ticksTotal: 0, lastYrPerSec: 0 };
  }

  async init() {
    await Promise.all(
      Array.from({ length: this.count }, (_, i) => {
        const workerId = `w${i}`;
        return new Promise((resolve, reject) => {
          const w = new Worker(WORKER_FILE, { workerData: { workerId } });
          const slot = { workerId, w, busy: false };
          w.on("message", (msg) => {
            if (msg.type === "ready") {
              this.workers.push(slot);
              resolve();
              return;
            }
            slot.busy = false;
            const p = this.pending.get(msg.jobId);
            if (p) {
              this.pending.delete(msg.jobId);
              if (msg.type === "error") {
                p.reject(new Error(msg.error));
              } else {
                this.stats.runsTotal++;
                this.stats.ticksTotal += msg.result.endTicks;
                this.stats.lastYrPerSec = msg.simYearsPerSec;
                p.resolve(msg);
              }
            }
            this._drain();
          });
          w.on("error", reject);
        });
      })
    );
  }

  submit(job) {
    return new Promise((resolve, reject) => {
      const jobId = this.nextJobId++;
      this.pending.set(jobId, { resolve, reject });
      this.queue.push({ ...job, jobId });
      this._drain();
    });
  }

  _drain() {
    for (const slot of this.workers) {
      if (slot.busy || this.queue.length === 0) continue;
      const job = this.queue.shift();
      slot.busy = true;
      slot.w.postMessage({ type: "eval", ...job });
    }
  }

  async close() {
    for (const slot of this.workers) {
      slot.w.postMessage({ type: "shutdown" });
      await slot.w.terminate();
    }
  }
}

async function main() {
  const { waves: cliWaves } = parseCliArgs();
  const db = new TelemetryDB();
  await db.ensureSchema();

  const pool = new WorkerPool(WORKER_COUNT);
  await pool.init();
  console.log(
    `[kittens-tas] Optimizer started | campaign=${CAMPAIGN} | strategy=${STRATEGY_VERSION} | workers=${WORKER_COUNT} | maxYears=${MAX_TICKS / 4000}`
  );

  // Seed elite archive from Postgres if resuming, else start from DEFAULT_PARAMS
  let elites = [];
  const savedElites = await db.getTopElites(CAMPAIGN, 4);
  if (savedElites.length > 0) {
    elites = savedElites.map((e) => ({
      label: e.candidate_label,
      params: { ...DEFAULT_PARAMS, ...e.params_json },
      score: e.completed ? e.end_ticks : 1e8 + (SPLITS.length - e.furthest_split_order) * 1e7
    }));
    console.log(`[kittens-tas] Resumed with ${elites.length} elite policies from Postgres.`);
  } else {
    elites = [{ label: "baseline-v01", params: { ...DEFAULT_PARAMS }, score: Infinity }];
  }

  let waveNum = await db.getNextWaveNum(CAMPAIGN);
  let activeWave = waveNum;
  const metaRng = new SeededRng(Date.now() & 0xffffffff);

  // Periodic worker heartbeat for Grafana live throughput & memory monitoring
  const hbTimer = setInterval(async () => {
    try {
      const rssMb = process.memoryUsage().rss / (1024 * 1024);
      await db.insertHeartbeat({
        workerId: "optimizer-pool",
        runsTotal: pool.stats.runsTotal,
        ticksTotal: pool.stats.ticksTotal,
        simYearsPerSec: pool.stats.lastYrPerSec * WORKER_COUNT,
        activeWave,
        rssMb
      });
    } catch (err) {
      console.error("[kittens-tas] heartbeat error:", err.message);
    }
  }, 10000);

  let wavesDone = 0;
  try {
    while (true) {
      activeWave = waveNum;
      const isRngWave = waveNum > 1 && waveNum % 4 === 0;
      const category = isRngWave ? "rng-manip" : "multi-seed";
      const waveStart = performance.now();

      // Build candidate batch for this wave
      const jobs = [];
      if (waveNum === 1) {
        // Wave 1: fast warm-start sprint (30 game-years) to lock in early S1-S3 splits & populate Grafana quickly
        const warmTicks = Math.min(MAX_TICKS, 30 * 4000);
        const cands = [
          { label: "w1-baseline", params: { ...DEFAULT_PARAMS } },
          { label: "w1-mut-a", params: mutateParams(DEFAULT_PARAMS, () => metaRng.next(), 0.35, 0.25) },
          { label: "w1-mut-b", params: mutateParams(DEFAULT_PARAMS, () => metaRng.next(), 0.35, 0.25) },
          { label: "w1-mut-c", params: mutateParams(DEFAULT_PARAMS, () => metaRng.next(), 0.35, 0.25) }
        ];
        for (const c of cands) {
          for (const seed of MULTI_SEEDS.slice(0, 2)) {
            jobs.push({
              candidateLabel: c.label,
              params: c.params,
              seed,
              category,
              maxTicks: warmTicks,
              recordTrajectory: seed === MULTI_SEEDS[0],
              recordTrace: seed === MULTI_SEEDS[0]
            });
          }
        }
      } else if (isRngWave) {
        // RNG-manip / god-seed hunt wave: test current #1 elite across diverse RNG seeds
        const top = elites[0];
        const seedOffset = waveNum * 17;
        for (let i = 0; i < RNG_MANIP_SEEDS.length; i++) {
          const seed = RNG_MANIP_SEEDS[i] + seedOffset;
          jobs.push({
            candidateLabel: `w${waveNum}-rng-hunt`,
            params: top.params,
            seed,
            category: "rng-manip",
            maxTicks: MAX_TICKS,
            recordTrajectory: i < 2,
            recordTrace: true
          });
        }
      } else {
        // Evolutionary multi-seed wave: top elite + crossover + 3 mutations across full seed suite
        const p0 = elites[0].params;
        const p1 = (elites[1] || elites[0]).params;
        const cands = [
          { label: `w${waveNum}-mut1`, params: mutateParams(p0, () => metaRng.next(), 0.22, 0.18) },
          { label: `w${waveNum}-mut2`, params: mutateParams(p0, () => metaRng.next(), 0.35, 0.28) },
          {
            label: `w${waveNum}-xover`,
            params: mutateParams(
              crossoverParams(p0, p1, () => metaRng.next()),
              () => metaRng.next(),
              0.15,
              0.15
            )
          }
        ];
        for (const c of cands) {
          for (const seed of MULTI_SEEDS) {
            jobs.push({
              candidateLabel: c.label,
              params: c.params,
              seed,
              category,
              maxTicks: MAX_TICKS,
              recordTrajectory: seed === MULTI_SEEDS[0],
              recordTrace: seed === MULTI_SEEDS[0]
            });
          }
        }
      }

      // Create generation row upfront so individual runs stream live to Grafana as each finishes
      const sobBefore = await db.getSumOfBestTicks(CAMPAIGN);
      const genId = await db.insertGeneration({
        campaign: CAMPAIGN,
        strategyVersion: STRATEGY_VERSION,
        category,
        waveNum,
        bestEndTicks: MAX_TICKS,
        meanEndTicks: MAX_TICKS,
        p90EndTicks: MAX_TICKS,
        godSeedTicks: MAX_TICKS,
        cursedSeedTicks: MAX_TICKS,
        sumOfBestTicks: sobBefore || 0,
        runsEvaluated: 0,
        simYearsPerSec: 0,
        notes: `${category} wave (in progress: 0/${jobs.length})`
      });

      let newWrs = 0;
      let doneCount = 0;
      const results = await Promise.all(
        jobs.map(async (j) => {
          const r = await pool.submit(j);
          const { runId, isWr } = await db.insertRun({
            generationId: genId,
            campaign: CAMPAIGN,
            strategyVersion: STRATEGY_VERSION,
            category: r.category,
            candidateLabel: r.candidateLabel,
            seed: r.seed,
            completed: r.result.completed,
            endTicks: r.result.endTicks,
            splits: r.result.splits,
            kittensPeak: r.result.kittensPeak,
            capWastePct: r.result.capWastePct,
            rngEvents: r.result.rngEvents,
            params: r.params,
            trajectory: r.result.trajectory,
            trace: r.result.trace
          });
          doneCount++;
          if (isWr) newWrs++;
          const splitSummary = Object.entries(r.result.splits)
            .map(([k, t]) => `${k.slice(0, 2)}:${(t / 4000).toFixed(1)}y`)
            .join(" ");
          console.log(
            `[wave ${waveNum} ${doneCount}/${jobs.length}] run=#${runId} ${r.candidateLabel} seed=${r.seed} ` +
              `done=${r.result.completed} end=${r.result.endYears.toFixed(2)}y kittens=${r.result.kittensPeak} ` +
              `starved=${r.result.rngEvents.starvedKittens} ${isWr ? "*NEW WR* " : ""}[${splitSummary}]`
          );
          return r;
        })
      );

      const waveSec = Math.max(0.001, (performance.now() - waveStart) / 1000);
      const totalGameYears = results.reduce((s, r) => s + r.result.endYears, 0);
      const simYrPerSec = totalGameYears / waveSec;

      // Aggregate per-candidate mean score (anti-brick multi-seed scoring!)
      const byCand = new Map();
      for (const r of results) {
        if (!byCand.has(r.candidateLabel)) {
          byCand.set(r.candidateLabel, { label: r.candidateLabel, params: r.params, runs: [] });
        }
        byCand.get(r.candidateLabel).runs.push(r);
      }

      const endTicksArr = results.map((r) => r.result.endTicks).sort((a, b) => a - b);
      const bestEndTicks = endTicksArr[0];
      const cursedSeedTicks = endTicksArr[endTicksArr.length - 1];
      const meanEndTicks = endTicksArr.reduce((a, b) => a + b, 0) / endTicksArr.length;
      const p90Idx = Math.min(endTicksArr.length - 1, Math.floor(endTicksArr.length * 0.9));
      const p90EndTicks = endTicksArr[p90Idx];
      const sobAfter = await db.getSumOfBestTicks(CAMPAIGN);

      await db.pool.query(
        `UPDATE generations SET
           best_end_ticks = $1, best_end_years = $2,
           mean_end_ticks = $3, mean_end_years = $4,
           p90_end_ticks = $5, p90_end_years = $6,
           god_seed_ticks = $7, cursed_seed_ticks = $8,
           sum_of_best_ticks = $9, sum_of_best_years = $10,
           runs_evaluated = $11, sim_years_per_sec = $12, notes = $13
         WHERE id = $14`,
        [
          bestEndTicks,
          bestEndTicks / 4000,
          meanEndTicks,
          meanEndTicks / 4000,
          p90EndTicks,
          p90EndTicks / 4000,
          bestEndTicks,
          cursedSeedTicks,
          sobAfter,
          sobAfter / 4000,
          results.length,
          simYrPerSec,
          `${category} wave (${results.length} runs, ${simYrPerSec.toFixed(2)} game-yr/s)`,
          genId
        ]
      );

      // Update elite archive
      for (const cand of byCand.values()) {
        const meanScore =
          cand.runs.reduce((s, r) => s + scoreRun(r.result), 0) / cand.runs.length;
        elites.push({ label: cand.label, params: cand.params, score: meanScore });
      }
      elites.sort((a, b) => a.score - b.score);
      elites = elites.slice(0, 5);

      await db.insertHeartbeat({
        workerId: "optimizer-pool",
        runsTotal: pool.stats.runsTotal,
        ticksTotal: pool.stats.ticksTotal,
        simYearsPerSec: simYrPerSec,
        activeWave: waveNum,
        rssMb: process.memoryUsage().rss / (1024 * 1024)
      });

      console.log(
        `[wave ${waveNum}] cat=${category} runs=${results.length} best=${(bestEndTicks / 4000).toFixed(2)}y ` +
          `mean=${(meanEndTicks / 4000).toFixed(2)}y sob=${(sobAfter / 4000).toFixed(2)}y ` +
          `speed=${simYrPerSec.toFixed(2)} yr/s newWR=${newWrs}`
      );

      waveNum++;
      wavesDone++;

      if ((cliWaves > 0 && wavesDone >= cliWaves) || MODE === "once") {
        break;
      }
      if (WAVE_PAUSE_MS > 0) {
        await new Promise((r) => setTimeout(r, WAVE_PAUSE_MS));
      }
    }
  } finally {
    clearInterval(hbTimer);
    await pool.close();
    await db.close();
  }
}

main().catch((err) => {
  console.error("[kittens-tas] fatal:", err);
  process.exit(1);
});
