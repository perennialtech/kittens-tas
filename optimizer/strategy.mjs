/**
 * Parameterized Kittens Game strategy engine (v01) targeting Orbital Launch (S7).
 * All tuning knobs live in `params` so the evolutionary / segmented beam optimizer
 * can mutate, cross over, and specialize policies per split segment.
 */

export const STRATEGY_VERSION = "v04-storage-unblocker";

export const DEFAULT_PARAMS = {
  // Decision cadence (in game ticks; 5 ticks = 1 real second)
  decisionInterval: 10,

  // Early game catnip/field balance
  initialFieldsTarget: 14,
  maxFields: 38,
  winterCatnipReservePerKitten: 260,
  refineCatnipRatio: 0.72,

  // Crafting overflow thresholds (fraction of resource cap)
  craftCapRatio: 0.84,
  keepFursMin: 60,
  craftCompendiumForSciCap: 1,

  // Target building soft caps (evolvable)
  targetHuts: 18,
  targetLogHouses: 16,
  targetMansions: 6,
  targetWorkshops: 22,
  targetLibraries: 22,
  targetAcademies: 18,
  targetObservatories: 16,
  targetBioLabs: 8,
  targetLumberMills: 18,
  targetMines: 22,
  targetSmelters: 14,
  targetCalciners: 6,
  targetOilWells: 14,
  targetHarbors: 12,
  targetBarns: 18,
  targetWarehouses: 14,
  targetTradeposts: 12,
  targetTemples: 10,
  targetAmphitheatres: 8,
  targetAqueducts: 14,
  targetPastures: 14,
  targetMagnetos: 4,
  targetSteamworks: 3,

  // Ship & trade targets
  targetShipsEarly: 1,
  targetShipsMid: 35,
  targetShipsLate: 80,
  huntManpowerRatio: 0.88,
  praiseFaithRatio: 0.85,

  // Job allocation weights (relative shares after farmer safety)
  wWoodEarly: 0.45,
  wMinerEarly: 0.25,
  wScholarEarly: 0.20,
  wHunterEarly: 0.10,

  wWoodMid: 0.22,
  wMinerMid: 0.26,
  wScholarMid: 0.24,
  wHunterMid: 0.16,
  wPriestMid: 0.12,

  wWoodLate: 0.14,
  wMinerLate: 0.26,
  wScholarLate: 0.24,
  wHunterLate: 0.14,
  wPriestLate: 0.12,
  wGeoLate: 0.10
};

export const PARAM_BOUNDS = {
  initialFieldsTarget: [6, 26, "int"],
  maxFields: [20, 60, "int"],
  winterCatnipReservePerKitten: [120, 500, "float"],
  refineCatnipRatio: [0.45, 0.95, "float"],
  craftCapRatio: [0.65, 0.97, "float"],
  keepFursMin: [0, 250, "float"],
  targetHuts: [10, 32, "int"],
  targetLogHouses: [8, 28, "int"],
  targetMansions: [0, 14, "int"],
  targetWorkshops: [12, 36, "int"],
  targetLibraries: [12, 34, "int"],
  targetAcademies: [10, 28, "int"],
  targetObservatories: [6, 28, "int"],
  targetBioLabs: [0, 16, "int"],
  targetLumberMills: [8, 30, "int"],
  targetMines: [12, 34, "int"],
  targetSmelters: [6, 24, "int"],
  targetCalciners: [1, 14, "int"],
  targetOilWells: [8, 28, "int"],
  targetHarbors: [6, 22, "int"],
  targetBarns: [10, 28, "int"],
  targetWarehouses: [6, 24, "int"],
  targetTradeposts: [4, 24, "int"],
  targetTemples: [4, 18, "int"],
  targetAmphitheatres: [3, 14, "int"],
  targetAqueducts: [6, 24, "int"],
  targetPastures: [6, 22, "int"],
  targetMagnetos: [0, 10, "int"],
  targetSteamworks: [0, 8, "int"],
  targetShipsMid: [8, 80, "int"],
  targetShipsLate: [25, 160, "int"],
  huntManpowerRatio: [0.60, 0.98, "float"],
  praiseFaithRatio: [0.50, 0.98, "float"],
  wWoodEarly: [0.15, 0.70, "float"],
  wMinerEarly: [0.05, 0.50, "float"],
  wScholarEarly: [0.05, 0.45, "float"],
  wHunterEarly: [0.02, 0.30, "float"],
  wWoodMid: [0.05, 0.45, "float"],
  wMinerMid: [0.10, 0.45, "float"],
  wScholarMid: [0.10, 0.45, "float"],
  wHunterMid: [0.05, 0.35, "float"],
  wPriestMid: [0.02, 0.30, "float"],
  wWoodLate: [0.05, 0.35, "float"],
  wMinerLate: [0.10, 0.45, "float"],
  wScholarLate: [0.10, 0.45, "float"],
  wHunterLate: [0.05, 0.30, "float"],
  wPriestLate: [0.02, 0.30, "float"],
  wGeoLate: [0.02, 0.30, "float"]
};

