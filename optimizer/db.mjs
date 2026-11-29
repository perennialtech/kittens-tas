import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { SPLITS } from "../engine/splits.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SCHEMA_PATH = path.resolve(__dirname, "../db/schema.sql");

export class TelemetryDB {
  constructor(connectionString = process.env.DATABASE_URL) {
    if (!connectionString) {
      throw new Error("DATABASE_URL is required for TelemetryDB");
    }
    this.pool = new pg.Pool({
      connectionString,
      max: 6,
      idleTimeoutMillis: 30000
    });
  }

  async ensureSchema() {
    const sql = fs.readFileSync(SCHEMA_PATH, "utf8");
    await this.pool.query(sql);
  }

  async getNextWaveNum(campaign) {
    const { rows } = await this.pool.query(
      "SELECT COALESCE(MAX(wave_num), 0) AS max_wave FROM generations WHERE campaign = $1",
      [campaign]
    );
    return Number(rows[0].max_wave) + 1;
  }

  async getCurrentWR(campaign) {
    const { rows } = await this.pool.query(
      `SELECT id, completed, furthest_split_order, end_ticks, params_json
       FROM runs
       WHERE campaign = $1
       ORDER BY completed DESC, furthest_split_order DESC, end_ticks ASC
       LIMIT 1`,
      [campaign]
    );
    return rows[0] || null;
  }

  async getTopElites(campaign, limit = 6) {
    const { rows } = await this.pool.query(
      `SELECT DISTINCT ON (candidate_label)
         id, candidate_label, completed, furthest_split_order, end_ticks, params_json
       FROM runs
       WHERE campaign = $1
       ORDER BY candidate_label, completed DESC, furthest_split_order DESC, end_ticks ASC`,
      [campaign]
    );
    rows.sort((a, b) => {
      if (a.completed !== b.completed) return a.completed ? -1 : 1;
      if (a.furthest_split_order !== b.furthest_split_order) {
        return b.furthest_split_order - a.furthest_split_order;
      }
      return a.end_ticks - b.end_ticks;
    });
    return rows.slice(0, limit);
  }

  async getSumOfBestTicks(campaign) {
    const { rows } = await this.pool.query(
      `SELECT COALESCE(SUM(min_seg), 0) AS sob
       FROM (
         SELECT rs.split_order, MIN(rs.segment_ticks) AS min_seg
         FROM run_splits rs
         JOIN runs r ON r.id = rs.run_id
         WHERE r.campaign = $1
         GROUP BY rs.split_order
       ) t`,
      [campaign]
    );
    return Math.round(Number(rows[0]?.sob || 0));
  }

  async insertGeneration(gen) {
    const { rows } = await this.pool.query(
      `INSERT INTO generations (
        campaign, strategy_version, category, wave_num,
        best_end_ticks, best_end_years,
        mean_end_ticks, mean_end_years,
        p90_end_ticks, p90_end_years,
        god_seed_ticks, cursed_seed_ticks,
        sum_of_best_ticks, sum_of_best_years,
        runs_evaluated, sim_years_per_sec, notes
      ) VALUES (
        $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17
      ) RETURNING id`,
      [
        gen.campaign,
        gen.strategyVersion,
        gen.category,
        gen.waveNum,
        gen.bestEndTicks,
        gen.bestEndTicks / 4000,
        gen.meanEndTicks,
        gen.meanEndTicks / 4000,
        gen.p90EndTicks,
        gen.p90EndTicks / 4000,
        gen.godSeedTicks,
        gen.cursedSeedTicks,
        gen.sumOfBestTicks,
        gen.sumOfBestTicks / 4000,
        gen.runsEvaluated,
        gen.simYearsPerSec,
        gen.notes || ""
      ]
    );
    return Number(rows[0].id);
  }

