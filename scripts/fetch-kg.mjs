#!/usr/bin/env node
import { mkdir, writeFile, readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const CACHE_DIR = path.join(ROOT, ".kg-cache");
const BASE_URL = process.env.KG_BASE_URL || "https://kittensgame.com/web/";

const FILES = [
  "version.json",
  "build.version.json",
  "lib/dojo.xd.js",
  "lib/lz-string.js",
  "lib/md5.js",
  "config.js",
  "i18n.js",
  "res/i18n/en.json",
  "core.js",
  "js/resources.js",
  "js/calendar.js",
  "js/buildings.js",
  "js/village.js",
  "js/science.js",
  "js/workshop.js",
  "js/diplomacy.js",
  "js/religion.js",
  "js/achievements.js",
  "js/settings.js",
  "js/ui.js",
  "js/space.js",
  "js/prestige.js",
  "js/time.js",
  "js/stats.js",
  "js/challenges.js",
  "js/void.js",
  "js/math.js",
  "js/preview.js",
  "game.js"
];

async function fetchOne(relPath, force) {
  const dest = path.join(CACHE_DIR, relPath);
  if (!force && existsSync(dest)) {
    return { relPath, cached: true };
  }
  const url = new URL(relPath, BASE_URL).toString();
  const res = await fetch(url, {
    headers: { "User-Agent": "kittens-tas/0.1" }
  });
  if (!res.ok) {
    throw new Error(`Failed to fetch ${url}: ${res.status} ${res.statusText}`);
  }
  const buf = Buffer.from(await res.arrayBuffer());
  await mkdir(path.dirname(dest), { recursive: true });
  await writeFile(dest, buf);
  return { relPath, cached: false, bytes: buf.length };
}

async function main() {
  const force = process.argv.includes("--force");
  await mkdir(CACHE_DIR, { recursive: true });

  const results = [];
  for (const relPath of FILES) {
    results.push(await fetchOne(relPath, force));
  }

  const versionJson = JSON.parse(await readFile(path.join(CACHE_DIR, "version.json"), "utf8"));
  const buildJson = JSON.parse(await readFile(path.join(CACHE_DIR, "build.version.json"), "utf8"));
  const downloaded = results.filter((r) => !r.cached).length;
  console.log(
    `Kittens Game ${versionJson.version}.r${buildJson.buildRevision} ready in ${CACHE_DIR} (${downloaded} fetched, ${results.length - downloaded} cached).`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
