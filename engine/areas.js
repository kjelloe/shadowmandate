// engine/areas.js — mission areas (S17, D63c/D64): the playable INSIDE of
// extraction and surveillance contracts.
//
// An area is a LIVE SHARED SPACE on the same world tick — never a modal
// (D45 as revised): any agent at the site can enter the same area, to work
// it, help, or sabotage (PvP takedowns are ruled IN). Compound scale (D64):
// 24x16 with courtyards between walled wings.
//
// Doctrine holds everywhere: pure and deterministic, integer maths, seeded
// from (worldSeed, siteId) so every client and every replay grows the same
// compound; disable-only (D6) — a takedown puts a guard DOWN, nothing is
// ever deleted; detection inside feeds the SAME ladder and the district's
// heat, so a blown area is a blown street presence.
//
// THE GRID IS DERIVED, NEVER STORED (the season-clock pattern): only the
// mutable things — guards, terminals, alarm — live in state, so the hash
// stays small and the four-places rule touches only what actually changes.

import { mix32, seedSfc32, sfc32Next } from "../shared/prng.js";
import { findPath } from "./pathfind.js";
import { agentCell, hasLineOfSight, burnAgent, countSight, decayDetection } from "./detection.js";
import { downAgent, emptyCharge, lineRefusal, readyRefusal, ITEM_DISRUPTOR } from "./combat.js";
import { jobOf } from "./jobs.js";
import { CARRY_AREA_ASSET, handsFull, onlyWatches, putDown } from "./goods.js";
import { sightPctAt } from "./season.js";
import { hasCredential } from "./access.js";
import { placesOf } from "./places.js";
import { alarmedByFall, firmsIn, forgetGuests, isAmongGuests, isUneasy, seatGuests, stepGuests } from "./guests.js";
import {
  AGENT_ACTIVE, AGENT_DOWNED, DET_UNSEEN, DET_NOTICED, DET_BURNED,
} from "./state.js";

// Area tile ids reuse the street vocabulary where it fits (data note):
// 0 open court, 1 corridor, 4 wall (blocks movement AND sight), 5 door,
// 8 cover crates.
export const AT_COURT = 0, AT_CORRIDOR = 1, AT_WALL = 4, AT_DOOR = 5, AT_COVER = 8;

// Carrying the extraction asset out is the work (S17 AR-a).
export { CARRY_AREA_ASSET };

// sfc32Next is PURE ({value, nextState}) — the box advances the state the
// same way citygen's nextU32 does.
const rngFor = (worldSeed, siteId, salt) =>
  ({ s: seedSfc32(mix32(((worldSeed | 0) ^ Math.imul((siteId | 0) + 1, 0x9e3779b1) ^ salt) >>> 0)) });
function nextU32(rng) {
  const r = sfc32Next(rng.s);
  rng.s = r.nextState;
  return r.value >>> 0;
}
function roll(rng, lo, hi) {
  if (hi <= lo) return lo;
  return (lo + (nextU32(rng) % ((hi - lo + 1) >>> 0))) | 0;
}

// ── Interior templates (playtest 13, finding 6) ────────────────────────────
// "The interior was generic, did not look like even a big warehouse. We need
// templates for what the buildings are."
//
// The vocabulary already existed and nothing used it: SITE_TYPE_COUNT is 6 and
// every site has carried a type since M1 — a vault, a lab, a transit depot —
// which the STREET marker has rendered faithfully since playtest 5 while the
// inside of all six was the same walled yard with wings. A player walked into a
// vault and a warehouse and could not tell which one they were in.
//
// Four templates, mapped from the site type. They differ in the thing that
// actually reads from a 45-degree camera — the FLOOR PLAN — rather than in
// decoration: a warehouse is long racking aisles you break line of sight
// behind, an office is a corridor spine with cellular rooms, industrial is an
// open yard around a plant block, transit is parallel loading bays.
export const AREA_WAREHOUSE = 0, AREA_OFFICE = 1, AREA_INDUSTRIAL = 2, AREA_TRANSIT = 3;

// Seven places have a plan of their own (IN-6, IN-6b, specs/13), drawn as pictures in data/areas.json: `rows`, and `rounds`, the way its guards walk.
//   # wall   . floor   , floor of rooms and corridors   + door   o cover   * the objective
//   1-9 one of the cells with that number is a door, the others are wall   a-n all cells with that letter are cover, or none
// The dice of the site choose those, and whether the house is laid the other way round.
export const AREA_OPEN_OFFICE = 4, AREA_CLUB = 5, AREA_RESTAURANT = 6;
export const AREA_SHOP = 7, AREA_BANK = 8, AREA_METRO = 9, AREA_SERVER_HALL = 10;
export const TEMPLATE_COUNT = 11;
const TEMPLATE_BY_PLACE = {
  office: AREA_OPEN_OFFICE, club: AREA_CLUB, restaurant: AREA_RESTAURANT, shop: AREA_SHOP, bank: AREA_BANK, metro: AREA_METRO, serverhall: AREA_SERVER_HALL,
};
const DRAWN = Object.fromEntries(Object.entries(TEMPLATE_BY_PLACE).map(([place, template]) => [template, place]));

// Site types (engine/citygen.js order): 0 cache, 1 vault, 2 lab, 3 relay,
// 4 transit, 5 warehouse. A cache is a depot and a lab is a building full of
// rooms, so both fold onto the plan that fits them.
const TEMPLATE_BY_SITE_TYPE = [
  AREA_WAREHOUSE,   // cache
  AREA_OFFICE,      // vault
  AREA_OFFICE,      // lab
  AREA_INDUSTRIAL,  // relay
  AREA_TRANSIT,     // transit
  AREA_WAREHOUSE,   // warehouse
];