export function mutateParams(base, rng, rate = 0.25, scale = 0.22) {
  const out = { ...base };
  for (const [key, [min, max, kind]] of Object.entries(PARAM_BOUNDS)) {
    if (rng() > rate) continue;
    const span = max - min;
    // Approximate Gaussian via sum of 3 uniforms
    const noise = (rng() + rng() + rng() - 1.5) * 0.85 * scale * span;
    let val = Math.max(min, Math.min(max, (out[key] ?? DEFAULT_PARAMS[key]) + noise));
    if (kind === "int") val = Math.round(val);
    else val = Math.round(val * 1000) / 1000;
    out[key] = val;
  }
  return out;
}

export function crossoverParams(a, b, rng) {
  const out = { ...a };
  for (const key of Object.keys(PARAM_BOUNDS)) {
    if (rng() < 0.5) out[key] = b[key];
  }
  return out;
}

// Tech progression order to Rocketry (Orbital Launch)
const TECH_ORDER = [
  "calendar",
  "agriculture",
  "archery",
  "mining",
  "animal",
  "metal",
  "math",
  "construction",
  "engineering",
  "civil",
  "currency",
  "writing",
  "philosophy",
  "steel",
  "machinery",
  "theology",
  "astronomy",
  "navigation",
  "architecture",
  "physics",
  "chemistry",
  "archeology",
  "electricity",
  "industrialization",
  "mechanization",
  "electronics",
  "rocketry",
  "drama",
  "acoustics",
  "biology"
];

const UPGRADE_PRIORITY = [
  "mineralHoes",
  "ironHoes",
  "mineralAxe",
  "ironAxe",
  "steelAxe",
  "titaniumAxe",
  "alloyAxe",
  "reinforcedSaw",
  "steelSaw",
  "titaniumSaw",
  "alloySaw",
  "bolas",
  "huntingArmor",
  "steelArmor",
  "alloyArmor",
  "compositeBow",
  "crossbow",
  "railgun",
  "expandedBarns",
  "reinforcedBarns",
  "titaniumBarns",
  "alloyBarns",
  "concreteBarns",
  "reinforcedWarehouses",
  "titaniumWarehouses",
  "alloyWarehouses",
  "concreteWarehouses",
  "silos",
  "register",
  "goldOre",
  "coalFurnace",
  "deepMining",
  "pyrolysis",
  "electrolyticSmelting",
  "oxidation",
  "rotaryKiln",
  "fluidizedReactors",
  "geodesy",
  "miningDrill",
  "unobtainiumDrill",
  "advancedRefinement",
  "printingPress",
  "offsetPress",
  "factoryAutomation",
  "advancedAutomation",
  "pneumaticPress",
  "combustionEngine",
  "fuelInjectors",
  "cargoShips",
  "barges",
  "caravanserai",
  "astrolabe",
  "titaniumMirrors",
  "unobtainiumReflectors",
  "seti",
  "pumpjack",
  "biofuel",
  "oilDistillation",
  "cadSystems",
  "refrigeration",
  "strenghtenBuild",
  "concreteHuts",
  "concretePillars",
  "lhc",
  "photovoltaic"
];