  async insertRun(run) {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");

      // Compute furthest split
      let furthestSplit = "";
      let furthestOrder = 0;
      for (const s of SPLITS) {
        if (run.splits[s.id] !== undefined && s.order > furthestOrder) {
          furthestOrder = s.order;
          furthestSplit = s.label;
        }
      }

      // Check if this beats existing WR
      const curWr = await client.query(
        `SELECT id, completed, furthest_split_order, end_ticks
         FROM runs
         WHERE campaign = $1 AND is_wr = TRUE
         LIMIT 1`,
        [run.campaign]
      );
      let isWr = false;
      if (curWr.rows.length === 0) {
        isWr = true;
      } else {
        const w = curWr.rows[0];
        if (
          (run.completed && !w.completed) ||
          (run.completed === w.completed && furthestOrder > w.furthest_split_order) ||
          (run.completed === w.completed &&
            furthestOrder === w.furthest_split_order &&
            run.endTicks < w.end_ticks)
        ) {
          isWr = true;
          await client.query("UPDATE runs SET is_wr = FALSE WHERE campaign = $1 AND is_wr = TRUE", [
            run.campaign
          ]);
        }
      }

      const { rows } = await client.query(
        `INSERT INTO runs (
          generation_id, campaign, strategy_version, category, candidate_label,
          seed, completed, end_ticks, end_years,
          furthest_split, furthest_split_order,
          kittens_peak, cap_waste_pct, starved_kittens,
          sky_observed, meteors, zebra_trades, zebra_ti_hits,
          cold_winters, warm_springs, is_wr, params_json, trace_json
        ) VALUES (
          $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23
        ) RETURNING id`,
        [
          run.generationId || null,
          run.campaign,
          run.strategyVersion,
          run.category,
          run.candidateLabel,
          run.seed,
          run.completed,
          run.endTicks,
          run.endTicks / 4000,
          furthestSplit,
          furthestOrder,
          run.kittensPeak || 0,
          run.capWastePct || 0,
          run.rngEvents?.starvedKittens || 0,
          run.rngEvents?.skyObserved || 0,
          run.rngEvents?.meteors || 0,
          run.rngEvents?.zebraTrades || 0,
          run.rngEvents?.zebraTitaniumHits || 0,
          run.rngEvents?.coldWinters || 0,
          run.rngEvents?.warmSprings || 0,
          isWr,
          JSON.stringify(run.params || {}),
          isWr && run.trace ? JSON.stringify(run.trace) : null
        ]
      );
      const runId = Number(rows[0].id);

      // Insert split timestamps
      let prevTicks = 0;
      for (const s of SPLITS) {
        const ticks = run.splits[s.id];
        if (ticks === undefined) continue;
        const segTicks = Math.max(0, ticks - prevTicks);
        prevTicks = ticks;
        await client.query(
          `INSERT INTO run_splits (
            run_id, split_order, split_id, split_label,
            ticks, years, segment_ticks, segment_years
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
          [runId, s.order, s.id, s.label, ticks, ticks / 4000, segTicks, segTicks / 4000]
        );
      }

      // Insert trajectory samples if present
      if (run.trajectory && run.trajectory.length > 0) {
        const values = [];
        const placeholders = [];
        let idx = 1;
        for (const pt of run.trajectory) {
          placeholders.push(
            `($${idx++},$${idx++},$${idx++},$${idx++},$${idx++},$${idx++},$${idx++},$${idx++},$${idx++},$${idx++},$${idx++},$${idx++},$${idx++},$${idx++},$${idx++},$${idx++})`
          );
          values.push(
            runId,
            pt.tick,
            pt.gameDay,
            pt.gameYear,
            pt.kittens,
            pt.catnipRate,
            pt.woodRate,
            pt.mineralsRate,
            pt.scienceRate,
            pt.ironRate,
            pt.titanium,
            pt.starchart,
            pt.oil,
            pt.faithBonusPct,
            pt.craftRatio,
            pt.capWastePct
          );
        }
        await client.query(
          `INSERT INTO run_trajectories (
            run_id, tick, game_day, game_year, kittens,
            catnip_rate, wood_rate, minerals_rate, science_rate, iron_rate,
            titanium, starchart, oil, faith_bonus_pct, craft_ratio, cap_waste_pct
          ) VALUES ${placeholders.join(",")}`,
          values
        );
      }

      await client.query("COMMIT");
      return { runId, isWr };
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  }

  async insertHeartbeat(hb) {
    await this.pool.query(
      `INSERT INTO worker_heartbeats (worker_id, runs_total, ticks_total, sim_years_per_sec, active_wave, rss_mb)
       VALUES ($1,$2,$3,$4,$5,$6)`,
      [hb.workerId, hb.runsTotal, hb.ticksTotal, hb.simYearsPerSec, hb.activeWave, hb.rssMb]
    );
  }

  async close() {
    await this.pool.end();
  }
}