// DERIVED FROM THE SITE, so the compound you walk into matches the marker you
// walked to. A site with no type falls to the warehouse plan rather than
// throwing — a missing template must not be able to make a contract unplayable.
export function areaTemplateFor(state, siteId) {
  const site = state.sites?.find((s) => s.id === siteId);
  const place = site && placesOf(state.sites, state.districts?.map((d) => d.trait)).get(siteId);
  return TEMPLATE_BY_PLACE[place] ?? TEMPLATE_BY_SITE_TYPE[site?.type | 0] ?? AREA_WAREHOUSE;
}

// ── The compound (derived) ─────────────────────────────────────────────────
// Returns the grid AND the objective together. They used to be computed by two
// functions that had to agree, with the objective found by scanning for "the
// first corridor cell from the top" — a heuristic that silently returns the
// wrong room the moment a plan puts a corridor anywhere else, and would have
// broken on three of the four templates below. The builder that places the room
// is the thing that knows where the objective is.
export function buildAreaGrid(worldSeed, siteId, cfg, template) {
  // A FORGOTTEN TEMPLATE MUST NOT BE SURVIVABLE. Two readers computing this
  // grid from different templates is the worst bug this file could have: the
  // client would draw an office while the reducer paths through a warehouse,
  // and both would look entirely correct on their own. A default parameter here
  // would make that failure silent and plausible, so there is none.
  if (!(template >= 0 && template < TEMPLATE_COUNT)) {
    throw new Error(`buildAreaGrid: no template (got ${template}) — use areaGridFor(state, ...)`);
  }
  const w = cfg.width | 0, h = cfg.height | 0;
  const t = new Uint8Array(w * h).fill(AT_COURT);
  const rng = rngFor(worldSeed, siteId, 0x0a11);
  const set = (x, y, v) => { if (x >= 0 && y >= 0 && x < w && y < h) t[y * w + x] = v; };
  const at = (x, y) => (x >= 0 && y >= 0 && x < w && y < h ? t[y * w + x] : AT_WALL);

  for (let x = 0; x < w; x++) { set(x, 0, AT_WALL); set(x, h - 1, AT_WALL); }
  for (let y = 0; y < h; y++) { set(0, y, AT_WALL); set(w - 1, y, AT_WALL); }

  // Entry doors on the south wall, on every plan: you come in off the street.
  const doorX = 4 + roll(rng, 0, w - 9);
  set(doorX, h - 1, AT_DOOR);
  set(doorX + 1, h - 1, AT_DOOR);

  // A walled room with a door on its south face. Shared by every template,
  // because "the objective is behind a door" is the one structural promise all
  // four make. Returns the room's interior centre — the objective spot.
  // `objectiveRoom` gets a SECOND door on a side wall. A room with one door is
  // a choke a single guard seals by standing in it, and "every mechanism must
  // have a usable gap" (S16 8b) is a rule about floor plans too — the room
  // holding the thing you came for is the last place that should have exactly
  // one way in. Ordinary rooms keep their single door: they are scenery, and
  // nothing the contract needs is behind them.
  const room = (x0, y0, x1, y1, floor, objectiveRoom = false) => {
    for (let x = x0; x <= x1; x++) { set(x, y0, AT_WALL); set(x, y1, AT_WALL); }
    for (let y = y0; y <= y1; y++) { set(x0, y, AT_WALL); set(x1, y, AT_WALL); }
    for (let y = y0 + 1; y < y1; y++) for (let x = x0 + 1; x < x1; x++) set(x, y, floor);
    set(x0 + 1 + roll(rng, 0, Math.max(0, x1 - x0 - 2)), y1, AT_DOOR);
    if (objectiveRoom && y1 - y0 >= 2) {
      // On the side, so the two approaches are genuinely different bearings
      // rather than two holes in the same wall.
      const side = roll(rng, 0, 1) === 0 ? x0 : x1;
      set(side, y0 + 1 + roll(rng, 0, Math.max(0, y1 - y0 - 2)), AT_DOOR);
    }
    return { x: Math.trunc((x0 + x1) / 2), y: Math.trunc((y0 + y1) / 2) };
  };

  let objective, rounds = null;
  if (DRAWN[template]) {
    ({ objective, rounds } = layDrawn(cfg.plans[DRAWN[template]], rng, w, set));
  } else if (template === AREA_OFFICE) {
    // OFFICE / LAB: a corridor spine across the building with cellular rooms
    // opening off it. Sight lines are short and the danger is turning a corner
    // into someone, which is what a building full of rooms should feel like.
    const spineY = Math.trunc(h / 2);
    for (let x = 1; x < w - 1; x++) { set(x, spineY, AT_CORRIDOR); set(x, spineY + 1, AT_CORRIDOR); }
    const cellW = 5;
    for (let x0 = 2; x0 + cellW < w - 2; x0 += cellW) {
      room(x0, 2, x0 + cellW - 1, spineY - 1, AT_CORRIDOR);
    }
    // The objective room is the deepest one, off the far end of the spine.
    objective = room(w - 8, spineY + 2, w - 3, h - 3, AT_CORRIDOR, true);
    rounds = cfg.officeRounds.map(([x, y]) => ({ x, y }));
    // Cover along the spine — a long straight corridor with nothing in it is a
    // shooting gallery, and the guard ring crosses this floor. Placed on a
    // stride rather than by rolling positions: three random rolls produced as
    // few as three crates, some of them landing on cells that were not corridor
    // at all, so the plan that most needed cover had the least.
    for (let cx = 4; cx < w - 3; cx += 4) {
      const row = ((cx / 4) | 0) % 2 === 0 ? spineY : spineY + 1;
      if (at(cx, row) === AT_CORRIDOR) set(cx, row, AT_COVER);
    }
    // ...and a filing block inside a couple of the cellular rooms, so a room is
    // somewhere to hide rather than a box with one exit.
    for (let x0 = 3; x0 + 4 < w - 2; x0 += 10) {
      if (at(x0, 4) === AT_CORRIDOR) set(x0, 4, AT_COVER);
      if (at(x0 + 1, 4) === AT_CORRIDOR) set(x0 + 1, 4, AT_COVER);
    }
  } else if (template === AREA_INDUSTRIAL) {
    // INDUSTRIAL: an open yard wrapped around a plant block, with tank clusters
    // for cover. Long sight lines, and the cover is where you choose to put
    // yourself rather than handed to you in rows.
    objective = room(Math.trunc(w / 2) - 3, 2, Math.trunc(w / 2) + 3, 7, AT_CORRIDOR, true);
    const clusters = 4 + roll(rng, 0, 2);
    for (let i = 0; i < clusters; i++) {
      const cx = 2 + roll(rng, 0, w - 5), cy = 9 + roll(rng, 0, h - 12);
      // A cluster, not a lone crate: three cells in an L, so it blocks sight
      // from more than one bearing.
      for (const [dx, dy] of [[0, 0], [1, 0], [0, 1]]) {
        if (at(cx + dx, cy + dy) === AT_COURT) set(cx + dx, cy + dy, AT_COVER);
      }
    }
  } else if (template === AREA_TRANSIT) {
    // TRANSIT: parallel loading bays. Long container rows running north-south
    // with wide aisles between them — the crossings are the exposure, and which
    // aisle you commit to is the whole decision.
    const bays = 4;
    const step = Math.trunc((w - 4) / bays);
    for (let b = 0; b < bays; b++) {
      const x = 3 + b * step;
      for (let y = 3; y < h - 4; y++) {
        // Gaps in each row, so a bay is a route rather than a wall. Every 4
        // rather than every 5, for the same reason the racking loosened.
        if (y % 4 !== 0) set(x, y, AT_COVER);
        if (y % 4 !== 0 && x + 1 < w - 1) set(x + 1, y, AT_COVER);
      }
    }
    objective = room(2, 2, 8, 6, AT_CORRIDOR, true);
  } else {
    // WAREHOUSE: long racking aisles across the floor and a foreman's office in
    // a corner. The racking is what you break line of sight behind, and the
    // aisles are what a guard walks down.
    // Racking rows with FOUR gaps each, not two. The first cut put a gap every
    // 7 columns across rows every 3 — two openings per row, which turned the
    // floor into a funnel: every route through the building crossed the same
    // two columns, which is exactly where a patrolling guard is. The M5 gate
    // caught it as "the world is not alive" on two seeds. A warehouse should
    // break sight lines, not force a single path.
    for (let row = 4; row < h - 4; row += 4) {
      for (let x = 3; x < w - 3; x++) {
        if (x % 5 !== 0) set(x, row, AT_COVER);      // gaps to slip through
      }
    }
    objective = room(w - 9, 2, w - 3, 6, AT_CORRIDOR, true);
  }

  // The objective must never be a wall — a plan whose room degenerated would
  // otherwise leave a contract that cannot be completed anywhere in the world,
  // which is the 8a camera-on-the-objective defect in a different costume.
  if (at(objective.x, objective.y) === AT_WALL) set(objective.x, objective.y, AT_CORRIDOR);

  // Keep the entry strip clear: crates on the door line make the first two
  // moves of every infiltration a routing problem instead of a stealth one.
  for (let x = 1; x < w - 1; x++) {
    if (at(x, h - 2) === AT_COVER) set(x, h - 2, AT_COURT);
  }

  // THE CONNECTED FLOOR, flooded from the entry door. Passable is not the same
  // as reachable, and the difference is not academic: legalising guard
  // waypoints against "not a wall" alone moved office waypoints INSIDE sealed
  // cellular rooms, where a guard parks exactly as permanently as it does in a
  // wall. Computed once with the plan, so every reader gets the same answer.
  const open = new Uint8Array(w * h);
  const start = [];
  for (let x = 0; x < w; x++) if (at(x, h - 2) !== AT_WALL) start.push(x + (h - 2) * w);
  const queue = start.slice();
  for (const i of start) open[i] = 1;
  while (queue.length) {
    const i = queue.pop();
    const x = i % w, y = (i / w) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const j = ny * w + nx;
      if (open[j] || t[j] === AT_WALL) continue;
      open[j] = 1;
      queue.push(j);
    }
  }
  return { tiles: t, objective, open, rounds, drawn: template in DRAWN };
}

