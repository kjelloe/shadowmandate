// test/floor_plans.test.js — floor plans of their own for the office, the club and the restaurant (IN-6; S17, S16, specs/13, D101).

import { test } from "node:test";
import assert from "node:assert/strict";
import { apply } from "../engine/reducer.js";
import { CMD_ADVANCE_TICK } from "../engine/commands.js";
import { stepAiFirms } from "../engine/ai_firms.js";
import { createHq } from "../engine/hq.js";
import { KIND_EXTRACTION, KIND_SURVEILLANCE } from "../engine/contracts.js";
import { mirrorState } from "../engine/mirror.js";
import { buildView } from "../engine/view.js";
import { TRAITS, placesOf } from "../engine/places.js";
import { generateCity } from "../engine/citygen.js";
import {
  AREA_CLUB, AREA_OPEN_OFFICE, AREA_RESTAURANT, AT_CORRIDOR, AT_COURT, AT_COVER, AT_DOOR, AT_WALL, TEMPLATE_COUNT, areaEntryDoors, areaTemplateFor, buildAreaGrid, enterArea, guardRoute,
} from "../engine/areas.js";
import { interiorPlan, KITS, kitsOf } from "../client/js/interior.js";
import { TRAIT_STYLES } from "../client/js/terrain3d.js";
import { compoundOf, openings } from "../debugging/area_gaps_lib.mjs";
import { hostedServer } from "./live_server.js";
import { makeWorld, placeAgent, RULES } from "./helpers.js";

const CFG = RULES.areas, W = CFG.width, H = CFG.height, SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const OWN = { office: AREA_OPEN_OFFICE, club: AREA_CLUB, restaurant: AREA_RESTAURANT };
// A site type and a district in which such a place may lie.
const LIES_AT = { office: { place: "office", type: 1, trait: 0 }, club: { place: "club", type: 3, trait: 2 }, restaurant: { place: "restaurant", type: 1, trait: 1 } };
const SEEDS = Array.from({ length: 60 }, (_, i) => 1000 + 37 * i);
const DRAWN = Object.entries(OWN).flatMap(([place, template]) => SEEDS.map((seed, i) => {
  const grid = buildAreaGrid(seed, i % 14, CFG, template), at = (x, y) => (x < 0 || y < 0 || x >= W || y >= H ? AT_WALL : grid.tiles[y * W + x]);
  return { name: `${place}, seed ${seed}`, place, seed, siteId: i % 14, ...grid, at };
}));
// Floor that hangs together without going through a door: the room of a cell, and what is at its edge.
function roomAt({ at }, x0, y0) {
  const cells = [[x0, y0]], met = new Set([`${x0},${y0}`]), doors = [];
  for (const [x, y] of cells) for (const [dx, dy] of SIDES) {
    const [a, b] = [x + dx, y + dy], key = `${a},${b}`;
    if (at(a, b) === AT_DOOR) doors.push({ x: a, y: b, side: `${dx},${dy}` });
    if (met.has(key) || [AT_WALL, AT_DOOR].includes(at(a, b))) continue;
    met.add(key); cells.push([a, b]);
  }
  return { cells, doors, has: (x, y) => met.has(`${x},${y}`) };
}

test("an office, a club and a restaurant have their own plan in every city, and nothing else has", () => {
  const met = {};
  for (let i = 0; i < 60; i++) {
    const { sites, districts } = generateCity(1000 + i, 64, RULES.citygen), places = placesOf(sites, districts.map((d) => d.trait));
    for (const { id } of sites) {
      const template = areaTemplateFor({ sites, districts }, id), place = places.get(id);
      assert.equal(template, OWN[place] ?? template, place);
      if (!OWN[place]) assert.ok(template < AREA_OPEN_OFFICE, `${place} has plan ${template}`);
      met[place] = (met[place] ?? 0) + 1;
    }
  }
  for (const place of Object.keys(OWN)) assert.ok(met[place] >= 10, `${place}: ${met[place]}`);
  assert.equal(TEMPLATE_COUNT, 4 + Object.keys(OWN).length);
});