const RELIGION_ORDER = [
  "solarchant",
  "scholasticism",
  "goldenSpire",
  "sunAltar",
  "stainedGlass",
  "solarRevolution",
  "basilica",
  "templars"
];

function resVal(g, name) {
  return g.resPool.get(name)?.value || 0;
}

function resMax(g, name) {
  return g.resPool.get(name)?.maxValue || 0;
}

function resRate(g, name) {
  return (g.resPool.get(name)?.perTickCached || 0) * 5;
}

function bldVal(g, name) {
  return g.bld.get(name)?.val || 0;
}

function getNextUnresearchedTech(g) {
  for (const name of TECH_ORDER) {
    const t = g.science.get(name);
    if (t && t.unlocked && !t.researched) return t;
  }
  return null;
}

function allocateJobs(inst, params) {
  const g = inst.game;
  const total = g.village.getKittens();
  if (total === 0) return;

  const jobsUnlocked = (name) => !!g.village.getJob(name)?.unlocked;
  const season = g.calendar.season; // 0=Spring, 1=Summer, 2=Autumn, 3=Winter
  const catnip = resVal(g, "catnip");
  const catnipRate = resRate(g, "catnip");
  const reserve = params.winterCatnipReservePerKitten * total;

  // Estimate farmer safety count
  let farmers = 0;
  if (jobsUnlocked("farmer")) {
    const winterRisk = season === 2 || season === 3 || catnip < reserve || catnipRate < 0;
    if (winterRisk) {
      const currentFarmers = g.village.getJob("farmer")?.value || 0;
      const deficit = Math.max(0, -catnipRate + (catnip < reserve ? total * 1.5 : 0));
      const farmerYield = season === 3 ? 1.0 : 3.5;
      farmers = Math.min(total, Math.max(currentFarmers, Math.ceil(deficit / farmerYield) + (season === 3 ? 1 : 0)));
      if (catnip < total * 40 && season === 3) {
        farmers = Math.min(total, Math.max(farmers, Math.ceil(total * 0.7)));
      }
    } else if (catnip < reserve * 0.6) {
      farmers = Math.min(total, Math.max(1, Math.ceil(total * 0.15)));
    }
  }

  let rem = total - farmers;
  const target = {
    farmer: farmers,
    woodcutter: 0,
    miner: 0,
    scholar: 0,
    hunter: 0,
    priest: 0,
    geologist: 0
  };

  if (rem <= 0) {
    inst.assignJobs(target);
    return;
  }

  // Choose phase weights
  const hasTheology = !!g.science.get("theology")?.researched;
  const hasChemistry = !!g.science.get("chemistry")?.researched;
  const hasGeodesy = !!g.workshop.get("geodesy")?.researched;

  const weights = {};
  if (!hasTheology) {
    weights.woodcutter = params.wWoodEarly;
    weights.miner = jobsUnlocked("miner") ? params.wMinerEarly : 0;
    weights.scholar = jobsUnlocked("scholar") ? params.wScholarEarly : 0;
    weights.hunter = jobsUnlocked("hunter") ? params.wHunterEarly : 0;
  } else if (!hasChemistry) {
    weights.woodcutter = params.wWoodMid;
    weights.miner = jobsUnlocked("miner") ? params.wMinerMid : 0;
    weights.scholar = jobsUnlocked("scholar") ? params.wScholarMid : 0;
    weights.hunter = jobsUnlocked("hunter") ? params.wHunterMid : 0;
    weights.priest = jobsUnlocked("priest") ? params.wPriestMid : 0;
    weights.geologist = jobsUnlocked("geologist") ? 0.08 : 0;
  } else {
    weights.woodcutter = params.wWoodLate;
    weights.miner = jobsUnlocked("miner") ? params.wMinerLate : 0;
    weights.scholar = jobsUnlocked("scholar") ? params.wScholarLate : 0;
    weights.hunter = jobsUnlocked("hunter") ? params.wHunterLate : 0;
    weights.priest = jobsUnlocked("priest") ? params.wPriestLate : 0;
    weights.geologist = jobsUnlocked("geologist") ? (hasGeodesy ? params.wGeoLate * 1.6 : params.wGeoLate) : 0;
  }

  // Boost scholars if science cap is high and science is below 85% cap
  if (jobsUnlocked("scholar") && resVal(g, "science") < resMax(g, "science") * 0.85) {
    weights.scholar *= 1.35;
  }
  // Boost hunters if we need parchment/manuscripts or manpower for Orbital Launch
  if (jobsUnlocked("hunter") && g.science.get("rocketry")?.researched && resVal(g, "manpower") < 5000) {
    weights.hunter *= 2.5;
  }

  let wSum = 0;
  for (const w of Object.values(weights)) wSum += w;
  if (wSum <= 0) {
    target.woodcutter += rem;
    inst.assignJobs(target);
    return;
  }

  // Ensure at least 1 kitten in each critical unlocked role when total >= 4
  const mustHave = ["woodcutter"];
  if (jobsUnlocked("scholar")) mustHave.push("scholar");
  if (jobsUnlocked("miner") && rem >= 3) mustHave.push("miner");
  if (jobsUnlocked("hunter") && rem >= 4) mustHave.push("hunter");
  if (jobsUnlocked("priest") && rem >= 6) mustHave.push("priest");
  if (jobsUnlocked("geologist") && rem >= 10) mustHave.push("geologist");

  for (const j of mustHave) {
    if (rem > 0 && weights[j] > 0) {
      target[j]++;
      rem--;
    }
  }

  // Distribute remainder proportionally
  const entries = Object.entries(weights).filter(([, w]) => w > 0);
  const fracs = entries.map(([j, w]) => {
    const exact = (w / wSum) * rem;
    const floor = Math.floor(exact);
    return { j, floor, frac: exact - floor };
  });
  let assigned = 0;
  for (const f of fracs) {
    target[f.j] += f.floor;
    assigned += f.floor;
  }
  fracs.sort((a, b) => b.frac - a.frac);
  let left = rem - assigned;
  for (let i = 0; i < left && i < fracs.length; i++) {
    target[fracs[i].j]++;
  }

  inst.assignJobs(target);
}