// A plan from its picture. The outer walls and the way in from the street are laid already.
function layDrawn({ rows, rounds }, rng, w, set) {
  const flip = roll(rng, 0, 1) === 1, sideOf = (x) => (flip ? w - 1 - x : x);
  const cells = rows.flatMap((row, i) => [...row].map((mark, x) => ({ mark, x: sideOf(x), y: i + 1 }))).filter((c) => c.x > 0 && c.x < w - 1);
  const chosen = new Map();
  for (const mark of [...new Set(cells.map((c) => c.mark))].sort()) {
    const same = cells.filter((c) => c.mark === mark);
    if (mark >= "1" && mark <= "9") chosen.set(mark, same[roll(rng, 0, same.length - 1)]);
    else if (mark >= "a" && mark <= "n") chosen.set(mark, roll(rng, 0, 1) === 1);
  }
  const TILE = { "#": AT_WALL, ".": AT_COURT, ",": AT_CORRIDOR, "*": AT_CORRIDOR, "+": AT_DOOR, o: AT_COVER };
  for (const c of cells) {
    const pick = chosen.get(c.mark);
    set(c.x, c.y, TILE[c.mark] ?? (typeof pick === "boolean" ? (pick ? AT_COVER : AT_COURT) : pick === c ? AT_DOOR : AT_WALL));
  }
  const goal = cells.find((c) => c.mark === "*");
  return { objective: { x: goal.x, y: goal.y }, rounds: rounds.map(([x, y]) => ({ x: sideOf(x), y })) };
}

