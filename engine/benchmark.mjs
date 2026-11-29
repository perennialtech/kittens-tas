#!/usr/bin/env node
import { KGVMRuntime } from "./kg-headless.mjs";

const rt = new KGVMRuntime();
const inst = rt.createGame(1337, { recordTrace: false });

const TICKS = 40000; // 10 full in-game years
const t0 = performance.now();
inst.tick(TICKS);
const elapsedSec = (performance.now() - t0) / 1000;

const ticksPerSec = TICKS / elapsedSec;
const yearsPerSec = ticksPerSec / 4000;
const speedup = ticksPerSec / 5; // real game runs at 5 ticks/sec

console.log(
  `Simulated ${TICKS} ticks (${TICKS / 4000} in-game years) in ${elapsedSec.toFixed(3)}s | ` +
    `${ticksPerSec.toFixed(0)} ticks/s | ${yearsPerSec.toFixed(2)} game-years/s | ${speedup.toFixed(0)}x real-time (1 core)`
);
