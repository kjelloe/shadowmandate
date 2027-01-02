// debugging/interior_lib.mjs — a compound of any plan as any place, for dbg_interiors.mjs, dbg_interior_marks.mjs and the tests.
import { world } from "./six_lib.mjs";
import { placeAgent } from "../test/helpers.js";
import { buildView } from "../engine/view.js";
import { buildAreaGrid, areaEntryDoors } from "../engine/areas.js";
import { TRAIT_STYLES } from "../client/js/terrain3d.js";
import { KITS, kitsOf } from "../client/js/interior.js";

export const KIT_NAMES = Object.keys(KITS), TRAITS = TRAIT_STYLES.map((_, i) => i);
// The plan each place is mostly met on: warehouse, office, works, transit.
export const PLAN_OF = { club: 5, restaurant: 6, office: 4, warehouse: 0, shop: 7, laboratory: 1, metro: 9, power: 2, bank: 8, archive: 1, store: 0, clinic: 1, studio: 2, serverhall: 10, control: 2, depot: 3, coldstore: 0 };

// The site that the page itself takes for that place: a type, a district and a number, and no word about the kit.
export function siteOf(kit, from = 3) {
  for (let id = from; id < from + 40; id++) for (let type = 0; type < 6; type++) for (const districtId of TRAITS) { const site = { id, type, districtId, cellX: 5, cellY: 5, status: 0, alarmStage: 0 }; if (kitsOf([site], TRAITS).get(id) === kit) return site; }
  throw new Error(`no site is a ${kit}`);
}
// A small empty city whose districts are of every trait.
export function interiorStage() {
  const { state, setup } = world(4711), size = 16;
  placeAgent(state, { cellX: 20, cellY: 20 });
  return { state, setup: { ...setup, tiles: new Array(size * size).fill(0), size, districts: { owner: new Array(size * size).fill(0), traits: TRAITS } } };
}
export function areaShot(state, { kit = null, template = PLAN_OF[kit] ?? 0, site = 3, at, cast = null, stance = 0, detection = 0, tick = 4000, id, objective = null, carryKind = 0, open = -1, him = {}, job = true }) {
  const here = kit ? siteOf(kit, site) : { id: site }, cfg = state.rules.areas, { width, height } = cfg, grid = buildAreaGrid(4711, site, cfg, template), view = { ...buildView(state, 0, state.rules.detection), night: 1, tick };
  Object.assign(view.agents[0], { insideAreaId: id, areaCol: at[0], areaRow: at[1], stance, detection, carryKind, ...him });
  if (kit) view.sites = [{ ...here, open }];
  view.areas = [{ id, siteId: here.id, width, height, tiles: Array.from(grid.tiles), template, objective: objective ?? grid.objective, doors: areaEntryDoors(grid.tiles, width, height), alarmStage: 0, suppressed: 0, assetTaken: 0,
    guards: (cast?.guards ?? []).map(([x, y, facing = 1, alerted = 0, down = 0], i) => ({ id: i, x, y, facing, alerted, down })), terminals: [], occupants: (cast?.rivals ?? []).map(([x, y], i) => ({ id: 90 + i, x, y, state: 1 })),
    guests: (cast?.guests ?? []).map(([x, y, facing = 1, runs = 0, stunned = 0], i) => ({ id: i, x, y, facing, runs, stunned })) }];
  // To watch it: a job that wants him at the ring whatever he carries, or none.
  view.active = job ? [{ id: 1, kind: 1, stage: 2, siteId: here.id, siteIdB: -1, recovery: 0, handsFull: 0, goalX: 5, goalY: 5 }] : [];
  return view;
}