test("the page and the engine mean the same house: one table, the same order of districts, and in a mirrored world too", () => {
  assert.deepEqual(TRAITS, TRAIT_STYLES);
  assert.equal(kitsOf, placesOf);
  for (const seed of [1000, 1411, 4711, 90210]) {
    const s = makeWorld({ seed }), m = mirrorState(s), traits = s.districts.map((d) => d.trait);
    assert.deepEqual([...placesOf(m.sites, m.districts.map((d) => d.trait))], [...placesOf(s.sites, traits)]);
    for (const { id } of s.sites) assert.equal(areaTemplateFor(m, id), areaTemplateFor(s, id));
    // What a seat is sent of the sites is enough for the page to find the plan's place.
    assert.deepEqual([...kitsOf(JSON.parse(JSON.stringify(buildView(s, 0, RULES.detection).sites)), traits)], [...placesOf(s.sites, traits)]);
  }
});

test("every door of a drawn plan leads from one room into another, and no floor is shut off", () => {
  for (const c of DRAWN) {
    assert.equal(areaEntryDoors(c.tiles, W, H).length, 2, c.name);
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      if (c.at(x, y) !== AT_WALL) assert.ok(c.open[y * W + x], `${c.name}: ${x}, ${y} is shut off`);
      if (c.at(x, y) !== AT_DOOR) continue;
      const ways = SIDES.filter(([dx, dy]) => c.at(x + dx, y + dy) !== AT_WALL);
      assert.ok(ways.length === 2 && ways[0][0] === -ways[1][0] && ways[0][1] === -ways[1][1], `${c.name}: the door at ${x}, ${y} leads nowhere`);
    }
    for (let x = 1; x < W - 1; x++) assert.equal(c.at(x, H - 2), AT_COURT, `${c.name}: something stands inside the way in`);
  }
});

test("the objective's room has two doors that look different ways, and cover lies on the way to it", () => {
  for (const c of DRAWN) {
    const room = roomAt(c, c.objective.x, c.objective.y);
    assert.equal(c.at(c.objective.x, c.objective.y), AT_CORRIDOR);
    assert.ok(new Set(room.doors.map((d) => d.side)).size >= 2, `${c.name}: ${JSON.stringify(room.doors)}`);
    assert.ok(room.cells.length >= 9 && room.cells.length <= 24, c.name);
    assert.ok([...c.tiles].filter((t) => t === AT_COVER).length >= 20, c.name);
  }
});

test("a guard's round is legal in every drawn plan, and stays out of sneak sight of the way in", () => {
  const sight = CFG.guardSightRadius;
  for (const c of DRAWN) for (let g = 0; g < CFG.guardsPerArea; g++) {
    const route = guardRoute(c.seed, c.siteId, CFG, g, c);
    assert.ok(new Set(route.map((p) => `${p.x},${p.y}`)).size >= 4, `${c.name}: he goes nowhere`);
    for (const p of route) {
      assert.ok(c.open[p.y * W + p.x] && c.at(p.x, p.y) !== AT_WALL, c.name);
      assert.ok(Math.max(Math.abs(p.x - c.objective.x), Math.abs(p.y - c.objective.y)) > sight, `${c.name}: he watches the work from ${p.x}, ${p.y}`);
      for (const d of areaEntryDoors(c.tiles, W, H)) assert.ok(Math.max(Math.abs(p.x - d.x), Math.abs(p.y - d.y)) > sight - 1, `${c.name}: he watches the door`);
    }
  }
});

test("each is recognised by its rooms: a corridor with offices, one large floor, a kitchen between the tables and the till", () => {
  for (const c of DRAWN) {
    const hall = roomAt(c, 11, H - 2), goal = roomAt(c, c.objective.x, c.objective.y), rooms = [];
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) if (![AT_WALL, AT_DOOR].includes(c.at(x, y)) && ![hall, goal, ...rooms].some((r) => r.has(x, y))) rooms.push(roomAt(c, x, y));
    const nextTo = (a, b) => a.doors.some((d) => b.doors.some((o) => o.x === d.x && o.y === d.y));
    if (c.place === "office") {
      assert.equal(rooms.length, 3, c.name);
      const corridor = Array.from({ length: W - 2 }, (_, x) => c.at(x + 1, 6));
      assert.ok(corridor.every((t) => t === AT_CORRIDOR), c.name);
      for (const room of [goal, ...rooms]) assert.ok(room.doors.some((d) => d.y === 5), `${c.name}: an office without a door to the corridor`);
    } else if (c.place === "club") {
      const mid = c.objective.x < W / 2 ? 11 : 5;
      for (let y = 5; y < 11; y++) for (let x = mid; x < mid + 8; x++) assert.equal(c.at(x, y), AT_COURT, `${c.name}: something stands on the dance floor`);
      assert.equal(rooms.length, 2, c.name);
    } else {
      const kitchen = rooms.sort((a, b) => b.cells.length - a.cells.length)[0];
      assert.ok(rooms.length === 2 && kitchen.cells.length >= 35 && nextTo(kitchen, hall) && nextTo(kitchen, goal) && nextTo(kitchen, rooms[1]) && nextTo(goal, hall), c.name);
    }
  }
});

