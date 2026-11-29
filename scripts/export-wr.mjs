#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.resolve(__dirname, "../artifacts");

async function main() {
  const campaign = process.env.OPTIMIZER_CAMPAIGN || "orbital-launch";
  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
  try {
    const { rows } = await pool.query(
      `SELECT id, strategy_version, category, candidate_label, seed, completed, end_ticks, end_years, trace_json
       FROM runs
       WHERE campaign = $1 AND trace_json IS NOT NULL
       ORDER BY is_wr DESC, completed DESC, furthest_split_order DESC, end_ticks ASC
       LIMIT 1`,
      [campaign]
    );
    if (rows.length === 0) {
      throw new Error(`No traced runs found for campaign '${campaign}'`);
    }
    const r = rows[0];
    const splitRows = await pool.query(
      `SELECT split_id, ticks FROM run_splits WHERE run_id = $1 ORDER BY split_order ASC`,
      [r.id]
    );
    const splits = {};
    for (const s of splitRows.rows) splits[s.split_id] = s.ticks;

    const bundle = {
      runId: Number(r.id),
      strategyVersion: r.strategy_version,
      category: r.category,
      candidateLabel: r.candidate_label,
      seed: Number(r.seed),
      completed: r.completed,
      endTicks: Number(r.end_ticks),
      endYears: Number(r.end_years),
      splits,
      trace: r.trace_json
    };

    fs.mkdirSync(OUT_DIR, { recursive: true });
    const outPath = path.join(OUT_DIR, "wr-latest.json");
    fs.writeFileSync(outPath, JSON.stringify(bundle));
    console.log(
      `Exported WR Run #${bundle.runId} (seed=${bundle.seed}, ${bundle.endYears.toFixed(2)}y, ${bundle.trace.length} actions) to ${outPath}`
    );
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