function handleToggles(inst) {
  const g = inst.game;
  const sm = g.bld.get("smelter");
  if (sm && sm.val > 0) {
    const woodOk = resRate(g, "wood") > -0.2 && resVal(g, "wood") > 50;
    const minOk = resRate(g, "minerals") > -0.5 && resVal(g, "minerals") > 80;
    if (woodOk && minOk) {
      if (sm.on < sm.val) inst.setBuildingOn("smelter", sm.val);
    } else if (sm.on > 0 && (resVal(g, "wood") < 20 || resVal(g, "minerals") < 30)) {
      inst.setBuildingOn("smelter", Math.max(0, sm.on - 1));
    }
  }

  const calc = g.bld.get("calciner");
  if (calc && calc.val > 0) {
    const oilOk = resVal(g, "oil") > 400 && !g.science.get("rocketry")?.researched;
    const minOk = resVal(g, "minerals") > 500;
    if (oilOk && minOk) {
      if (calc.on < calc.val) inst.setBuildingOn("calciner", calc.val);
    } else if (calc.on > 0 && (resVal(g, "oil") < 100 || g.science.get("rocketry")?.researched)) {
      inst.setBuildingOn("calciner", 0);
    }
  }

  const sw = g.bld.get("steamworks");
  if (sw && sw.val > 0 && sw.on < sw.val && bldVal(g, "magneto") > 0) {
    inst.setBuildingOn("steamworks", sw.val);
  }
  const mag = g.bld.get("magneto");
  if (mag && mag.val > 0 && resVal(g, "oil") > 1000 && !g.science.get("rocketry")?.researched) {
    if (mag.on < mag.val) inst.setBuildingOn("magneto", mag.val);
  } else if (mag && mag.on > 0 && g.science.get("rocketry")?.researched && resVal(g, "oil") < 15500) {
    inst.setBuildingOn("magneto", 0);
  }
}