test("the dice of a site lay the house either way round, choose its doors and what stands in it", () => {
  for (const place of Object.keys(OWN)) {
    const all = DRAWN.filter((c) => c.place === place), left = all.filter((c) => c.objective.x < W / 2).length;
    assert.ok(left > 15 && left < 45, `${place}: ${left} of 60`);
    assert.ok(new Set(all.map((c) => [...c.tiles].slice(0, W * (H - 1)).join(""))).size > 30, place);
  }
});

test("the terminal stands on free floor in a drawn plan, and somebody can stand beside it", () => {
  for (const [place, at] of Object.entries(LIES_AT)) for (const [i, seed] of SEEDS.entries()) {
    const { area, grid } = compoundOf(at, seed, i % 9), [t] = area.terminals;
    assert.ok([AT_COURT, AT_CORRIDOR].includes(grid.tiles[t.y * W + t.x]) && grid.open[t.y * W + t.x], `${place}, ${seed}`);
  }
});

test("in every drawn plan one gets in, to the objective and out again unseen, whenever one starts, and can watch it unseen", () => {
  for (const [place, at] of Object.entries(LIES_AT)) {
    for (const [nth, seed] of SEEDS.slice(0, 6).entries()) {
      const o = openings(compoundOf(at, seed, nth), { ticks: 4000, starts: 6 });
      for (const w of o.ways) assert.ok(w.t2 >= 0 && w.t2 - w.t0 < 1800, `${place}, ${seed}: from tick ${w.t0} there is no way (${JSON.stringify(w)})`);
      assert.equal(Math.min(...o.watched), 0, `${place}, ${seed}: every place to watch from is seen`);
      assert.ok(o.stood < 2 * CFG.guardSpeed, `${place}, ${seed}: a guard stood for ${o.stood} ticks`);
    }
  }
});

// One AI man with one job inside; the street is empty.
function job(place, kind, dice) {
  const s = makeWorld({ seed: 4711 }), { type, trait } = LIES_AT[place], home = s.sites[dice % s.sites.length], site = { ...home, type, securityTier: 0 };
  s.worldSeed = 1000 + 37 * dice; s.rng.a = dice;
  s.districts[site.districtId].trait = trait;
  s.sites = s.sites.map((x) => (x.id === site.id ? site : { ...x, cellX: -99, cellY: -99 }));
  if (placesOf(s.sites, s.districts.map((d) => d.trait)).get(site.id) !== place) return null;
  Object.assign(s, { patrols: [], cameras: [], beams: [], civilians: [], offers: [], rules: { ...RULES, contracts: { ...RULES.contracts, poolPerSlot: 0 } } });
  const agent = placeAgent(s, { cellX: site.cellX, cellY: site.cellY, stance: 0 }), hq = createHq(s.nextHqId++, 0, site.cellX, site.cellY);
  agent.contractIds = [1]; s.hqs.push(hq);
  Object.assign(s.firms[0], { isAi: 1, aiPersonality: dice % 3, hqId: hq.id });
  s.contractPool = [{ id: 1, kind, tier: 1, districtId: site.districtId, siteId: site.id, siteIdB: -1, reward: 100, expiresTick: 0, reservedBy: 0, acceptedBy: 0, stage: 2, stageTicks: 0,
    graceTicks: 0, burnsTaken: 0, legsDone: 0, breachTicks: 0, timesTaken: 0, contested: 0, runs: [], contestedBy: [] }];
  s.nextContractId = 2;
  return s;
}
test("an AI Firm does both kinds of job that lie inside, in every drawn plan, and is refused nothing", () => {
  for (const place of Object.keys(OWN)) for (const [kind, done] of [[KIND_SURVEILLANCE, "contractCompleted"], [KIND_EXTRACTION, "assetExtracted"]]) {
    let tried = 0, managed = 0;
    for (let dice = 1; tried < 5; dice++) {
      assert.ok(dice < 200, `${place} lies nowhere`);
      let s = job(place, kind, dice), over = !s;
      if (!s) continue;
      tried++;
      for (let t = 0; t < 12000 && !over; t++) {
        const ai = stepAiFirms(s, s.rules, apply); s = apply(ai.state, { type: CMD_ADVANCE_TICK });
        for (const e of [...ai.events, ...s.events]) {
          assert.notEqual(e.type, "rejected", `${place}: ${JSON.stringify(e)}`);
          if (e.type === done) { managed++; over = true; }
          if (["contractAbandoned", "contractFailed"].includes(e.type)) over = true;
        }
      }
    }
    assert.ok(managed >= 3, `${place}, ${done}: ${managed} of ${tried}`);
  }
});

