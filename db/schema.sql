CREATE TABLE IF NOT EXISTS generations (
  id BIGSERIAL PRIMARY KEY,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  campaign TEXT NOT NULL,
  strategy_version TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'multi-seed',
  wave_num INT NOT NULL,
  best_end_ticks INT,
  best_end_years DOUBLE PRECISION,
  mean_end_ticks DOUBLE PRECISION,
  mean_end_years DOUBLE PRECISION,
  p90_end_ticks DOUBLE PRECISION,
  p90_end_years DOUBLE PRECISION,
  god_seed_ticks INT,
  cursed_seed_ticks INT,
  sum_of_best_ticks INT,
  sum_of_best_years DOUBLE PRECISION,
  runs_evaluated INT NOT NULL DEFAULT 0,
  sim_years_per_sec DOUBLE PRECISION NOT NULL DEFAULT 0,
  notes TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS runs (
  id BIGSERIAL PRIMARY KEY,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  generation_id BIGINT REFERENCES generations(id) ON DELETE SET NULL,
  campaign TEXT NOT NULL,
  strategy_version TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'multi-seed',
  candidate_label TEXT NOT NULL,
  seed BIGINT NOT NULL,
  completed BOOLEAN NOT NULL DEFAULT FALSE,
  end_ticks INT NOT NULL,
  end_years DOUBLE PRECISION NOT NULL,
  furthest_split TEXT NOT NULL DEFAULT '',
  furthest_split_order INT NOT NULL DEFAULT 0,
  kittens_peak INT NOT NULL DEFAULT 0,
  cap_waste_pct DOUBLE PRECISION NOT NULL DEFAULT 0,
  starved_kittens INT NOT NULL DEFAULT 0,
  sky_observed INT NOT NULL DEFAULT 0,
  meteors INT NOT NULL DEFAULT 0,
  zebra_trades INT NOT NULL DEFAULT 0,
  zebra_ti_hits INT NOT NULL DEFAULT 0,
  cold_winters INT NOT NULL DEFAULT 0,
  warm_springs INT NOT NULL DEFAULT 0,
  is_wr BOOLEAN NOT NULL DEFAULT FALSE,
  params_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  trace_json JSONB
);

CREATE INDEX IF NOT EXISTS idx_runs_campaign_created ON runs (campaign, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_runs_wr ON runs (campaign, is_wr, end_ticks ASC);
CREATE INDEX IF NOT EXISTS idx_runs_gen ON runs (generation_id);

CREATE TABLE IF NOT EXISTS run_splits (
  run_id BIGINT NOT NULL REFERENCES runs(id) ON DELETE CASCADE,
  split_order INT NOT NULL,
  split_id TEXT NOT NULL,
  split_label TEXT NOT NULL,
  ticks INT NOT NULL,
  years DOUBLE PRECISION NOT NULL,
  segment_ticks INT NOT NULL,
  segment_years DOUBLE PRECISION NOT NULL,
  PRIMARY KEY (run_id, split_id)
);

CREATE INDEX IF NOT EXISTS idx_run_splits_order ON run_splits (split_order, ticks ASC);

CREATE TABLE IF NOT EXISTS run_trajectories (
  run_id BIGINT NOT NULL REFERENCES runs(id) ON DELETE CASCADE,
  tick INT NOT NULL,
  game_day DOUBLE PRECISION NOT NULL,
  game_year DOUBLE PRECISION NOT NULL,
  kittens INT NOT NULL,
  catnip_rate DOUBLE PRECISION NOT NULL,
  wood_rate DOUBLE PRECISION NOT NULL,
  minerals_rate DOUBLE PRECISION NOT NULL,
  science_rate DOUBLE PRECISION NOT NULL,
  iron_rate DOUBLE PRECISION NOT NULL,
  titanium DOUBLE PRECISION NOT NULL,
  starchart DOUBLE PRECISION NOT NULL,
  oil DOUBLE PRECISION NOT NULL,
  faith_bonus_pct DOUBLE PRECISION NOT NULL,
  craft_ratio DOUBLE PRECISION NOT NULL,
  cap_waste_pct DOUBLE PRECISION NOT NULL,
  PRIMARY KEY (run_id, tick)
);

CREATE TABLE IF NOT EXISTS worker_heartbeats (
  id BIGSERIAL PRIMARY KEY,
  ts TIMESTAMPTZ NOT NULL DEFAULT now(),
  worker_id TEXT NOT NULL,
  runs_total BIGINT NOT NULL DEFAULT 0,
  ticks_total BIGINT NOT NULL DEFAULT 0,
  sim_years_per_sec DOUBLE PRECISION NOT NULL DEFAULT 0,
  active_wave INT NOT NULL DEFAULT 0,
  rss_mb DOUBLE PRECISION NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_worker_heartbeats_ts ON worker_heartbeats (ts DESC);