export function areaTiles(worldSeed, siteId, cfg, template) {
  return buildAreaGrid(worldSeed, siteId, cfg, template).tiles;
}

// THE ONE ENTRY POINT every reader in the game uses. The template is derived
// here from the site, so no caller can pick a different one by accident — the
// grid, the objective and the doors always come from the same plan.
export function areaGridFor(state, siteId, cfg) {
  return buildAreaGrid(state.worldSeed, siteId, cfg, areaTemplateFor(state, siteId));
}

export function areaMapOf(state, area, cfg) {
  return { width: cfg.width | 0, height: cfg.height | 0,
    cells: areaGridFor(state, area.siteId, cfg).tiles };
}

// The objective (asset spot / vantage): the room the template placed.
export function areaObjective(worldSeed, siteId, cfg, template) {
  return buildAreaGrid(worldSeed, siteId, cfg, template).objective;
}

export function areaDoors(tiles, w, h) {
  const out = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) if (tiles[y * w + x] === AT_DOOR) out.push({ x, y });
  }
  return out;
}

// The ENTRY doors: the south-wall pair. Wing doors are interior — you leave
// a compound the way compounds are left, not through an office doorway.
export function areaEntryDoors(tiles, w, h) {
  return areaDoors(tiles, w, h).filter((d) => d.y === h - 1);
}

// Guard spawn cells and patrol waypoints: a loop around the yard, offset per
// guard so they do not clump.
export function guardRoute(worldSeed, siteId, cfg, guardIdx, grid = null) {
  const w = cfg.width | 0, h = cfg.height | 0;
  const rng = rngFor(worldSeed, siteId, 0x60a2 + guardIdx);
  const inset = 2 + roll(rng, 0, 2);
  // LEGALISE EVERY WAYPOINT AGAINST THE FLOOR PLAN. Two separate defects, both
  // introduced the moment there was more than one plan for the ring to be drawn
  // around (playtest 13, finding 6), and both of them cost pinned seeds:
  //
  //  1. A WAYPOINT INSIDE A WALL IS A PARKED GUARD. The route advances only when
  //     a guard REACHES its waypoint, so an unreachable one freezes that guard
  //     for the rest of the session — and a permanently parked guard watching a
  //     corridor is not a patrol, it is a wall with eyes. The office plan put
  //     25% of its waypoints inside the objective room's north wall.
  //
  //  2. A WAYPOINT ON THE OBJECTIVE IS THE 8a DEFECT, INDOORS. Merely snapping
  //     to the nearest floor cell moved office waypoints to Chebyshev 1 of the
  //     objective — and surveillance requires an UNSEEN hold there, so the
  //     contract became impossible at every office site in the world. This is
  //     exactly the camera-on-the-site bug that S16 8a was written about:
  //     fixtures go on the APPROACH, and the work itself stays possible.
  //
  // So a legal waypoint is one that is passable AND outside guard sight of the
  // objective. Searching outward from the nominal ring point keeps the patrol
  // shaped like a ring rather than scattering it.
  const sight = cfg.guardSightRadius | 0;
  const legal = (x, y) => {
    if (!(x > 0 && y > 0 && x < w - 1 && y < h - 1)) return false;
    // REACHABLE, not merely passable: a waypoint sealed inside a cellular room
    // parks a guard exactly as permanently as one inside a wall does.
    if (!grid.open[y * w + x]) return false;
    return Math.max(Math.abs(x - grid.objective.x), Math.abs(y - grid.objective.y)) > sight;
  };
  const snap = (p) => {
    if (!grid) return p;
    if (legal(p.x, p.y)) return p;
    for (let r = 1; r <= Math.max(w, h); r++) {
      for (const [dx, dy] of [[0, r], [0, -r], [r, 0], [-r, 0], [r, r], [-r, -r], [r, -r], [-r, r]]) {
        if (legal(p.x + dx, p.y + dy)) return { x: p.x + dx, y: p.y + dy };
      }
    }
    return p;   // nowhere legal at all: the plan is degenerate, and a test says so
  };
  // The ring is pinned to rows 8..h-6: the ENTRY strip (south) and the WING
  // DOORS (north) are both approaches, and a leg adjacent to either puts an
  // entrance inside sight unconditionally — the 8a camera-on-the-objective
  // defect, indoors, which is exactly how the first ring (rows 7 and h-3)
  // burned every entrant within thirty ticks of the door. Gaps are temporal
  // now: a crossing is safe when no guard is horizontally near your column.
  const pts = (grid?.rounds ?? [
    { x: inset, y: 8 }, { x: w - 1 - inset, y: 8 },
    { x: w - 1 - inset, y: h - 6 }, { x: inset, y: h - 6 },
  ]).map(snap);
  // Rotate the loop so guards start on different legs, evenly along a long one.
  const off = Math.trunc(guardIdx * pts.length / (cfg.guardsPerArea | 0)) % pts.length;
  return pts.slice(off).concat(pts.slice(0, off));
}

