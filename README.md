# kittens-tas

High-speed headless Kittens Game segmented speedrun and TAS optimizer backed by PostgreSQL and live Grafana telemetry.

## Architecture

- **`engine/`**: Runs the official Kittens Game web engine headless in an isolated Node/V8 `vm` context with a minimal `UISystem` implementation, deterministic `xoshiro128**` PRNG, strict rule enforcement, bit-exact snapshot/restore, and full action-trace recording.
  - Official Kittens Game assets are fetched on demand into `.kg-cache/` (gitignored) via `npm run fetch-kg` rather than re-hosted in this repository.
- **`optimizer/`**: Parallel `worker_threads` evolutionary and multi-seed optimizer evaluating candidate strategies across a fixed RNG seed suite plus dedicated RNG-hunt waves.
  - Concurrency and compute caps live strictly in deployment/runtime configuration (`OPTIMIZER_WORKERS`, Docker Compose `cpus`/`mem_limit`) rather than hardcoded application limits.
- **`db/` & `grafana/`**: PostgreSQL telemetry store (`generations`, `runs`, `run_splits`, `run_trajectories`, `worker_heartbeats`) paired with an auto-provisioned Grafana dashboard ("Kittens Game TAS Command Center").
- **`replay/`**: Deterministic LiveSplit-style HUD overlay (`replay/live-replay.js`) that replays recorded WR traces inside the real `kittensgame.com/web/` UI.

## Rules & Split Ladder (`orbital-launch` campaign)

- **Tick 0 bootstrap:** Gather exactly 10 catnip and buy Catnip Field #1 on tick 0; manual `gatherCatnip()` is hard-blocked afterward.
- **Splits (`S1` to `S7`):**
  1. `S1_first_kitten` — First Kitten
  2. `S2_workshop_mine` — Workshop + Mine
  3. `S3_iron_theology` — Smelter + Theology
  4. `S4_navigation_ship` — Navigation + Ship
  5. `S5_first_titanium` — First Titanium
  6. `S6_chemistry_oil` — Chemistry + Oil Well
  7. `S7_orbital_launch` — Orbital Launch complete

## Quick Start

```bash
npm install
npm run fetch-kg
npm run verify-engine
npm run benchmark
```

## Docker Compose / Portainer Stack

Copy `.env.example` to `.env`, set strong `POSTGRES_PASSWORD` and `GF_SECURITY_ADMIN_PASSWORD` values, and deploy `docker-compose.yml`.

Default `.env.example` resource budgets cap the entire stack at **2.00 CPUs (2000 millicpu)** and **< 4 GiB RAM** (`0.35 + 0.25 + 1.40` CPUs, `512m + 512m + 2560m` RAM). Adjust those environment variables at any time to scale up without code changes.
