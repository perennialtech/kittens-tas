#!/usr/bin/env node
import assert from "node:assert/strict";
import { KGVMRuntime } from "./kg-headless.mjs";

const rt = new KGVMRuntime();
console.log(`Loaded Kittens Game ${rt.version} in headless V8 VM.`);

// 1. Bootstrap & Rule Enforcement Check
const inst = rt.createGame(42);
assert.equal(inst.game.bld.get("field").val, 1, "Tick 0 must start with Field #1");
assert.equal(inst.manualGathers, 10, "Exact 10 manual gathers for Field #1");
assert.throws(
  () => inst.gatherCatnip(),
  /forbidden after Field #1/,
  "Manual gather after Field #1 must throw"
);
// Anti-free-tech regression check ($.extend deep copy)
assert.equal(inst.researchTech("calendar"), false, "Must NOT be able to research calendar at 0 science");
assert.equal(inst.game.science.get("calendar").researched, false, "Calendar must remain unresearched");

// 2. Tick & Action Check
inst.tick(600); // 60 game days (~112 catnip from 1 field in Spring)
assert.ok(inst.game.resPool.get("catnip").value > 100, "Field #1 should generate >100 catnip in 600 ticks");
const refined = inst.refineCatnip(1);
assert.equal(refined, 1, "Refine catnip should convert 100 catnip -> 1 wood");
assert.ok(inst.game.resPool.get("wood").value >= 1, "Wood should increase after refine");

// Buy a few fields, get Hut #1
for (let i = 0; i < 6000; i++) {
  inst.tick(1);
  if (inst.game.calendar.observeRemainingTime > 0) inst.observeSky();
  if (inst.game.bld.get("field").val < 12) inst.buyBuilding("field");
  if (inst.game.resPool.get("catnip").value > 300) inst.refineCatnip(2);
  if (inst.game.bld.get("hut").val < 1) inst.buyBuilding("hut");
  if (inst.splits.S1_first_kitten !== undefined) break;
}
assert.ok(inst.splits.S1_first_kitten !== undefined, "Should reach S1_first_kitten");
console.log(
  `Smoke test passed: S1_first_kitten reached at tick ${inst.splits.S1_first_kitten} (Year ${(inst.splits.S1_first_kitten / 4000).toFixed(2)}), kittens=${inst.game.village.getKittens()}, traceLen=${inst.trace.length}`
);

// 3. Determinism & Snapshot/Restore Check
const snap = inst.snapshot();
inst.tick(200);
const valAfterA = inst.game.resPool.get("catnip").value;
const woodAfterA = inst.game.resPool.get("wood").value;
const rngAfterA = rt.rng.getState();

inst.restore(snap);
inst.tick(200);
const valAfterB = inst.game.resPool.get("catnip").value;
const woodAfterB = inst.game.resPool.get("wood").value;
const rngAfterB = rt.rng.getState();

assert.equal(valAfterA, valAfterB, "Restored snapshot must produce identical catnip");
assert.equal(woodAfterA, woodAfterB, "Restored snapshot must produce identical wood");
assert.deepEqual(rngAfterA, rngAfterB, "Restored snapshot must produce identical PRNG state");
console.log("Determinism and snapshot/restore verification passed.");