// ── State ──────────────────────────────────────────────────────────────────
export function areaFor(state, siteId, cfg) {
  let area = state.areas.find((a) => a.siteId === siteId);
  if (area) return area;
  // The plan, so guard starts land on legal ground for THIS floor plan.
  const grid = areaGridFor(state, siteId, cfg);
  area = {
    id: siteId, siteId,                 // never a count: it would say how many were opened before this one
    alarmStage: 0, alarmTicks: 0, suppressedUntil: 0,
    assetTaken: 0,
    guards: Array.from({ length: cfg.guardsPerArea | 0 }, (_, i) => {
      const start = guardRoute(state.worldSeed, siteId, cfg, i, grid)[0];
      return { id: i, x: start.x, y: start.y, wp: 1, facing: 0,
        cool: 0, alertTicks: 0, downedUntil: 0, targetX: -1, targetY: -1 };
    }),
    terminals: [(() => {
      const rng = rngFor(state.worldSeed, siteId, 0x7e12), w = cfg.width | 0, y = (cfg.height | 0) - 4;
      if (!grid.drawn) return { id: 0, x: 3 + roll(rng, 0, w - 7), y };
      // In a drawn plan it stands on free floor, never in a wall, a door or the furniture.
      const free = Array.from({ length: w - 6 }, (_, i) => 3 + i).filter((x) => [AT_COURT, AT_CORRIDOR].includes(grid.tiles[y * w + x]));
      return { id: 0, x: free[roll(rng, 0, free.length - 1)], y };
    })()],
    guests: [], guestsDue: 0, guestsUntil: 0, nextGuestAt: 0,       // who is there while it is open (guests.js)
  };
  state.areas.push(area);
  return area;
}

export function occupantsOf(state, areaId) {
  return state.agents.filter((a) => a.insideAreaId === areaId
    && (a.state === AGENT_ACTIVE || a.state === AGENT_DOWNED));
}

const passable = (tiles, w, h, x, y) =>
  x >= 0 && y >= 0 && x < w && y < h && tiles[y * w + x] !== AT_WALL;

// ── Commands ───────────────────────────────────────────────────────────────
// Whose compound he goes into from where he stands: two sites may lie side by side. The one where
// a job of his is done inside, then the nearest, then the lowest id. The view tells the page.
const SURVEILLANCE = 1, EXTRACTION = 2, STAGE_WORK = 2, STAGE_RETURN = 3;      // from contracts.js, which imports this file
export function compoundAt(state, agent) {
  const at = agentCell(agent);
  const wanted = state.contractPool
    .filter((c) => agent.contractIds.includes(c.id) && (c.kind === SURVEILLANCE || c.kind === EXTRACTION))
    .map((c) => jobOf(c, agent.firmId)).filter((job) => job && job.stage < STAGE_RETURN).map((job) => job.siteId);
  const cells = (s) => Math.abs(s.cellX - at.x) + Math.abs(s.cellY - at.y);
  return state.sites
    .filter((s) => Math.max(Math.abs(s.cellX - at.x), Math.abs(s.cellY - at.y)) <= 1)
    .sort((a, b) => wanted.includes(b.id) - wanted.includes(a.id) || cells(a) - cells(b) || a.id - b.id)[0] ?? null;
}

export function enterArea(state, agent, cfg) {
  if (!agent || agent.state !== AGENT_ACTIVE) return "agent_not_active";
  if (agent.insideAreaId >= 0) return "already_inside";
  if (agent.insideBuildingId >= 0) return "agent_inside_building";
  const site = compoundAt(state, agent);
  if (!site) return "no_site_here";
  const area = areaFor(state, site.id, cfg);
  const grid = areaGridFor(state, site.id, cfg), { tiles } = grid;
  if (isAsleep(state, area) && state.tick >= area.guestsUntil) seatGuests(state, area, grid, cfg);
  const door = areaEntryDoors(tiles, cfg.width | 0, cfg.height | 0)[0]
    ?? { x: Math.trunc(cfg.width / 2), y: (cfg.height | 0) - 1 };
  agent.insideAreaId = area.id;
  agent.areaCol = door.x; agent.areaRow = door.y; agent.areaCool = 0;
  agent.route = []; agent.routeIdx = 0;
  state.events.push({ type: "areaEntered", agentId: agent.id, firmId: agent.firmId,
    areaId: area.id, siteId: site.id });
  return null;
}

