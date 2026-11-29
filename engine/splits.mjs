export const SPLITS = [
  {
    id: "S1_first_kitten",
    order: 1,
    label: "First Kitten",
    check: (g) => g.village.getKittens() >= 1
  },
  {
    id: "S2_workshop_mine",
    order: 2,
    label: "Workshop + Mine",
    check: (g) => (g.bld.get("workshop")?.val || 0) >= 1 && (g.bld.get("mine")?.val || 0) >= 1
  },
  {
    id: "S3_iron_theology",
    order: 3,
    label: "Smelter + Theology",
    check: (g) => (g.bld.get("smelter")?.val || 0) >= 1 && !!g.science.get("theology")?.researched
  },
  {
    id: "S4_navigation_ship",
    order: 4,
    label: "Navigation + Ship",
    check: (g) => !!g.science.get("navigation")?.researched && (g.resPool.get("ship")?.value || 0) >= 1
  },
  {
    id: "S5_first_titanium",
    order: 5,
    label: "First Titanium",
    check: (g, tracker) => tracker.seenTitanium || (g.resPool.get("titanium")?.value || 0) > 0
  },
  {
    id: "S6_chemistry_oil",
    order: 6,
    label: "Chemistry + Oil Well",
    check: (g) => !!g.science.get("chemistry")?.researched && (g.bld.get("oilWell")?.val || 0) >= 1
  },
  {
    id: "S7_orbital_launch",
    order: 7,
    label: "Orbital Launch",
    check: (g) => (g.space.getProgram("orbitalLaunch")?.on || 0) >= 1
  }
];

export const FINAL_SPLIT_ID = SPLITS[SPLITS.length - 1].id;

export function ticksToGameYears(ticks) {
  // Kittens Game: 5 ticks/sec, 10 ticks/day (2s/day), 400 days/year => 4000 ticks/year
  return ticks / 4000;
}

export function ticksToGameDays(ticks) {
  return ticks / 10;
}