test("a seat is sent the plan of the compound it stands in, and of no other", () => {
  const s = [...Array(20).keys()].map((dice) => job("club", KIND_EXTRACTION, dice)).find(Boolean), before = buildView(s, 0, RULES.detection);
  assert.deepEqual(before.areas, []);
  assert.ok(!JSON.stringify(before).includes('"rounds"'));
  assert.equal(enterArea(s, s.agents[0], CFG), null);
  const inside = buildView(s, 0, RULES.detection), [area] = inside.areas;
  assert.equal(area.template, AREA_CLUB);
  assert.deepEqual(area.tiles, [...buildAreaGrid(s.worldSeed, area.siteId, CFG, AREA_CLUB).tiles]);
  // Where the guards will walk is learned by watching them (D45).
  assert.ok(!/rounds|"wp"/.test(JSON.stringify(inside)));
  assert.deepEqual(buildView(s, 5, RULES.detection).areas, []);
});

// ── What the page makes of it ──────────────────────────────────────────────

test("the kitchen has its own floor, and the pass opens on it; the bar has its counter before it and the dance floor its middle", () => {
  for (const c of DRAWN) {
    const plan = interiorPlan({ tiles: [...c.tiles], width: W, height: H, siteId: c.siteId, objective: c.objective }, KITS[c.place]), zone = (x, y) => plan.zones[y * W + x];
    if (c.place === "restaurant") {
      const pass = plan.niches.find((n) => n.kind === "pass");
      assert.ok(pass.long >= 5 && pass.side === 0, c.name);
      for (let i = 0; i < pass.long; i++) assert.deepEqual([zone(pass.x + i, pass.y - 1), zone(pass.x + i, pass.y + 1)], ["back", "hall"], c.name);
      for (const b of plan.blocks) assert.ok((b.zone === "back") === ["range", "prep"].includes(b.kind), `${c.name}: ${b.kind} in ${b.zone}`);
    } else assert.ok(!plan.zones.includes("back"), c.name);
    if (c.place === "club") {
      const bar = plan.niches.find((n) => n.kind === "bar" && n.y === 0 && plan.blocks.some((b) => b.kind === "counter" && b.x > n.x && b.x < n.x + n.long && b.z < 3.1)), [dance] = plan.opens;
      assert.equal(bar?.long, 5, c.name);
      assert.deepEqual([dance.kind, dance.x1 - dance.x0, dance.y1 - dance.y0, dance.y0], ["dance", 8, 6, 5], c.name);
    }
  }
});

test("the server hands out the table of places and nothing else of the engine", async (t) => {
  const server = await hostedServer(t);
  const status = async (path) => { const r = await fetch(`http://127.0.0.1:${server.port}${path}`); await r.arrayBuffer(); return r.status; };
  assert.equal(await status("/engine/places.js"), 200);
  for (const path of ["/engine/areas.js", "/engine/", "/engine/places.js/../areas.js", "/engine/%2e%2e/data/areas.json", "/data/areas.json", "/server/index.js", "/engine//places.js/"]) assert.equal(await status(path), 404, path);
});