export function exitArea(state, agent, cfg) {
  if (!agent || agent.insideAreaId < 0) return "not_in_area";
  const area = state.areas.find((a) => a.id === agent.insideAreaId);
  const tiles = areaGridFor(state, area.siteId, cfg).tiles;
  const doors = areaEntryDoors(tiles, cfg.width | 0, cfg.height | 0);
  const atDoor = doors.some((d) =>
    Math.max(Math.abs(d.x - agent.areaCol), Math.abs(d.y - agent.areaRow)) <= 1);
  if (!atDoor && agent.state !== AGENT_DOWNED) return "not_at_door";
  const site = state.sites.find((s) => s.id === area.siteId);
  agent.insideAreaId = -1;
  agent.x = site.cellX * 256 + 128;
  agent.y = site.cellY * 256 + 128;
  agent.route = []; agent.routeIdx = 0;
  state.events.push({ type: "areaExited", agentId: agent.id, firmId: agent.firmId,
    areaId: area.id, siteId: area.siteId, carrying: agent.carryKind | 0 });
  return null;
}

export function orderAreaMove(state, agent, cfg, cellX, cellY) {
  const area = state.areas.find((a) => a.id === agent.insideAreaId);
  if (!area) return "not_in_area";
  const map = areaMapOf(state, area, cfg);
  if ((cellX | 0) === agent.areaCol && (cellY | 0) === agent.areaRow) {
    // A move to your own cell is a STOP — freezing in place is a real stealth
    // action, not a routing failure.
    agent.route = []; agent.routeIdx = 0;
    return null;
  }
  const path = findPath(map, agent.areaCol, agent.areaRow, cellX | 0, cellY | 0);
  if (!path.length) return "no_route";
  agent.route = path;
  agent.routeIdx = 0;
  return null;
}

// Bloodless takedown (D6/D64): from the flank or behind, range 1 Chebyshev.
// Guards go DOWN for a window; a rival AGENT goes down and is DUMPED at the
// street door — "left for the guards" is literal (the street arrest machine
// takes over), and that is what sabotage means.
// Whom he could take down where he stands. The view tells the page the same.
export function takedownReach(state, area, agent, cfg) {
  const near = (x, y) =>
    Math.max(Math.abs(x - agent.areaCol), Math.abs(y - agent.areaRow)) <= (cfg.takedownRange | 0);
  return {
    guards: area.guards.filter((g) => (g.downedUntil | 0) <= state.tick && near(g.x, g.y) && !guardFacing(g, agent)),
    rivals: occupantsOf(state, area.id).filter((o) => o.id !== agent.id && o.firmId !== agent.firmId
      && o.state === AGENT_ACTIVE && near(o.areaCol, o.areaRow)),
  };
}

// `order` names the guard or the rival (Q134). Without a name it takes the only one there is,
// and does not choose between two.
export function takedown(state, agent, cfg, combatCfg, order = {}) {
  if (!agent || agent.insideAreaId < 0) return "not_in_area";
  if (agent.state !== AGENT_ACTIVE) return "agent_not_active";
  const area = state.areas.find((a) => a.id === agent.insideAreaId);
  const named = order.guardId !== undefined || order.targetAgentId !== undefined;
  const reach = takedownReach(state, area, agent, cfg);
  const guards = reach.guards.filter((g) => !named || g.id === order.guardId);
  const rivals = reach.rivals.filter((o) => !named || o.id === order.targetAgentId);
  if (guards.length + rivals.length > 1) return "which_target";
  const [guard] = guards, [rival] = rivals;
  if (guard) {
    guard.downedUntil = state.tick + (cfg.guardDownTicks | 0);
    guard.alertTicks = 0;
    state.events.push({ type: "guardDowned", areaId: area.id, guardId: guard.id,
      byAgentId: agent.id, byFirmId: agent.firmId });
    return null;
  }
  if (rival) {
    const fell = { x: rival.areaCol, y: rival.areaRow };
    downAgent(state, rival, state.rules.detection);
    exitArea(state, rival, cfg);   // dumped at the door for the street to find
    alarmedByFall(state, area, areaMapOf(state, area, cfg), fell, occupantsOf(state, area.id), cfg);
    bumpAlarm(state, area, cfg, { firmId: agent.firmId });
    state.events.push({ type: "agentDumped", areaId: area.id,
      agentId: rival.id, firmId: rival.firmId, byFirmId: agent.firmId });
    return null;
  }
  return "no_target";
}

function guardFacing(guard, agent) {
  // Flank rule: a guard "faces" the attacker when the attacker sits in the
  // half-plane the guard walks toward. facing: 0 E, 1 N, 2 W, 3 S.
  const dx = agent.areaCol - guard.x, dy = agent.areaRow - guard.y;
  return (guard.facing === 0 && dx > 0) || (guard.facing === 2 && dx < 0)
    || (guard.facing === 1 && dy < 0) || (guard.facing === 3 && dy > 0);
}

export function hackTerminal(state, agent, cfg) {
  if (!agent || agent.insideAreaId < 0) return "not_in_area";
  const area = state.areas.find((a) => a.id === agent.insideAreaId);
  const term = area.terminals.find((t) =>
    Math.max(Math.abs(t.x - agent.areaCol), Math.abs(t.y - agent.areaRow)) <= 1);
  if (!term) return "no_terminal_here";
  area.suppressedUntil = state.tick + (cfg.terminalSuppressTicks | 0);
  area.alarmStage = 0; area.alarmTicks = 0;
  for (const g of area.guards) g.alertTicks = 0;
  state.events.push({ type: "areaSuppressed", areaId: area.id, agentId: agent.id,
    firmId: agent.firmId, until: area.suppressedUntil });
  return null;
}

// Why the stunner does not reach this guest, or null. It reaches nobody else in a compound (D76).
export function guestRefusal(state, area, agent, guest, cfg, combatCfg) {
  const map = areaMapOf(state, area, cfg);
  return lineRefusal(map, { x: agent.areaCol, y: agent.areaRow }, guest, combatCfg.items.disruptor);
}