function handleCrafting(inst, params) {
  const g = inst.game;
  const rocketryDone = !!g.science.get("rocketry")?.researched;

  // 1. Refine catnip into wood when catnip is safely above reserve and near cap
  const catnip = resVal(g, "catnip");
  const catnipMax = resMax(g, "catnip");
  const safeReserve = Math.max(150, params.winterCatnipReservePerKitten * g.village.getKittens());
  if (
    catnip > safeReserve + 100 &&
    (catnip > catnipMax * params.refineCatnipRatio || (g.village.getKittens() === 0 && catnip >= 160))
  ) {
    const excess = Math.floor((catnip - safeReserve) / 100);
    if (excess > 0) inst.refineCatnip(Math.min(excess, 20));
  }

  // 2. Science / Culture crafting chain (parchment -> manuscript -> compedium -> blueprint)
  const furs = resVal(g, "furs");
  if (furs > params.keepFursMin + 175) {
    const canParch = Math.floor((furs - params.keepFursMin) / 175);
    if (canParch > 0) inst.craft("parchment", canParch);
  }

  const nextTech = getNextUnresearchedTech(g);
  const needManuscripts = nextTech?.prices?.find((p) => p.name === "manuscript")?.val || 0;
  const needCompediums = nextTech?.prices?.find((p) => p.name === "compedium")?.val || 0;
  const needBlueprints = nextTech?.prices?.find((p) => p.name === "blueprint")?.val || 0;

  if (
    resVal(g, "manuscript") < Math.max(needManuscripts + 10, 40) ||
    resVal(g, "culture") >= resMax(g, "culture") * params.craftCapRatio
  ) {
    if (resVal(g, "parchment") >= 25 && resVal(g, "culture") >= 400) {
      const amt = Math.min(
        Math.floor(resVal(g, "parchment") / 25),
        Math.floor(resVal(g, "culture") / 400)
      );
      if (amt > 0) inst.craft("manuscript", amt);
    }
  }

  // Craft compendiums when needed for tech, blueprints, OR to push max science cap!
  const sciNeedForNext = rocketryDone
    ? 100000
    : nextTech?.prices?.find((p) => p.name === "science")?.val || 0;
  const sciCapShort = sciNeedForNext > resMax(g, "science");
  const needMoreComp =
    resVal(g, "compedium") < Math.max(needCompediums + 5, needBlueprints * 25) ||
    (params.craftCompendiumForSciCap && sciCapShort) ||
    resVal(g, "science") >= resMax(g, "science") * 0.94;

  if (needMoreComp && resVal(g, "manuscript") >= 50 && resVal(g, "science") >= 10000) {
    const maxComp = Math.min(
      Math.floor(resVal(g, "manuscript") / 50),
      Math.floor(resVal(g, "science") / 10000)
    );
    if (maxComp > 0) inst.craft("compedium", Math.max(1, Math.min(maxComp, 5)));
  }

  if (
    (resVal(g, "blueprint") < Math.max(needBlueprints, 5) ||
      resVal(g, "compedium") >= 150) &&
    resVal(g, "compedium") >= 25 &&
    resVal(g, "science") >= 25000
  ) {
    const amt = Math.min(
      Math.floor(resVal(g, "compedium") / 25),
      Math.floor(resVal(g, "science") / 25000)
    );
    if (amt > 0) inst.craft("blueprint", Math.min(amt, 4));
  }

  // 3. Industrial overflow crafting (never drain below cap unless overflow!)
  if (resVal(g, "wood") >= resMax(g, "wood") * params.craftCapRatio) {
    const amt = Math.max(1, Math.floor((resVal(g, "wood") * 0.25) / 175));
    inst.craft("beam", amt);
  }
  if (resVal(g, "minerals") >= resMax(g, "minerals") * params.craftCapRatio) {
    const amt = Math.max(1, Math.floor((resVal(g, "minerals") * 0.25) / 250));
    inst.craft("slab", amt);
  }
  if (resVal(g, "coal") >= resMax(g, "coal") * 0.75 && resVal(g, "iron") >= 100) {
    const amt = Math.min(
      Math.floor(resVal(g, "coal") / 100),
      Math.floor(resVal(g, "iron") / 100)
    );
    if (amt > 0) inst.craft("steel", amt);
  }
  if (resVal(g, "iron") >= resMax(g, "iron") * params.craftCapRatio) {
    const amt = Math.max(1, Math.floor((resVal(g, "iron") * 0.35) / 125));
    inst.craft("plate", amt);
  }

  // Craft scaffolds, gears, alloy when needed for key buildings & ships
  if (resVal(g, "beam") >= 150 && resVal(g, "scaffold") < 120) {
    inst.craft("scaffold", Math.min(5, Math.floor((resVal(g, "beam") - 50) / 50)));
  }
  if (resVal(g, "steel") >= 60 && resVal(g, "gear") < 40) {
    inst.craft("gear", Math.min(4, Math.floor((resVal(g, "steel") - 30) / 15)));
  }
  if (
    g.science.get("chemistry")?.researched &&
    resVal(g, "steel") >= 150 &&
    resVal(g, "titanium") >= 40 &&
    resVal(g, "alloy") < 35
  ) {
    inst.craft("alloy", Math.min(3, Math.floor(resVal(g, "titanium") / 20)));
  }

  // 4. Ships (critical for Zebra titanium + Harbor capacity)
  if (g.science.get("navigation")?.researched && !rocketryDone) {
    const ships = resVal(g, "ship");
    const targetShips = g.science.get("chemistry")?.researched
      ? params.targetShipsLate
      : ships < 1
        ? 1
        : params.targetShipsMid;
    if (ships < targetShips) {
      // Reserve starcharts if we are close to Rocketry/Orbital Launch
      const reserveSc = g.science.get("electronics")?.researched ? 260 : 0;
      if (
        resVal(g, "starchart") >= 25 + reserveSc &&
        resVal(g, "plate") >= 150 &&
        resVal(g, "scaffold") >= 100
      ) {
        inst.craft("ship", 1);
      }
    }
  }
}

