// debugging/area_gaps_lib.mjs — what the rounds of the guards leave open in a compound (S17), for dbg_area_gaps.mjs and the tests.
// The guards walk as stepGuards lets them when nobody is there; he sneaks, a cell in 7 ticks, and may wait anywhere.
import { areaEntryDoors, areaFor, areaGridFor, AT_COVER, AT_WALL, stepAreas } from "../engine/areas.js";
import { placesOf } from "../engine/places.js";
import { hasLineOfSight } from "../engine/detection.js";
import { findPath } from "../engine/pathfind.js";
import { makeWorld, RULES } from "../test/helpers.js";

export const CFG = RULES.areas, W = CFG.width, H = CFG.height, STEP = 7;
const SIDES = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]];

// A world whose only compound is `place`: the `nth` site number that is one, at a site type and a district trait where such a place may lie.
export function compoundOf({ place, type, trait }, seed, nth = 0) {
  const s = makeWorld({ seed: 4711 }), [site] = s.sites;
  s.worldSeed = seed; s.tick = 0;
  site.type = type; s.districts[site.districtId].trait = trait;
  s.sites = [site];
  for (site.id = 0; placesOf(s.sites, s.districts.map((d) => d.trait)).get(site.id) !== place || nth-- > 0; site.id++) if (site.id > 999) throw new Error(`no ${place} at type ${type}, trait ${trait}`);
  const area = areaFor(s, site.id, CFG), grid = areaGridFor(s, site.id, CFG);
  return { s, site, area, grid, map: { width: W, height: H, cells: grid.tiles } };
}

// Where each guard is at every tick of `ticks`. An alarm nobody hears keeps an empty compound awake.
export function rounds(c, ticks) {
  const { s, area } = c, at = [];
  for (let t = 0; t < ticks; t++) { area.alarmStage = 0; area.guards[0].alertTicks = 1; area.guards[0].targetX = -1; stepAreas(s, CFG, RULES.detection); at.push(area.guards.map((g) => g.y * W + g.x)); }
  return at;
}

export function openings(c, { ticks = 6000, starts = 12, sight = CFG.guardSightRadius } = {}) {
  const { grid, map } = c, walk = rounds(c, ticks), cells = [...grid.tiles.keys()].filter((i) => grid.tiles[i] !== AT_WALL), sees = new Map();
  const seenFrom = (g) => {
    if (!sees.has(g)) sees.set(g, new Set(cells.filter((i) => Math.max(Math.abs(i % W - g % W), Math.abs(Math.trunc(i / W) - Math.trunc(g / W))) <= Math.max(1, sight - (grid.tiles[i] === AT_COVER ? 2 : 1))
      && hasLineOfSight(map, g % W, Math.trunc(g / W), i % W, Math.trunc(i / W)))));
    return sees.get(g);
  };
  const seen = (i, t) => walk[Math.min(t, ticks - 1)].some((g) => seenFrom(g).has(i));
  const door = areaEntryDoors(grid.tiles, W, H)[0], from = door.y * W + door.x, goal = grid.objective.y * W + grid.objective.x;
  // The first tick at which he can be at `to`, unseen all the way; -1 if never.
  const arrives = (start, to, t0) => {
    let on = new Set([start]);
    for (let t = t0; t + STEP < ticks; t += STEP) {
      if (on.has(to)) return t;
      const next = new Set();
      for (const i of on) for (const [dx, dy] of SIDES) { const j = i + dx + dy * W; if (grid.tiles[j] !== undefined && grid.tiles[j] !== AT_WALL && Math.trunc(j / W) === Math.trunc(i / W) + dy && ![0, 3, 6].some((k) => seen(j, t + k))) next.add(j); }
      on = next; if (!on.size) return -1;
    }
    return -1;
  };
  const ways = Array.from({ length: starts }, (_, k) => { const t0 = 400 + k * 97, t1 = arrives(from, goal, t0); return { t0, t1, t2: t1 < 0 ? -1 : arrives(goal, from, t1) }; });
  // Straight in, without looking: the longest he is seen at a stretch.
  const line = findPath(map, door.x, door.y, grid.objective.x, grid.objective.y).map((p) => p.y * W + p.x);
  const blind = Array.from({ length: 60 }, (_, k) => { let run = 0, worst = 0; for (let n = 0; n < line.length * STEP; n++) { run = seen(line[Math.trunc(n / STEP)], 400 + k * 53 + n) ? run + 1 : 0; worst = Math.max(worst, run); } return worst; });
  const vantage = cells.filter((i) => Math.max(Math.abs(i % W - grid.objective.x), Math.abs(Math.trunc(i / W) - grid.objective.y)) <= 1);
  const watched = vantage.map((i) => walk.filter((_, t) => seen(i, t)).length / ticks);
  const stood = longestStand(walk);
  return { ways, blind: blind.filter((n) => n > RULES.detection.burnTicks).length / blind.length, watched, vantage, line, stood };
}
// The longest any guard stands on one cell, in ticks.
function longestStand(walk) {
  let worst = 0;
  for (const g of walk[0].keys()) { let run = 0; for (let t = 1; t < walk.length; t++) { run = walk[t][g] === walk[t - 1][g] ? run + 1 : 0; worst = Math.max(worst, run); } }
  return worst;
}