// D104: it stops him for a while. Nobody is hurt, and nobody is put down: then he goes on running.
export function stunGuest(state, agent, slot, guestId, cfg, combatCfg) {
  const area = state.areas.find((a) => a.id === agent.insideAreaId), guest = area?.guests.find((g) => g.id === guestId);
  if (!area) return "not_in_area";
  if (slot !== ITEM_DISRUPTOR) return "agent_inside_area";
  const refusal = readyRefusal(state, agent, slot, combatCfg) ?? (guest ? guestRefusal(state, area, agent, guest, cfg, combatCfg) : "no_target");
  if (refusal) return refusal;
  emptyCharge(state, agent, combatCfg);
  guest.stunnedUntil = (state.tick + combatCfg.items.disruptor.stunTicks) | 0;
  state.events.push({ type: "guestStunned", areaId: area.id, guestId, agentId: agent.id, firmIds: firmsIn(occupantsOf(state, area.id)) });
  return null;
}

// `whom`: who is told, the Firm whose doing it was, or everybody who is there.
function bumpAlarm(state, area, cfg, whom) {
  if (area.suppressedUntil > state.tick) return;
  if (area.alarmStage < (cfg.alarmMaxStage | 0)) {
    area.alarmStage += 1;
    // The wire drops firm-less events, and an alarm nobody is told about is the invisible difficulty D45 forbids.
    state.events.push({ type: "areaAlarm", areaId: area.id,
      stage: area.alarmStage, ...whom });
  }
  area.alarmTicks = 0;
}

// ── The per-tick step ──────────────────────────────────────────────────────
// Occupied areas only: an empty compound holds its breath (cheap AND
// deterministic — occupancy is itself deterministic).
const isAsleep = (state, area) => !occupantsOf(state, area.id).length && area.alarmStage === 0
  && area.guards.every((g) => g.alertTicks === 0) && !isUneasy(state, area);

export function stepAreas(state, cfg, detCfg) {
  for (const area of state.areas) {
    const occupants = occupantsOf(state, area.id);
    // An ALERTED compound keeps breathing while empty: bailing out and
    // letting the alarm cool is the recovery the design promises, and a
    // frozen alarm would greet the returning agent exactly as it left them.
    if (isAsleep(state, area)) {
      if (state.tick >= area.guestsUntil) forgetGuests(area);
      continue;
    }
    // One grid build per area per tick, shared by movement, perception and the
    // patrol route — three readers that must agree about where the walls are.
    const grid = areaGridFor(state, area.siteId, cfg);
    const map = { width: cfg.width | 0, height: cfg.height | 0, cells: grid.tiles };
    stepOccupants(state, area, map, occupants, cfg, grid);
    // Before the guards look, so that whoever he stands among is there when they do.
    for (let out = stepGuests(state, area, grid, occupants, cfg, (a) => isAtWork(state, area, a, grid)); out > 0; out--) bumpAlarm(state, area, cfg, { by: "guest", firmIds: firmsIn(occupants) });
    stepGuards(state, area, map, occupants, cfg, detCfg, grid);
    // Alarm decay while nobody is alert.
    if (area.alarmStage > 0 && area.guards.every((g) => g.alertTicks === 0)) {
      area.alarmTicks += 1;
      if (area.alarmTicks >= (cfg.alarmStageTicks | 0)) {
        area.alarmStage -= 1; area.alarmTicks = 0;
      }
    }
  }
}

// Hands at work on the objective (D104): he takes the goods this tick, or watches the place for a job.
function isAtWork(state, area, agent, { objective }) {
  if (state.events.some((e) => e.type === "areaAssetTaken" && e.agentId === agent.id)) return true;
  return Math.max(Math.abs(agent.areaCol - objective.x), Math.abs(agent.areaRow - objective.y)) <= 1
    && state.contractPool.some((c) => c.kind === SURVEILLANCE && agent.contractIds.includes(c.id)
      && ((job) => job?.stage === STAGE_WORK && job.siteId === area.siteId)(jobOf(c, agent.firmId)));
}

// What an empty compound does in `ticks`, in one step (S10).
export function settleAreas(state, cfg, ticks) {
  for (const area of state.areas) {
    for (const g of area.guards) g.alertTicks = 0;
    forgetGuests(area);
    if (area.alarmStage === 0) continue;
    const calm = area.alarmTicks + ticks;
    area.alarmStage = Math.max(0, area.alarmStage - Math.trunc(calm / cfg.alarmStageTicks));
    area.alarmTicks = area.alarmStage > 0 ? calm % cfg.alarmStageTicks : 0;
  }
}

const STANCE_STEP = [7, 5, 3];   // sneak, move, hurry: ticks per cell inside