function handleDiplomacyAndReligion(inst, params) {
  const g = inst.game;
  const rocketryDone = !!g.science.get("rocketry")?.researched;

  // Hunt when manpower is high (but reserve 5000 manpower once Rocketry is researched for Orbital Launch)
  const mp = resVal(g, "manpower");
  const mpMax = resMax(g, "manpower");
  if (!rocketryDone && mp >= Math.max(100, mpMax * params.huntManpowerRatio)) {
    inst.huntAll();
  }

  // Explore to unlock Zebras as soon as we have a ship (or unlock early races)
  const zebras = g.diplomacy.get("zebras");
  if (zebras && !zebras.unlocked && resVal(g, "ship") >= 1 && mp >= 1000) {
    inst.explore();
  } else if (!g.diplomacy.hasUnlockedRaces() && mp >= 1000 && g.science.get("currency")?.researched) {
    inst.explore();
  }

  // Trade with Zebras for Titanium!
  if (zebras && zebras.unlocked && !rocketryDone) {
    if (resVal(g, "gold") >= 15 && resVal(g, "manpower") >= 50) {
      if (resVal(g, "slab") < 50 && resVal(g, "minerals") >= 250 * 20) {
        inst.craft("slab", 10);
      }
      if (resVal(g, "slab") >= 50) {
        const wantTi = resVal(g, "titanium") < resMax(g, "titanium") * 0.9;
        if (wantTi) {
          inst.trade("zebras", 5);
        }
      }
    }
  }

  // Praise & buy religion upgrades (Solar Revolution!)
  const faith = resVal(g, "faith");
  const faithMax = resMax(g, "faith");
  if (faith > 0 && faith >= faithMax * params.praiseFaithRatio) {
    inst.praise();
  }
  for (const ru of RELIGION_ORDER) {
    const meta = g.religion.getRU(ru);
    if (meta && meta.unlocked && meta.val === 0) {
      inst.buyReligionUpgrade(ru);
      break;
    }
  }
}

