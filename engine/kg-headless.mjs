import vm from "node:vm";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { SPLITS } from "./splits.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const CACHE_DIR = path.join(ROOT, ".kg-cache");

const MODULE_ORDER = [
  "lib/dojo.xd.js",
  "lib/lz-string.js",
  "lib/md5.js",
  "config.js",
  "i18n.js",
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

let compiledScriptsCache = null;
let i18nEnCache = null;
let versionCache = null;

function loadAssets() {
  if (!compiledScriptsCache) {
    if (!fs.existsSync(path.join(CACHE_DIR, "game.js"))) {
      throw new Error(
        `Kittens Game cache missing at ${CACHE_DIR}. Run 'npm run fetch-kg' first.`
      );
    }
    compiledScriptsCache = MODULE_ORDER.map((rel) => {
      const code = fs.readFileSync(path.join(CACHE_DIR, rel), "utf8");
      return {
        rel,
        script: new vm.Script(code, { filename: rel })
      };
    });
    i18nEnCache = JSON.parse(fs.readFileSync(path.join(CACHE_DIR, "res/i18n/en.json"), "utf8"));
    const v = JSON.parse(fs.readFileSync(path.join(CACHE_DIR, "version.json"), "utf8"));
    const b = JSON.parse(fs.readFileSync(path.join(CACHE_DIR, "build.version.json"), "utf8"));
    versionCache = `${v.version}.r${b.buildRevision}`;
  }
  return { scripts: compiledScriptsCache, i18n: i18nEnCache, version: versionCache };
}

/**
 * Deterministic xoshiro128** PRNG with serializable 4x32-bit state.
 */
export class SeededRng {
  constructor(seed = 1) {
    this.setSeed(seed);
  }

  setSeed(seed) {
    // SplitMix32 to expand a single integer seed into 4 non-zero 32-bit state words
    let s = (Number(seed) >>> 0) || 0x9e3779b9;
    const next32 = () => {
      s = (s + 0x9e3779b9) >>> 0;
      let z = s;
      z = Math.imul(z ^ (z >>> 16), 0x85ebca6b) >>> 0;
      z = Math.imul(z ^ (z >>> 13), 0xc2b2ae35) >>> 0;
      return (z ^ (z >>> 16)) >>> 0;
    };
    this.s0 = next32();
    this.s1 = next32();
    this.s2 = next32();
    this.s3 = next32();
    if ((this.s0 | this.s1 | this.s2 | this.s3) === 0) {
      this.s0 = 1;
    }
    this.calls = 0;
  }

  next() {
    this.calls++;
    const result = Math.imul(rotl(Math.imul(this.s1, 5) >>> 0, 7), 9) >>> 0;
    const t = (this.s1 << 9) >>> 0;
    this.s2 ^= this.s0;
    this.s3 ^= this.s1;
    this.s1 ^= this.s2;
    this.s0 ^= this.s3;
    this.s2 ^= t;
    this.s3 = rotl(this.s3, 11);
    return result / 4294967296;
  }

  getState() {
    return [this.s0, this.s1, this.s2, this.s3, this.calls];
  }

  setState(st) {
    [this.s0, this.s1, this.s2, this.s3, this.calls] = st;
  }
}

function rotl(x, k) {
  return ((x << k) | (x >>> (32 - k))) >>> 0;
}

function createNoopJq() {
  const noopEl = {
    hide: () => noopEl,
    show: () => noopEl,
    html: () => noopEl,
    text: () => noopEl,
    attr: () => noopEl,
    css: () => noopEl,
    addClass: () => noopEl,
    removeClass: () => noopEl,
    toggleClass: () => noopEl,
    append: () => noopEl,
    appendTo: () => noopEl,
    empty: () => noopEl,
    remove: () => noopEl,
    on: () => noopEl,
    off: () => noopEl,
    bind: () => noopEl,
    click: () => noopEl,
    scrollTop: () => 0,
    height: () => 1000,
    outerHeight: () => 20,
    outerWidth: () => 20,
    width: () => 1000,
    find: () => noopEl,
    children: () => noopEl,
    length: 0
  };
  const jq = () => noopEl;
  jq.extend = function (...args) {
    let deep = false;
    let i = 0;
    if (typeof args[0] === "boolean") {
      deep = args[0];
      i = 1;
    }
    let target = args[i] || {};
    if (typeof target !== "object" && typeof target !== "function") {
      target = {};
    }
    for (i = i + 1; i < args.length; i++) {
      const src = args[i];
      if (!src || typeof src !== "object") continue;
      if (Array.isArray(target) && Array.isArray(src)) {
        for (let k = 0; k < src.length; k++) {
          const val = src[k];
          if (deep && val && typeof val === "object") {
            target[k] = jq.extend(true, Array.isArray(val) ? [] : {}, val);
          } else if (val !== undefined) {
            target[k] = val;
          }
        }
      } else {
        for (const key of Object.keys(src)) {
          const val = src[key];
          if (deep && val && typeof val === "object") {
            const cur = target[key];
            const cloneBase = Array.isArray(val)
              ? Array.isArray(cur)
                ? cur
                : []
              : cur && typeof cur === "object" && !Array.isArray(cur)
                ? cur
                : {};
            target[key] = jq.extend(true, cloneBase, val);
          } else if (val !== undefined) {
            target[key] = val;
          }
        }
      }
    }
    return target;
  };
  jq.each = (obj, cb) => {
    if (Array.isArray(obj)) {
      for (let i = 0; i < obj.length; i++) cb(i, obj[i]);
    } else if (obj) {
      for (const k of Object.keys(obj)) cb(k, obj[k]);
    }
  };
  jq.inArray = (val, arr) => (Array.isArray(arr) ? arr.indexOf(val) : -1);
  jq.grep = (arr, fn) => (Array.isArray(arr) ? arr.filter(fn) : []);
  jq.isArray = Array.isArray;
  jq.Deferred = () => {
    let resolved = false;
    const cbs = [];
    const def = {
      resolve: (...args) => {
        resolved = true;
        for (const cb of cbs) cb(...args);
        return def;
      },
      reject: () => def,
      done: (cb) => {
        if (resolved) cb();
        else cbs.push(cb);
        return def;
      },
      fail: () => def,
      then: (cb) => {
        if (resolved) cb();
        else cbs.push(cb);
        return def;
      },
      promise: () => def
    };
    return def;
  };
  jq.ajax = () => jq.Deferred().promise();
  jq.getJSON = () => jq.Deferred().promise();
  jq.get = () => jq.Deferred().promise();
  jq.post = () => jq.Deferred().promise();
  return jq;
}

function createFakeDom() {
  let doc = null;
  const makeNode = (tag = "div") => ({
    tagName: tag.toUpperCase(),
    get ownerDocument() {
      return doc;
    },
    style: {},
    className: "",
    innerHTML: "",
    textContent: "",
    children: [],
    childNodes: [],
    parentNode: null,
    attributes: {},
    setAttribute(k, v) {
      this.attributes[k] = String(v);
    },
    getAttribute(k) {
      return this.attributes[k] ?? null;
    },
    appendChild(child) {
      child.parentNode = this;
      this.children.push(child);
      this.childNodes.push(child);
      return child;
    },
    removeChild(child) {
      const idx = this.children.indexOf(child);
      if (idx >= 0) {
        this.children.splice(idx, 1);
        this.childNodes.splice(idx, 1);
      }
      child.parentNode = null;
      return child;
    },
    insertBefore(child) {
      return this.appendChild(child);
    },
    addEventListener() {},
    removeEventListener() {},
    getElementsByTagName: () => [],
    querySelector: () => null,
    querySelectorAll: () => [],
    focus() {},
    blur() {},
    cloneNode() {
      return makeNode(tag);
    }
  });

  const body = makeNode("body");
  const head = makeNode("head");
  const docEl = makeNode("html");
  docEl.appendChild(head);
  docEl.appendChild(body);

  doc = {
    nodeType: 9,
    compatMode: "CSS1Compat",
    documentElement: docEl,
    firstChild: docEl,
    head,
    body,
    title: "Kittens Game Headless",
    cookie: "",
    readyState: "complete",
    createElement: (tag) => makeNode(tag),
    createTextNode: (txt) => ({ nodeType: 3, nodeValue: String(txt) }),
    createDocumentFragment: () => makeNode("fragment"),
    getElementById: () => makeNode("div"),
    getElementsByTagName: (tag) => (tag === "head" ? [head] : tag === "body" ? [body] : []),
    getElementsByClassName: () => [],
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener() {},
    removeEventListener() {}
  };
  return doc;
}

/**
 * Boot a reusable V8 VM runtime loaded with all official Kittens Game classes.
 * Creating a fresh game inside an already-booted runtime takes only a few milliseconds.
 */
export class KGVMRuntime {
  constructor() {
    const { scripts, i18n, version } = loadAssets();
    this.version = version;
    this.rng = new SeededRng(1);

    const storageMap = new Map();
    const localStorage = {
      getItem: (k) => (storageMap.has(k) ? storageMap.get(k) : null),
      setItem: (k, v) => {
        storageMap.set(k, String(v));
      },
      removeItem: (k) => {
        storageMap.delete(k);
      },
      clear: () => storageMap.clear()
    };

    const jq = createNoopJq();
    const document = createFakeDom();
    const quietConsole = {
      log: () => {},
      info: () => {},
      debug: () => {},
      warn: () => {},
      error: () => {},
      trace: () => {}
    };

    const sandbox = {
      console: quietConsole,
      setTimeout: () => 0,
      clearTimeout: () => {},
      setInterval: () => 0,
      clearInterval: () => {},
      requestAnimationFrame: () => 0,
      cancelAnimationFrame: () => {},
      document,
      navigator: {
        userAgent: "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/130.0.0.0 KittensTAS/0.1",
        appVersion: "5.0 (X11; Linux x86_64)",
        appName: "Netscape",
        vendor: "",
        language: "en-US",
        platform: "Linux x86_64"
      },
      location: {
        protocol: "https:",
        hostname: "kittensgame.com",
        href: "https://kittensgame.com/web/",
        pathname: "/web/",
        search: "",
        reload: () => {}
      },
      localStorage,
      LCstorage: localStorage,
      $: jq,
      jQuery: jq,
      React: {
        createElement: () => ({}),
        render: () => {},
        unmountComponentAtNode: () => {}
      },
      performance: { now: () => 0 },
      URL: { createObjectURL: () => "" },
      Blob: class {},
      Worker: undefined,
      KGVersion: { version, platform: "web" },
      djConfig: { parseOnLoad: false, isDebug: false },
      alert: () => {},
      confirm: () => true,
      prompt: () => null,
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => true
    };
    sandbox.window = sandbox;
    sandbox.self = sandbox;
    sandbox.globalThis = sandbox;

    this.ctx = vm.createContext(sandbox);

    // Replace Math.random inside the VM context with our seeded PRNG
    const rngRef = this.rng;
    this.ctx.__tasRandom = () => rngRef.next();
    vm.runInContext("Math.random = function() { return __tasRandom(); };", this.ctx);

    // Execute every official Kittens Game script in order
    this.ctx.__tasI18n = i18n;
    for (const { rel, script } of scripts) {
      try {
        script.runInContext(this.ctx);
        if (rel === "i18n.js") {
          vm.runInContext(
            `
            if (typeof i18nLang !== "undefined" && i18nLang) {
              i18nLang.language = "en";
              i18nLang.messages = __tasI18n;
            }
            `,
            this.ctx
          );
        }
      } catch (err) {
        throw new Error(`Failed loading KG module ${rel}: ${err.message}`, { cause: err });
      }
    }

    // Declare HeadlessUI subclassing Kittens Game's UISystem
    vm.runInContext(
      `
      dojo.declare("classes.ui.HeadlessUI", classes.ui.UISystem, {
        dirtyComponents: null,
        constructor: function() {
          this.dirtyComponents = [];
        },
        setGame: function(game) { this.game = game; },
        render: function() {},
        update: function() {},
        updateOptions: function() {},
        unlockScheme: function() {},
        relockSchemes: function() {},
        notifyLogEvent: function(logmsg) {
          if (this.onLogEvent) this.onLogEvent(logmsg);
        },
        displayAutosave: function() {},
        save: function() {},
        load: function() {},
        onLoad: function() {},
        renderFilters: function() {},
        confirm: function(title, msg, cb) { if (cb) cb(); }
      });
      `,
      this.ctx
    );
  }

  createGame(seed = 1, options = {}) {
    return new HeadlessKGInstance(this, seed, options);
  }
}

/**
 * A single isolated Kittens Game simulation run with rule enforcement,
 * deterministic PRNG, action trace recording, split tracking, and fast save/restore.
 */
export class HeadlessKGInstance {
  constructor(runtime, seed = 1, options = {}) {
    this.runtime = runtime;
    this.seed = seed;
    this.recordTrace = options.recordTrace !== false;
    this.runtime.rng.setSeed(seed);

    const ctx = runtime.ctx;
    ctx.LCstorage.clear();

    // Instantiate fresh official GamePage + HeadlessUI
    this.game = vm.runInContext(
      `
      (function() {
        var g = new com.nuclearunicorn.game.ui.GamePage();
        var ui = new classes.ui.HeadlessUI();
        g.setUI(ui);
        g.opts.disableTelemetry = true;
        g.opts.noConfirm = true;
        if (g.server) g.server.refresh = function() {};
        g.load();
        g.ticksBeforeSave = 1e9;
        return g;
      })();
      `,
      ctx
    );

    // Pre-create reusable legit controllers for actions
    this.controllers = vm.runInContext(
      `
      (function(g) {
        return {
          bld: new classes.ui.btn.BuildingBtnModernController(g),
          stagedBld: new classes.ui.btn.StagingBldBtnController(g),
          tech: new com.nuclearunicorn.game.ui.TechButtonController(g),
          policy: new classes.ui.PolicyBtnController(g),
          upgrade: new com.nuclearunicorn.game.ui.UpgradeButtonController(g),
          religion: new com.nuclearunicorn.game.ui.ReligionBtnController(g),
          ziggurat: new com.nuclearunicorn.game.ui.ZigguratBtnController(g),
          embassy: new classes.diplomacy.ui.EmbassyButtonController(g),
          explore: new classes.trade.ui.SendExplorersButtonController(g),
          spaceMission: new com.nuclearunicorn.game.ui.SpaceProgramBtnController(g),
          spaceBld: new classes.ui.space.PlanetBuildingBtnController(g)
        };
      })
      `,
      ctx
    )(this.game);

    this.ticks = 0;
    this.manualGatherLocked = false;
    this.manualGathers = 0;
    this.trace = [];
    this.splits = {};
    this.seenTitanium = false;
    this.rngEvents = {
      skyObserved: 0,
      skySpawned: 0,
      meteors: 0,
      zebraTrades: 0,
      zebraTitaniumHits: 0,
      coldWinters: 0,
      warmSprings: 0,
      starvedKittens: 0
    };

    // Hook log messages for RNG & starvation telemetry
    this.game.ui.onLogEvent = (msg) => {
      if (!msg || typeof msg !== "string") return;
      if (msg.includes("meteor")) this.rngEvents.meteors++;
      if (msg.includes("starved")) this.rngEvents.starvedKittens++;
    };

    this._lastSeason = this.game.calendar.season;
    this._lastWeather = this.game.calendar.weather;
    this._lastObserveTime = 0;
    this._capWasteTicks = {
      catnip: 0,
      wood: 0,
      minerals: 0,
      science: 0,
      iron: 0,
      gold: 0,
      manpower: 0,
      faith: 0
    };

    // Rule enforcement: tick-0 exact 10 catnip gather + Field #1, then lock manual gather forever
    if (options.autoFirstField !== false) {
      this._bootstrapFirstField();
    }
  }

  _bootstrapFirstField() {
    while (this.game.resPool.get("catnip").value < 10) {
      this.game.bld.gatherCatnip();
      this.manualGathers++;
    }
    this.game.bld.update();
    const ok = this.buyBuilding("field");
    if (!ok) {
      throw new Error("Rule bootstrap failed: could not purchase Catnip Field #1 on tick 0");
    }
    this.manualGatherLocked = true;
  }

  _record(type, args) {
    if (this.recordTrace) {
      this.trace.push([this.ticks, type, args]);
    }
  }

  tick(n = 1) {
    const g = this.game;
    const cal = g.calendar;
    const rp = g.resPool;

    for (let i = 0; i < n; i++) {
      g.ticksBeforeSave = 1e9;
      g.tick();
      this.ticks++;

      // Track RNG events
      if (cal.observeRemainingTime > 0 && this._lastObserveTime === 0) {
        this.rngEvents.skySpawned++;
      }
      this._lastObserveTime = cal.observeRemainingTime;

      if (cal.season !== this._lastSeason || cal.weather !== this._lastWeather) {
        if (cal.season === 3 && cal.weather === "cold") this.rngEvents.coldWinters++;
        if (cal.season === 0 && cal.weather === "warm") this.rngEvents.warmSprings++;
        this._lastSeason = cal.season;
        this._lastWeather = cal.weather;
      }

      if (!this.seenTitanium && (rp.get("titanium")?.value || 0) > 0) {
        this.seenTitanium = true;
      }

      // Track storage cap waste
      for (const rName of Object.keys(this._capWasteTicks)) {
        const res = rp.get(rName);
        if (res && res.maxValue > 0 && res.value >= res.maxValue - 1e-6 && res.perTickCached > 0) {
          this._capWasteTicks[rName]++;
        }
      }

      // Check split completions
      for (const s of SPLITS) {
        if (this.splits[s.id] === undefined && s.check(g, this)) {
          this.splits[s.id] = this.ticks;
        }
      }
    }
  }

  getCapWasteFraction() {
    if (this.ticks === 0) return 0;
    const keys = ["wood", "minerals", "science", "iron", "manpower"];
    let sum = 0;
    for (const k of keys) sum += this._capWasteTicks[k] / this.ticks;
    return sum / keys.length;
  }

  // ---- Legitimate Game Actions ----

  gatherCatnip() {
    if (this.manualGatherLocked) {
      throw new Error("Rule violation: manual gatherCatnip() forbidden after Field #1");
    }
    this.game.bld.gatherCatnip();
    this.manualGathers++;
    this._record("gather", null);
    return true;
  }

  refineCatnip(times = 1) {
    const res = this.game.resPool.get("catnip");
    let done = 0;
    for (let i = 0; i < times; i++) {
      if (res.value < 100) break;
      this.game.bld.refineCatnip();
      done++;
    }
    if (done > 0) this._record("refine", done);
    return done;
  }

  getBuildingPrices(name) {
    return this.game.bld.getPrices(name);
  }

  canAffordPrices(prices) {
    if (!prices || prices.length === 0) return false;
    for (let i = 0; i < prices.length; i++) {
      const p = prices[i];
      const r = this.game.resPool.get(p.name);
      if (!r || r.value < p.val - 1e-9) return false;
    }
    return true;
  }

  buyBuilding(name) {
    const meta = this.game.bld.get(name);
    if (!meta || !meta.unlocked) return false;
    const prices = this.game.bld.getPrices(name);
    if (!this.canAffordPrices(prices)) return false;

    const ctrl = meta.stages ? this.controllers.stagedBld : this.controllers.bld;
    const model = ctrl.fetchModel({ building: name });
    if (!model) return false;
    ctrl.updateEnabled(model);
    if (!model.enabled) return false;
    const res = ctrl.buyItem(model, null);
    if (res && res.itemBought) {
      this._record("bld", name);
      return true;
    }
    return false;
  }

  setBuildingOn(name, onCount) {
    const meta = this.game.bld.get(name);
    if (!meta || !meta.togglable) return false;
    const clamped = Math.max(0, Math.min(meta.val, Math.floor(onCount)));
    if (meta.on === clamped) return false;
    meta.on = clamped;
    this._record("bldOn", [name, clamped]);
    return true;
  }

  researchTech(name) {
    const meta = this.game.science.get(name);
    if (!meta || !meta.unlocked || meta.researched) return false;
    const ctrl = this.controllers.tech;
    const model = ctrl.fetchModel({ id: name });
    ctrl.updateEnabled(model);
    if (!model.enabled) return false;
    const res = ctrl.buyItem(model, null);
    if (res && res.itemBought) {
      this._record("tech", name);
      return true;
    }
    return false;
  }

  buyUpgrade(name) {
    const meta = this.game.workshop.get(name);
    if (!meta || !meta.unlocked || meta.researched) return false;
    const ctrl = this.controllers.upgrade;
    const model = ctrl.fetchModel({ id: name });
    ctrl.updateEnabled(model);
    if (!model.enabled) return false;
    const res = ctrl.buyItem(model, null);
    if (res && res.itemBought) {
      this._record("upg", name);
      return true;
    }
    return false;
  }

  buyPolicy(name) {
    const meta = this.game.science.getPolicy(name);
    if (!meta || !meta.unlocked || meta.researched || meta.blocked) return false;
    const ctrl = this.controllers.policy;
    const model = ctrl.fetchModel({ id: name });
    ctrl.updateEnabled(model);
    if (!model.enabled) return false;
    const res = ctrl.buyItem(model, null);
    if (res && res.itemBought) {
      this._record("policy", name);
      return true;
    }
    return false;
  }

  craft(resName, amount) {
    const amt = Math.floor(amount);
    if (amt <= 0) return 0;
    const craftMeta = this.game.workshop.getCraft(resName);
    if (!craftMeta || !craftMeta.unlocked) return 0;
    const maxAmt = this.game.workshop.getCraftAllCount(resName);
    const toCraft = Math.min(amt, maxAmt);
    if (toCraft <= 0) return 0;
    this.game.craft(resName, toCraft);
    this._record("craft", [resName, toCraft]);
    return toCraft;
  }

  assignJobs(targetMap) {
    const v = this.game.village;
    const total = v.getKittens();
    if (total === 0) return false;

    // Check if assignment actually differs
    let changed = false;
    for (const job of v.jobs) {
      const want = targetMap[job.name] || 0;
      if (job.value !== want) {
        changed = true;
        break;
      }
    }
    if (!changed) return false;

    v.clearJobs();
    let remaining = total;
    for (const [jobName, count] of Object.entries(targetMap)) {
      if (remaining <= 0 || count <= 0) continue;
      const job = v.getJob(jobName);
      if (!job || !job.unlocked) continue;
      const amt = Math.min(remaining, Math.floor(count));
      if (amt > 0) {
        v.assignJob(job, amt);
        remaining -= amt;
      }
    }
    this._record("jobs", targetMap);
    return true;
  }

  promoteKittens() {
    if (!this.game.science.get("civil")?.researched) return false;
    const gold = this.game.resPool.get("gold")?.value || 0;
    if (gold < 25) return false;
    this.game.village.promoteKittens();
    this._record("promote", null);
    return true;
  }

  huntAll() {
    const mp = this.game.resPool.get("manpower");
    if (!mp || mp.value < 100) return false;
    this.game.village.huntAll();
    this._record("hunt", null);
    return true;
  }

  holdFestival() {
    if (!this.game.science.get("drama")?.researched) return false;
    const v = this.game.village;
    if (
      this.game.resPool.get("manpower").value < 1500 ||
      this.game.resPool.get("culture").value < 5000 ||
      this.game.resPool.get("parchment").value < 2500
    ) {
      return false;
    }
    v.holdFestival(1);
    this._record("festival", null);
    return true;
  }

  observeSky() {
    if (this.game.calendar.observeRemainingTime <= 0) return false;
    this.game.calendar.observeHandler();
    this.rngEvents.skyObserved++;
    this._record("observe", null);
    return true;
  }

  explore() {
    const ctrl = this.controllers.explore;
    const model = ctrl.fetchModel({});
    ctrl.updateVisible(model);
    if (!model.visible) return false;
    ctrl.updateEnabled(model);
    if (!model.enabled) return false;
    const res = ctrl.buyItem(model, null);
    if (res && res.itemBought) {
      this._record("explore", null);
      return true;
    }
    return false;
  }

  trade(raceName, times = 1) {
    const race = this.game.diplomacy.get(raceName);
    if (!race || !race.unlocked) return 0;
    const maxTrades = this.game.diplomacy.getMaxTradeAmt(race);
    const n = Math.min(Math.floor(times), maxTrades);
    if (n <= 0) return 0;
    const tiBefore = this.game.resPool.get("titanium").value;
    if (n === 1) {
      this.game.diplomacy.trade(race);
    } else {
      this.game.diplomacy.tradeMultiple(race, n);
    }
    if (raceName === "zebras") {
      this.rngEvents.zebraTrades += n;
      if (this.game.resPool.get("titanium").value > tiBefore) {
        this.rngEvents.zebraTitaniumHits++;
        this.seenTitanium = true;
      }
    }
    this._record("trade", [raceName, n]);
    return n;
  }

  buyEmbassy(raceName) {
    const race = this.game.diplomacy.get(raceName);
    if (!race || !race.unlocked) return false;
    if (!this.game.science.get("writing")?.researched) return false;
    const ctrl = this.controllers.embassy;
    const model = ctrl.fetchModel({ race });
    ctrl.updateEnabled(model);
    if (!model.enabled) return false;
    const res = ctrl.buyItem(model, null);
    if (res && res.itemBought) {
      this._record("embassy", raceName);
      return true;
    }
    return false;
  }

  praise() {
    const faith = this.game.resPool.get("faith");
    if (!faith || faith.value <= 0) return false;
    this.game.religion.praise();
    this._record("praise", null);
    return true;
  }

  buyReligionUpgrade(name) {
    const meta = this.game.religion.getRU(name);
    if (!meta || !meta.unlocked) return false;
    const ctrl = this.controllers.religion;
    const model = ctrl.fetchModel({ id: name });
    ctrl.updateEnabled(model);
    if (!model.enabled) return false;
    const res = ctrl.buyItem(model, null);
    if (res && res.itemBought) {
      this._record("relUpg", name);
      return true;
    }
    return false;
  }

  launchMission(name) {
    const meta = this.game.space.getProgram(name);
    if (!meta || !meta.unlocked || meta.val > 0) return false;
    const ctrl = this.controllers.spaceMission;
    const model = ctrl.fetchModel({ id: name });
    ctrl.updateVisible(model);
    if (!model.visible) return false;
    ctrl.updateEnabled(model);
    if (!model.enabled) return false;
    const res = ctrl.buyItem(model, null);
    if (res && res.itemBought) {
      this._record("mission", name);
      return true;
    }
    return false;
  }

  buySpaceBuilding(name) {
    const meta = this.game.space.getBuilding(name);
    if (!meta || !meta.unlocked) return false;
    const ctrl = this.controllers.spaceBld;
    const model = ctrl.fetchModel({ id: name });
    ctrl.updateVisible(model);
    if (!model.visible) return false;
    ctrl.updateEnabled(model);
    if (!model.enabled) return false;
    const res = ctrl.buyItem(model, null);
    if (res && res.itemBought) {
      this._record("spaceBld", name);
      return true;
    }
    return false;
  }

  // ---- Save-State Snapshot & Restore (for Segmented Beam Search) ----

  snapshot() {
    const saveData = this.game.save();
    const resPerTick = {};
    for (const r of this.game.resPool.resources) {
      resPerTick[r.name] = r.perTickCached;
    }
    return {
      saveJson: JSON.stringify(saveData),
      gameTicks: this.game.ticks,
      timerTicks: this.game.timer.ticks,
      resPerTick,
      rngState: this.runtime.rng.getState(),
      ticks: this.ticks,
      manualGatherLocked: this.manualGatherLocked,
      manualGathers: this.manualGathers,
      splits: { ...this.splits },
      seenTitanium: this.seenTitanium,
      rngEvents: { ...this.rngEvents },
      lastSeason: this._lastSeason,
      lastWeather: this._lastWeather,
      lastObserveTime: this._lastObserveTime,
      capWasteTicks: { ...this._capWasteTicks },
      trace: this.recordTrace ? this.trace.slice() : []
    };
  }

  restore(snap) {
    const ctx = this.runtime.ctx;
    ctx.LCstorage.setItem("com.nuclearunicorn.kittengame.savedata", snap.saveJson);
    this.game.load();
    this.game.ticks = snap.gameTicks;
    this.game.timer.ticks = snap.timerTicks;
    for (const r of this.game.resPool.resources) {
      if (snap.resPerTick[r.name] !== undefined) {
        r.perTickCached = snap.resPerTick[r.name];
      }
    }
    this.game.ticksBeforeSave = 1e9;
    this.runtime.rng.setState(snap.rngState);
    this.ticks = snap.ticks;
    this.manualGatherLocked = snap.manualGatherLocked;
    this.manualGathers = snap.manualGathers;
    this.splits = { ...snap.splits };
    this.seenTitanium = snap.seenTitanium;
    this.rngEvents = { ...snap.rngEvents };
    this._lastSeason = snap.lastSeason;
    this._lastWeather = snap.lastWeather;
    this._lastObserveTime = snap.lastObserveTime;
    this._capWasteTicks = { ...snap.capWasteTicks };
    this.trace = snap.trace.slice();
  }

  getTelemetrySample() {
    const g = this.game;
    const rate = (name) => {
      const r = g.resPool.get(name);
      return r ? (r.perTickCached || 0) * 5 : 0;
    };
    const val = (name) => g.resPool.get(name)?.value || 0;
    return {
      tick: this.ticks,
      gameDay: this.ticks / 10,
      gameYear: this.ticks / 4000,
      kittens: g.village.getKittens(),
      maxKittens: g.village.maxKittens || 0,
      catnipRate: rate("catnip"),
      woodRate: rate("wood"),
      mineralsRate: rate("minerals"),
      scienceRate: rate("science"),
      ironRate: rate("iron"),
      titanium: val("titanium"),
      starchart: val("starchart"),
      oil: val("oil"),
      kerosene: val("kerosene"),
      alloy: val("alloy"),
      faithBonusPct: (g.religion.getSolarRevolutionRatio() || 0) * 100,
      craftRatio: 1 + (g.getEffect("craftRatio") || 0),
      capWastePct: this.getCapWasteFraction() * 100
    };
  }
}