function stepOccupants(state, area, map, occupants, cfg, grid) {
  for (const a of occupants) {
    if (a.state !== AGENT_ACTIVE || state.tick < a.standUntil) continue;
    const route = a.route ?? [];
    if (!route.length || a.routeIdx >= route.length) continue;
    a.areaCool = (a.areaCool | 0) + 1;
    const stepTicks = STANCE_STEP[a.stance] ?? 5;
    if (a.areaCool < stepTicks) continue;
    a.areaCool = 0;
    const next = route[a.routeIdx];
    if (!passable(map.cells, map.width, map.height, next.x, next.y)) {
      a.route = []; a.routeIdx = 0; continue;
    }
    a.areaCol = next.x; a.areaRow = next.y;
    a.routeIdx += 1;
    // Extraction pickup: stepping onto the objective takes the asset.
    // S16 8f, indoors: at a SECURED facility the asset itself is behind
    // access control — the door stays open (surveillance needs no badge; a
    // saboteur-rival needs none) but the goods do not move without the
    // tier's credential. Same single rule the street work obeyed.
    const site = state.sites.find((x) => x.id === area.siteId);
    const need = site?.securityTier | 0;
    const obj = grid.objective;
    if (!area.assetTaken && a.areaCol === obj.x && a.areaRow === obj.y
      && (need <= 0 || hasCredential(state, a.id, need)) && !handsFull(state, a) && !onlyWatches(state, a, area.siteId)) {
      putDown(state, a);
      area.assetTaken = 1;
      a.carryKind = CARRY_AREA_ASSET;
      a.carryRef = area.siteId;
      state.events.push({ type: "areaAssetTaken", areaId: area.id,
        agentId: a.id, firmId: a.firmId, siteId: area.siteId });
    }
  }
}

function stepGuards(state, area, map, occupants, cfg, detCfg, grid) {
  const pct = sightPctAt(state.tick, state.rules?.season?.dayNight);
  const alarmPct = area.alarmStage > 0 ? (cfg.alarmSightBonusPct | 0) : 100;
  let sight = Math.trunc(((cfg.guardSightRadius | 0) * pct) / 100);
  sight = Math.max(1, Math.trunc((sight * alarmPct) / 100));
  const speed = area.alarmStage > 0
    ? Math.max(4, Math.trunc(((cfg.guardSpeed | 0) * 100) / (cfg.guardAlertSpeedPct | 0)))
    : (cfg.guardSpeed | 0);

  // Perception first, ladder second: each guard picks its nearest visible
  // occupant for alert/convergence, but the DETECTION LADDER runs once per
  // occupant — four guards staring at you is one sighting, not four clocks.
  const seenIds = new Set();
  for (const g of area.guards) {
    if ((g.downedUntil | 0) > state.tick) continue;

    // Perception: nearest visible ACTIVE occupant. Cover-adjacent occupants
    // are harder to see: crates shave a cell of range, like street cover.
    let seen = null, seenD = Infinity;
    for (const a of occupants) {
      if (a.state !== AGENT_ACTIVE) continue;
      const d = Math.max(Math.abs(a.areaCol - g.x), Math.abs(a.areaRow - g.y));
      const behindCover = map.cells[a.areaRow * map.width + a.areaCol] === AT_COVER;
      const r = behindCover ? sight - 2 : sight - (a.stance === 0 ? 1 : 0);
      if (d <= Math.max(1, r)
        && hasLineOfSight(map, g.x, g.y, a.areaCol, a.areaRow)
        && d < seenD) { seen = a; seenD = d; }
    }
    if (seen) {
      g.alertTicks = (g.alertTicks | 0) + 1;
      g.targetX = seen.areaCol; g.targetY = seen.areaRow;
      seenIds.add(seen.id);
    } else if (g.alertTicks > 0) {
      g.alertTicks = 0;
    }

    // Movement: converge on the last seen spot when alert, else walk the
    // loop. A converging guard STOPS a cell short — standing on the agent's
    // square would keep it at distance 0 forever, which no cover or darkness
    // can beat, and four guards on one cell read as a rendering bug anyway.
    g.cool = (g.cool | 0) + 1;
    if (g.cool < speed) continue;
    g.cool = 0;
    let target;
    if (g.alertTicks > 0 && g.targetX >= 0) {
      target = { x: g.targetX, y: g.targetY };
      if (Math.max(Math.abs(g.x - target.x), Math.abs(g.y - target.y)) <= 1) continue;
    } else {
      const route = guardRoute(state.worldSeed, area.siteId, cfg, g.id, grid);
      const wp = route[g.wp % route.length];
      if (g.x === wp.x && g.y === wp.y) g.wp = (g.wp + 1) % route.length;
      target = route[g.wp % route.length];
    }
    const step = findPath(map, g.x, g.y, target.x, target.y)[0];
    if (step) {
      g.facing = step.x > g.x ? 0 : step.x < g.x ? 2 : step.y < g.y ? 1 : 3;
      g.x = step.x; g.y = step.y;
    }
  }

  // The ladder, once per occupant, on the street's own thresholds. Decay runs
  // with heat 0: a compound has no checkpoints, and gating the indoor cooldown
  // on street heat would deadlock surveillance forever after a single burn.
  for (const a of occupants) {
    if (a.state !== AGENT_ACTIVE) continue;
    if (seenIds.has(a.id)) {
      // Among guests a guard needs longer to be sure of him (D104).
      if (!a.inSight || state.tick % cfg.guests.companySlows === 0 || !isAmongGuests(state, area, a, cfg, map)) countSight(a, 1);
      if (a.detection === DET_UNSEEN) {
        a.detection = DET_NOTICED; a.detectTimer = 0;
        state.events.push({ type: "agentNoticed", agentId: a.id, firmId: a.firmId });
      } else if (a.detection === DET_NOTICED && a.detectTimer >= detCfg.burnTicks) {
        const site = state.sites.find((s) => s.id === area.siteId);
        burnAgent(state, a, detCfg, site?.districtId ?? -1);
        bumpAlarm(state, area, cfg, { firmId: a.firmId });
      }
    } else {
      decayDetection(state, a, detCfg, 0);
    }
  }
}