function isBlockedByCap(g, prices) {
  if (!prices) return false;
  for (let i = 0; i < prices.length; i++) {
    const p = prices[i];
    const m = resMax(g, p.name);
    if (m > 0 && p.val > m) return true;
  }
  return false;
}

function handlePurchases(inst, params) {
  const g = inst.game;

  // 0. If Rocketry is researched, try Orbital Launch IMMEDIATELY!
  if (g.science.get("rocketry")?.researched) {
    const prog = g.space.getProgram("orbitalLaunch");
    if (prog && prog.unlocked && prog.val === 0) {
      if (inst.launchMission("orbitalLaunch")) return;
    }
    // Unblock Orbital Launch caps: oil (15000), manpower (5000), science (100000)
    if (resMax(g, "oil") < 15000) {
      inst.buyBuilding("oilWell");
    }
    if (resMax(g, "manpower") < 5000) {
      inst.buyBuilding("hut") || inst.buyBuilding("logHouse") || inst.buyBuilding("mansion");
    }
    if (resMax(g, "science") < 100000) {
      inst.buyBuilding("library") || inst.buyBuilding("academy") || inst.buyBuilding("observatory");
    }
    // Still buy oilWells if oil is the remaining blocker
    if (resVal(g, "oil") < 15000 && bldVal(g, "oilWell") < params.targetOilWells + 6) {
      inst.buyBuilding("oilWell");
    }
    return;
  }

  // 1. Techs (highest priority on critical path)
  const nextTech = getNextUnresearchedTech(g);
  if (nextTech) {
    inst.researchTech(nextTech.name);
  }

  // 2. High-ROI Workshop Upgrades
  for (const upg of UPGRADE_PRIORITY) {
    const meta = g.workshop.get(upg);
    if (meta && meta.unlocked && !meta.researched) {
      if (inst.buyUpgrade(upg)) break;
    }
  }

  // 3. Storage Cap Unblocker for next tech & core buildings
  let needSciCap = false;
  if (nextTech && nextTech.prices) {
    const sciReq = nextTech.prices.find((p) => p.name === "science")?.val || 0;
    if (sciReq > resMax(g, "science")) {
      needSciCap = true;
    }
  }

  // Check if any key scaling building is hard-blocked by wood/minerals/iron storage cap
  let needStorage =
    resVal(g, "wood") >= resMax(g, "wood") * 0.88 ||
    resVal(g, "minerals") >= resMax(g, "minerals") * 0.88 ||
    resVal(g, "iron") >= resMax(g, "iron") * 0.88;
  for (const keyBld of ["hut", "logHouse", "workshop", "academy", "amphitheatre", "observatory", "oilWell"]) {
    const meta = g.bld.get(keyBld);
    if (meta && meta.unlocked && isBlockedByCap(g, g.bld.getPrices(keyBld))) {
      needStorage = true;
      break;
    }
  }
  if (needStorage) {
    if (inst.buyBuilding("barn")) return;
    if (inst.buyBuilding("warehouse")) return;
    if (inst.buyBuilding("harbor")) return;
    // If barn itself is affordable-within-cap, save wood/minerals for it instead of spending elsewhere
    const barnMeta = g.bld.get("barn");
    if (barnMeta && barnMeta.unlocked && !isBlockedByCap(g, g.bld.getPrices("barn")) && bldVal(g, "barn") < params.targetBarns) {
      return;
    }
  }

  // 4. Core Building Ladder
  const fields = bldVal(g, "field");
  if (fields < params.initialFieldsTarget) {
    inst.buyBuilding("field");
  }

  // Keep workshops, academies, amphitheatres, and mines scaling together so no single building drains minerals/wood
  const wsVal = bldVal(g, "workshop");
  const mineCap = Math.min(params.targetMines, Math.max(4, wsVal * 2 + 4));
  const acadCap = Math.min(params.targetAcademies, Math.max(3, wsVal * 2 + 2));
  const libCap = Math.min(params.targetLibraries, bldVal(g, "academy") * 2 + 12);

  // Build ordered priority targets and SAVE for the first affordable-within-cap priority building
  const ladder = [
    ["hut", params.targetHuts],
    ["logHouse", params.targetLogHouses],
    ["workshop", params.targetWorkshops],
    ["amphitheatre", Math.min(params.targetAmphitheatres, 5)],
    ["temple", Math.min(params.targetTemples, 4)],
    ...(needSciCap
      ? [
          ["observatory", params.targetObservatories],
          ["academy", acadCap],
          ["library", libCap],
          ["biolab", params.targetBioLabs]
        ]
      : []),
    ["lumberMill", params.targetLumberMills],
    ["mine", mineCap],
    ["barn", params.targetBarns],
    ["warehouse", params.targetWarehouses],
    ["harbor", params.targetHarbors],
    ["smelter", params.targetSmelters],
    ["academy", acadCap],
    ["library", libCap],
    ["observatory", params.targetObservatories],
    ["oilWell", params.targetOilWells],
    ["calciner", params.targetCalciners],
    ["aqueduct", params.targetAqueducts],
    ["pasture", params.targetPastures],
    ["amphitheatre", params.targetAmphitheatres],
    ["temple", params.targetTemples],
    ["tradepost", params.targetTradeposts],
    ["mansion", params.targetMansions],
    ["magneto", params.targetMagnetos],
    ["steamworks", params.targetSteamworks],
    ["biolab", params.targetBioLabs],
    ["field", params.maxFields]
  ];

  // Try to buy the highest-priority feasible building; if a top-5 priority building is unlocked
  // and within storage cap (just waiting on minerals/wood), save for it rather than draining on lower items!
  let savedForTop = false;
  for (let i = 0; i < ladder.length; i++) {
    const [name, cap] = ladder[i];
    const meta = g.bld.get(name);
    if (!meta || !meta.unlocked || meta.val >= cap) continue;
    const prices = g.bld.getPrices(name);
    if (isBlockedByCap(g, prices)) continue;
    if (inst.buyBuilding(name)) return;
    // Save for our top critical bottleneck if it doesn't require crafted/unproduced resources
    if (i < 6 && !savedForTop) {
      const allProducing = prices.every((p) => resVal(g, p.name) >= p.val || resRate(g, p.name) > 0);
      if (allProducing) {
        savedForTop = true;
        return;
      }
    }
  }
}

