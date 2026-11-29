import { parentPort, workerData } from "node:worker_threads";
import { KGVMRuntime } from "../engine/kg-headless.mjs";
import { runPolicy } from "./strategy.mjs";

const runtime = new KGVMRuntime();
const workerId = workerData?.workerId || "w0";

parentPort.postMessage({ type: "ready", workerId, version: runtime.version });

parentPort.on("message", (msg) => {
  if (msg.type === "shutdown") {
    process.exit(0);
  }
  if (msg.type !== "eval") return;

  try {
    const t0 = performance.now();
    const inst = runtime.createGame(msg.seed, {
      recordTrace: !!msg.recordTrace
    });
    const res = runPolicy(inst, msg.params, {
      maxTicks: msg.maxTicks,
      stopAtSplit: msg.stopAtSplit,
      recordTrajectory: !!msg.recordTrajectory,
      sampleEveryTicks: msg.sampleEveryTicks || 2000
    });
    const elapsedSec = Math.max(0.001, (performance.now() - t0) / 1000);
    parentPort.postMessage({
      type: "result",
      jobId: msg.jobId,
      workerId,
      seed: msg.seed,
      candidateLabel: msg.candidateLabel,
      category: msg.category,
      params: msg.params,
      elapsedSec,
      simYearsPerSec: res.endYears / elapsedSec,
      rssMb: process.memoryUsage().rss / (1024 * 1024),
      result: res
    });
  } catch (err) {
    parentPort.postMessage({
      type: "error",
      jobId: msg.jobId,
      workerId,
      error: err.stack || err.message
    });
  }
});