/**
 * Execute one full simulation run under `params` up to `maxTicks` (or Orbital Launch completion).
 */
export function runPolicy(inst, params, options = {}) {
  const maxTicks = options.maxTicks || 4000 * 300; // default 300 in-game years safety cap
  const sampleEveryTicks = options.sampleEveryTicks || 2000; // every 0.5 game-year
  const stopAtSplit = options.stopAtSplit || "S7_orbital_launch";
  const decisionInterval = Math.max(1, Math.floor(params.decisionInterval || 10));

  const trajectory = [];
  let kittensPeak = 0;

  while (inst.ticks < maxTicks) {
    // Always snipe astronomical events immediately on the exact tick
    if (inst.game.calendar.observeRemainingTime > 0) {
      inst.observeSky();
    }

    if (inst.ticks % decisionInterval === 0) {
      allocateJobs(inst, params);
      handleToggles(inst);
      handleCrafting(inst, params);
      handleDiplomacyAndReligion(inst, params);
      handlePurchases(inst, params);
    }

    inst.tick(1);

    const k = inst.game.village.getKittens();
    if (k > kittensPeak) kittensPeak = k;

    if (options.recordTrajectory && inst.ticks % sampleEveryTicks === 0) {
      trajectory.push(inst.getTelemetrySample());
    }

    if (inst.splits[stopAtSplit] !== undefined) {
      if (options.recordTrajectory) {
        trajectory.push(inst.getTelemetrySample());
      }
      break;
    }
  }

  const completed = inst.splits[stopAtSplit] !== undefined;
  return {
    completed,
    endTicks: inst.ticks,
    endYears: inst.ticks / 4000,
    splits: { ...inst.splits },
    kittensPeak,
    capWastePct: inst.getCapWasteFraction() * 100,
    rngEvents: { ...inst.rngEvents },
    trajectory,
    trace: inst.recordTrace ? inst.trace : null
  };
}
