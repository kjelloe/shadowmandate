// test/guests.test.js — guests who react (IN-8, D104; S17, S03, S04, S16): hours, what a guest notices and what he does, the stunner, the cover.

import { test } from "node:test";
import assert from "node:assert/strict";
import { apply, copyState } from "../engine/reducer.js";
import { CMD_ADVANCE_TICK, CMD_DRAW, CMD_ENTER_AREA, CMD_EXIT_AREA, CMD_HOLSTER, CMD_TAKEDOWN, CMD_USE_ITEM, validate } from "../engine/commands.js";
import { AT_COVER, AT_WALL, areaFor, areaGridFor, areaTemplateFor, settleAreas } from "../engine/areas.js";
import { guestFloor, isAmongGuests, openSites } from "../engine/guests.js";
import { hasLineOfSight } from "../engine/detection.js";
import { findPath } from "../engine/pathfind.js";
import { lightPhase } from "../engine/season.js";
import { placesOf } from "../engine/places.js";
import { stepAiFirms } from "../engine/ai_firms.js";
import { createHq } from "../engine/hq.js";
import { KIND_SURVEILLANCE } from "../engine/contracts.js";
import { buildView } from "../engine/view.js";
import { mirrorState } from "../engine/mirror.js";
import { admitCommand } from "../server/admit.js";
import { relevantTo } from "../server/world.js";
import { DECIDES_NOW, makeWorld, placeAgent, tickCollecting, RULES } from "./helpers.js";

const CFG = RULES.areas, G = CFG.guests, W = CFG.width, H = CFG.height, PLACES = Object.keys(G.hours);
const { dayTicks, nightTicks } = RULES.season.dayNight;
const NOON = Math.trunc(dayTicks / 4), LATE = Math.trunc(dayTicks * 0.75), EVENING = dayTicks + Math.trunc(nightTicks / 4), SMALL_HOURS = dayTicks + Math.trunc(nightTicks * 0.75);
const OPEN_AT = { shop: NOON, bank: NOON, clinic: NOON, club: EVENING, restaurant: LATE, metro: NOON }, SHUT_AT = { shop: EVENING, bank: EVENING, clinic: EVENING, club: NOON, restaurant: NOON };
const cheb = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
const tick = (s) => apply(s, { type: CMD_ADVANCE_TICK });

// A city with such a place, and somebody in front of it.
const met = new Map();
function cityWith(place) {
  for (let seed = 1000; !met.has(place); seed++) {
    const s = makeWorld({ seed }), at = placesOf(s.sites, s.districts.map((d) => d.trait)), site = s.sites.find((x) => at.get(x.id) === place);
    if (site) met.set(place, { seed, siteId: site.id });
  }
  return met.get(place);
}
function atDoor(place, now, { dice = 0, rules = null } = {}) {
  const { seed, siteId } = cityWith(place), s = makeWorld({ seed });
  if (rules) s.rules = rules;
  s.tick = now; s.rng.a = (s.rng.a ^ Math.imul(dice + 1, 0x9e3779b1)) >>> 0;
  const site = s.sites.find((x) => x.id === siteId);
  // Nobody of the street takes a hand in it.
  s.patrols = [];
  placeAgent(s, { cellX: site.cellX, cellY: site.cellY });
  return s;
}
function inside(place, now = OPEN_AT[place], options = {}) {
  const s = apply(atDoor(place, now, options), { type: CMD_ENTER_AREA, agentId: 0 });
  assert.ok(s.agents[0].insideAreaId >= 0, place);
  return s;
}
const areaOf = (s) => s.areas.find((a) => a.id === s.agents[0].insideAreaId);
const gridOf = (s) => areaGridFor(s, areaOf(s).siteId, CFG);
// One guest at a spot of the floor, resting; guards out of the way; the operative at another.
function scene(place, { guests = 1, away = 3, ...options } = {}) {
  const s = inside(place, OPEN_AT[place], options), area = areaOf(s), grid = gridOf(s), { spots, doors } = guestFloor(grid, place, CFG), plan = { width: W, height: H, cells: grid.tiles };
  const sees = (a, b) => hasLineOfSight(plan, a.x, a.y, b.x, b.y);
  const at = spots.find((p) => p.y < H - 4 && cheb(p, doors[0]) >= 5 && spots.some((q) => cheb(p, q) === away && sees(p, q))), him = spots.find((q) => cheb(at, q) === away && sees(at, q));
  area.guests = Array.from({ length: guests }, (_, id) => ({ id, ...at, facing: 1, cool: 0, toX: at.x, toY: at.y, restUntil: s.tick + 5000, runs: 0, stunnedUntil: 0 }));
  area.guards = [];
  Object.assign(s.agents[0], { areaCol: him.x, areaRow: him.y });
  return { s, area, at, him, plan, sees, spots, doors };
}

// ── Hours ──
test("each of the six places has its hours by the clock of the world, and no other place has any", () => {
  const opens = (place, now) => { const s = atDoor(place, now); return openSites(s).get(cityWith(place).siteId); };
  for (const place of PLACES) assert.equal(opens(place, OPEN_AT[place]), 1, place);
  for (const place of Object.keys(SHUT_AT)) assert.equal(opens(place, SHUT_AT[place]), 0, place);
  assert.deepEqual([NOON, LATE, EVENING, SMALL_HOURS].map((t) => opens("restaurant", t)), [0, 1, 1, 0], "from the afternoon into the night");
  assert.deepEqual([NOON, LATE, EVENING, SMALL_HOURS].map((t) => opens("metro", t)), [1, 1, 1, 1], "the metro never shuts");
  assert.deepEqual(PLACES.sort(), ["bank", "clinic", "club", "metro", "restaurant", "shop"]);
  for (const place of ["office", "archive", "warehouse", "power", "laboratory"]) assert.equal(opens(place, NOON), -1, place);
  // And again the day after: it is a clock.
  assert.equal(opens("club", NOON + dayTicks + nightTicks), 0);
});

test("four to eight guests while it is open, four in the metro at night, nobody where it is shut and nobody anywhere else", () => {
  const numbers = (place, now) => Array.from({ length: 24 }, (_, dice) => areaOf(inside(place, now, { dice })).guests.length);
  for (const place of PLACES) {
    const n = numbers(place, OPEN_AT[place]);
    assert.ok(Math.min(...n) >= 4 && Math.max(...n) <= 8 && new Set(n).size >= 3, `${place}: ${n}`);
  }
  assert.deepEqual(new Set(numbers("metro", EVENING)), new Set([4]));
  for (const place of Object.keys(SHUT_AT)) assert.deepEqual(new Set(numbers(place, SHUT_AT[place])), new Set([0]), place);
  for (const place of ["office", "store", "serverhall", "studio"]) assert.deepEqual(new Set(numbers(place, NOON)), new Set([0]), place);
});

test("a shut place plays as it did: no dice are thrown, and a day in there brings nobody", () => {
  for (const place of Object.keys(SHUT_AT)) {
    const before = atDoor(place, SHUT_AT[place]), s = apply(before, { type: CMD_ENTER_AREA, agentId: 0 });
    assert.deepEqual(s.rng, before.rng, place);
    const { state } = tickCollecting(s, apply, 200);
    assert.equal(areaOf(state).guests.length, 0, place);
  }
});

test("when it shuts they walk out and no alarm goes up; when it opens with somebody inside they come in by the door", () => {
  let s = inside("shop", dayTicks - 50);
  assert.ok(areaOf(s).guests.length >= 4);
  areaOf(s).guards = [];
  const shut = tickCollecting(s, apply, 600);
  assert.equal(areaOf(shut.state).guests.length, 0);
  assert.ok(!shut.events.some((e) => ["guestAlarmed", "areaAlarm"].includes(e.type)));
  s = inside("club", dayTicks - 20);
  areaOf(s).guards = [];
  assert.equal(areaOf(s).guests.length, 0);
  const seen = new Set();
  for (let i = 0; i < 400; i++) { const had = new Set(areaOf(s).guests.map((g) => g.id)); s = tick(s); for (const g of areaOf(s).guests) if (!had.has(g.id)) { seen.add(g.id); assert.ok(g.y >= H - 2, "he was not there and now he stands in the middle"); } }
  assert.ok(seen.size >= 4 && seen.size <= 8, `${seen.size} came in`);
  // In the metro those who are too many for the night leave, and the others stay.
  for (let dice = 0; dice < 8; dice++) {
    const m = inside("metro", dayTicks - 30, { dice });
    areaOf(m).guards = [];
    assert.equal(areaOf(tickCollecting(m, apply, 700).state).guests.length, 4);
  }
});

// ── Where they are ──
test("a guest stops only on open floor he can walk to, never at the way in, and never where he has the work before his eyes", () => {
  for (const place of PLACES) for (let seed = 1000, n = 0; n < 12; seed++) {
    const s = makeWorld({ seed }), at = placesOf(s.sites, s.districts.map((d) => d.trait));
    for (const { id } of s.sites.filter((x) => at.get(x.id) === place)) {
      n++;
      const grid = areaGridFor(s, id, CFG), { map, doors, spots } = guestFloor(grid, place, CFG), plan = { width: W, height: H, cells: grid.tiles }, name = `${place}, ${seed}/${id}`;
      assert.ok(spots.length >= 30, `${name}: ${spots.length} spots`);
      assert.equal(doors.length, 2);
      for (const p of spots) {
        assert.notEqual(grid.tiles[p.y * W + p.x], AT_WALL);
        assert.ok(grid.open[p.y * W + p.x] && doors.every((d) => cheb(p, d) > 1), name);
        const way = findPath(map, p.x, p.y, doors[0].x, doors[0].y).at(-1);
        assert.deepEqual({ x: way?.x, y: way?.y }, doors[0], `${name}: no way out from ${p.x}, ${p.y}`);
        for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) {
          const c = { x: grid.objective.x + x, y: grid.objective.y + y };
          assert.ok(grid.tiles[c.y * W + c.x] === AT_WALL || cheb(p, c) > G.noticeCells || !hasLineOfSight(plan, p.x, p.y, c.x, c.y), `${name}: ${p.x}, ${p.y} looks at the work`);
        }
      }
    }
  }
});

test("in a bank they keep before the counter, on their way too", () => {
  for (let dice = 0; dice < 10; dice++) {
    let s = atTheWayIn("bank", { dice });
    for (let i = 0; i < 1500; i++) { s = tick(s); assert.ok(areaOf(s).guests.every((g) => g.y >= G.fromRow.bank), `dice ${dice}, tick ${i}`); }
  }
});

test("calm guests go about the place, stay out of walls and back rooms, and none stands on one spot for good", () => {
  for (const place of PLACES) {
    let s = inside(place, place === "restaurant" ? LATE - 1500 : OPEN_AT[place]);
    s.agents[0].stance = 0; areaOf(s).guards = [];
    const { map } = guestFloor(gridOf(s), place, CFG), stood = new Map(), met2 = new Map();
    let longest = 0;
    for (let i = 0; i < 1500; i++) {
      s = tick(s);
      for (const g of areaOf(s).guests) {
        assert.notEqual(map.cells[g.y * W + g.x], AT_WALL, place);
        const key = `${g.x},${g.y}`;
        stood.set(g.id, stood.get(g.id)?.key === key ? { key, n: stood.get(g.id).n + 1 } : { key, n: 0 });
        longest = Math.max(longest, stood.get(g.id).n);
        if (!met2.has(g.id)) met2.set(g.id, new Set());
        met2.get(g.id).add(key);
      }
    }
    assert.ok(longest <= G.restTicks[1] + 2 * G.strollTicks, `${place}: one stood for ${longest}`);
    assert.ok([...met2.values()].every((cells) => cells.size >= 5), place);
  }
});

// ── What he notices ──
test("a drawn weapon within four cells and in sight sends him running; the same man with empty hands does not", () => {
  const { s } = scene("shop", { away: 3 });
  assert.equal(areaOf(tickCollecting(s, apply, 40).state).guests[0].runs, 0);
  s.agents[0].drawn = 3;
  const run = tickCollecting(s, apply, 1);
  assert.deepEqual(run.events.filter((e) => e.type === "guestAlarmed").map((e) => [e.reason, e.guestId, e.firmIds]), [["weapon", 0, [0]]]);
  assert.equal(areaOf(run.state).guests[0].runs, 1);
});

test("not from five cells, and not through a wall", () => {
  const far = scene("metro", { away: 5 });
  far.s.agents[0].drawn = 3;
  assert.equal(areaOf(tick(far.s)).guests[0].runs, 0);
  const near = scene("metro", { away: 4 });
  near.s.agents[0].drawn = 3;
  assert.equal(areaOf(tick(near.s)).guests[0].runs, 1);
  // Two cells of floor with a wall between.
  const { s, spots, sees, area } = scene("bank"), from = spots.find((p) => spots.some((q) => cheb(p, q) <= 4 && !sees(p, q))), to = spots.find((q) => cheb(from, q) <= 4 && !sees(from, q));
  Object.assign(area.guests[0], { x: from.x, y: from.y, toX: from.x, toY: from.y });
  Object.assign(s.agents[0], { areaCol: to.x, areaRow: to.y, drawn: 3 });
  assert.equal(areaOf(tick(s)).guests[0].runs, 0);
});

test("a guard put down alarms him, a guard on his feet does not", () => {
  const { s, area, him } = scene("club"), guard = { id: 0, ...him, wp: 1, facing: 0, cool: 0, alertTicks: 0, downedUntil: 0, targetX: -1, targetY: -1 };
  // The operative is far off: it is the guard who is seen.
  area.guards = [guard]; const { doors } = guestFloor(gridOf(s), "club", CFG); Object.assign(s.agents[0], { areaCol: doors[0].x, areaRow: doors[0].y, stance: 0 });
  assert.equal(areaOf(tick(s)).guests[0].runs, 0);
  guard.downedUntil = s.tick + 100;
  const run = tickCollecting(s, apply, 1);
  assert.equal(run.events.find((e) => e.type === "guestAlarmed")?.reason, "down");
});

test("an operative put down is noticed like a guard, by whoever is near and has a clear line to where he was, and his Firm is not told", () => {
  const fall = (place, change = () => {}) => {
    const { s, area, at, him } = scene(place, { away: 2 });
    Object.assign(placeAgent(s, { agentId: 1, firmId: 1, cellX: 0, cellY: 0 }), { x: s.agents[0].x, y: s.agents[0].y, insideAreaId: area.id, areaCol: him.x, areaRow: him.y });
    change(s, area, at, him);
    const t = apply(s, { type: CMD_TAKEDOWN, agentId: 0, targetAgentId: 1 });
    assert.deepEqual([t.agents[1].insideAreaId, t.agents[1].state], [-1, 2], place);
    return t;
  };
  for (const place of PLACES) {
    const t = fall(place), [e] = t.events.filter((x) => x.type === "guestAlarmed");
    assert.deepEqual([e?.reason, e?.firmIds, t.areas[0].guests[0].runs], ["down", [0], 1], place);
  }
  const calm = (change) => assert.ok(!fall("bank", change).events.some((e) => e.type === "guestAlarmed"));
  const moved = (ok) => (s, area, at, him) => {
    const { spots } = guestFloor(gridOf(s), "bank", CFG), plan = { width: W, height: H, cells: gridOf(s).tiles }, to = spots.find((p) => ok(cheb(p, him), hasLineOfSight(plan, p.x, p.y, him.x, him.y)));
    assert.ok(to); Object.assign(area.guests[0], to);
  };
  calm(moved((far, sees) => far === G.noticeCells + 1 && sees));
  calm(moved((far, sees) => far <= G.noticeCells && !sees));
  calm((s, area) => { area.guests[0].stunnedUntil = s.tick + 100; });
});

test("hands at work on the objective alarm him, a man who only stands there does not", () => {
  const { s, area, sees } = scene("metro"), grid = gridOf(s), { objective } = grid, job = s.contractPool[0] ?? {};
  // On his way through: no spot where he stops looks at the objective, but the floor between them may.
  const { map } = guestFloor(grid, "metro", CFG), i = map.cells.findIndex((t, n) => t !== AT_WALL && n < (H - 1) * W && cheb({ x: n % W, y: Math.trunc(n / W) }, objective) <= 4 && sees({ x: n % W, y: Math.trunc(n / W) }, objective)), by = { x: i % W, y: Math.trunc(i / W) };
  assert.ok(i >= 0);
  Object.assign(area.guests[0], { ...by, toX: by.x, toY: by.y });
  Object.assign(s.agents[0], { areaCol: objective.x, areaRow: objective.y });
  assert.equal(areaOf(tick(copyState(s))).guests[0].runs, 0);
  s.contractPool = [{ ...job, id: 7, kind: KIND_SURVEILLANCE, tier: 1, districtId: 0, siteId: area.siteId, siteIdB: -1, reward: 100, expiresTick: 0, reservedBy: -1, acceptedBy: 0, stage: 2, stageTicks: 0, graceTicks: 0, burnsTaken: 0, legsDone: 0, breachTicks: 0, timesTaken: 0, contested: 0, runs: [], contestedBy: [], recoverAgentId: -1 }];
  s.agents[0].contractIds = [7];
  const run = tickCollecting(s, apply, 1);
  assert.equal(run.events.find((e) => e.type === "guestAlarmed")?.reason, "work");
  // The goods, on the tick he takes them.
  const t = scene("metro"), o = gridOf(t.s).objective, beside = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => ({ x: o.x + dx, y: o.y + dy })).find((c) => gridOf(t.s).tiles[c.y * W + c.x] !== AT_WALL);
  t.s.sites.find((x) => x.id === t.area.siteId).securityTier = 0;
  Object.assign(t.area.guests[0], { ...by, toX: by.x, toY: by.y });
  Object.assign(t.s.agents[0], { areaCol: beside.x, areaRow: beside.y, route: [{ x: o.x, y: o.y }], routeIdx: 0 });
  const took = tickCollecting(t.s, apply, 12);
  assert.ok(took.events.some((e) => e.type === "areaAssetTaken"));
  assert.equal(took.events.find((e) => e.type === "guestAlarmed")?.reason, "work");
});

// ── What he does ──
test("he runs to the door, out of it, and the alarm goes up one stage; a second one makes it two", () => {
  const { s, at, doors } = scene("shop", { guests: 2 });
  areaOf(s).guests[1].stunnedUntil = s.tick + 200;       // the second starts later
  s.agents[0].drawn = 3;
  const way = findPath(guestFloor(gridOf(s), "shop", CFG).map, at.x, at.y, doors[0].x, doors[0].y).length;
  const first = tickCollecting(s, apply, (way + 2) * G.runTicks);
  assert.equal(areaOf(first.state).alarmStage, 1);
  assert.equal(areaOf(first.state).guests.length, 1);
  assert.deepEqual(first.events.filter((e) => e.type === "areaAlarm").map((e) => [e.stage, e.firmIds]), [[1, [0]]]);
  // While the alarm is up it does not cool: the stage of the first has not run out when the second is out.
  first.state.areas[0].alarmTicks = -1000;
  const second = tickCollecting(first.state, apply, 200 + (way + 2) * G.runTicks);
  assert.deepEqual(second.events.filter((e) => e.type === "areaAlarm").map((e) => e.stage), [2]);
  assert.equal(areaOf(second.state).guests.length, 0);
});

test("leaving does not save anybody: he runs on, and gets out of a place that nobody else is in", () => {
  const { s, doors } = scene("shop");
  Object.assign(s.agents[0], { areaCol: doors[0].x, areaRow: doors[0].y });
  areaOf(s).guests[0].runs = 1;
  const out = apply(s, { type: CMD_EXIT_AREA, agentId: 0 });
  assert.equal(out.agents[0].insideAreaId, -1);
  // He is told of it no more: he is not there to hear it.
  const later = tickCollecting(out, apply, 150);
  assert.ok(later.events.some((e) => e.type === "areaAlarm" && e.stage === 1 && e.firmIds.length === 0));
});

test("at the terminal the alarm is silenced for guests too", () => {
  const { s } = scene("shop");
  areaOf(s).suppressedUntil = s.tick + 1000;
  areaOf(s).guests[0].runs = 1;
  const run = tickCollecting(s, apply, 150);
  assert.equal(areaOf(run.state).guests.length, 0);
  assert.equal(areaOf(run.state).alarmStage, 0);
});

test("a runner beats MOVE and loses to HURRY, and nobody catches him by strolling", () => {
  assert.ok(G.runTicks > 3 && G.runTicks < 5 && G.strollTicks > 7);
});

test("nobody can hurt him and he puts nobody down: no order names him but the stunner's", () => {
  const { s } = scene("shop", { away: 1 });
  for (const type of [47]) assert.equal(apply(s, { type, agentId: 0, guestId: 0 }).events[0].reason, "no_target");
  for (const slot of [0, 2]) {
    s.agents[0].drawn = slot === 2 ? 3 : 0;
    const shot = apply(s, { type: CMD_USE_ITEM, agentId: 0, slot, guestId: 0 });
    assert.equal(shot.events[0].reason, "agent_inside_area");
    assert.deepEqual(areaOf(shot).guests, areaOf(s).guests);
  }
});

// ── The stunner ──
test("the stunner is drawn where there are guests, and nowhere else in a compound; no other weapon is", () => {
  const { s } = scene("shop");
  assert.equal(apply(s, { type: CMD_DRAW, agentId: 0, slot: 1 }).agents[0].drawn, 2);
  assert.equal(apply(s, { type: CMD_DRAW, agentId: 0, slot: 2 }).events[0].reason, "agent_inside_area");
  for (const [place, now] of [["shop", EVENING], ["office", NOON]]) assert.equal(apply(inside(place, now), { type: CMD_DRAW, agentId: 0, slot: 1 }).events[0].reason, "agent_inside_area", place);
});

test("with the last guest gone it can still be put away, and not drawn again", () => {
  const { s } = scene("shop");
  const t = apply(s, { type: CMD_DRAW, agentId: 0, slot: 1 });
  areaOf(t).guests = [];
  const away = apply(t, { type: CMD_HOLSTER, agentId: 0 });
  assert.equal(away.agents[0].drawn, 0);
  away.agents[0].itemReadyTick = 0;
  assert.equal(apply(away, { type: CMD_DRAW, agentId: 0, slot: 1 }).events[0].reason, "agent_inside_area");
});

test("it stops him for a while, costs a charge, and then he runs on", () => {
  const { s } = scene("shop", { away: 2 });
  let t = apply(s, { type: CMD_DRAW, agentId: 0, slot: 1 });
  for (let i = 0; i < 2; i++) t = tick(t);
  assert.equal(areaOf(t).guests[0].runs, 1, "he saw it drawn");
  const view = buildView(t, 0, RULES.detection);
  assert.deepEqual(view.agents[0].aim.map(({ kind, id, blocked }) => ({ kind, id, blocked })), [{ kind: "guest", id: 0, blocked: null }]);
  t = apply(t, { type: CMD_USE_ITEM, agentId: 0, slot: 1, guestId: 0 });
  assert.deepEqual(t.events.map((e) => e.type), ["guestStunned"]);
  assert.equal(buildView(t, 0, RULES.detection).agents[0].disruptor.charges, 2);
  const at = { ...areaOf(t).guests[0] }, held = tickCollecting(t, apply, RULES.combat.items.disruptor.stunTicks - 1);
  assert.deepEqual([areaOf(held.state).guests[0].x, areaOf(held.state).guests[0].y], [at.x, at.y]);
  assert.ok(!held.events.some((e) => e.type === "areaAlarm"));
  const on = tickCollecting(held.state, apply, 200);
  assert.ok(on.events.some((e) => e.type === "areaAlarm"), "for a while, not for good");
});

test("out of reach, behind a wall, unknown, hands busy or empty: refused, and the aim says the same", () => {
  const shoot = (s, guestId = 0) => apply(s, { type: CMD_USE_ITEM, agentId: 0, slot: 1, guestId }).events[0], ready = (s) => Object.assign(s.agents[0], { drawn: 2, itemReadyTick: 0 });
  const far = scene("shop", { away: 3 }).s; ready(far);
  assert.equal(shoot(far).reason, "out_of_range");
  assert.equal(buildView(far, 0, RULES.detection).agents[0].aim[0].blocked, "out_of_range");
  assert.equal(shoot(far, 99).reason, "no_target");
  const near = scene("shop", { away: 1 }).s;
  assert.equal(shoot(near).reason, "weapon_holstered");
  ready(near); near.agents[0].disruptorFullTick = near.tick + 1200;
  assert.equal(shoot(near).reason, "no_charge");
  const w = scene("bank"), from = w.spots.find((p) => w.spots.some((q) => Math.abs(p.x - q.x) + Math.abs(p.y - q.y) === 2 && !w.sees(p, q))), to = w.spots.find((q) => Math.abs(from.x - q.x) + Math.abs(from.y - q.y) === 2 && !w.sees(from, q));
  Object.assign(w.area.guests[0], { x: from.x, y: from.y }); Object.assign(w.s.agents[0], { areaCol: to.x, areaRow: to.y }); ready(w.s);
  assert.equal(shoot(w.s).reason, "no_line_of_fire");
  const street = atDoor("shop", NOON); street.agents[0].drawn = 2;
  assert.equal(shoot(street).reason, "not_in_area");
});

test("the order gets through the door of the server, with the guest's number and nothing it does not know", () => {
  const { s } = scene("shop"), order = { type: CMD_USE_ITEM, agentId: 0, slot: 1, guestId: 0 };
  assert.ok(validate(order));
  assert.ok(!validate({ ...order, guestId: "x" }));
  assert.deepEqual(admitCommand({ ...order, runs: 1 }, 0, { state: s }), { command: order });
});

// ── Among guests ──
// How long a guard who looks at him needs until he is burned.
function ticksToBurn({ near = 2, change = () => {} } = {}) {
  const { s, area, at, him, sees, spots } = scene("shop", { guests: near, away: 1 });
  const by = spots.find((q) => cheb(him, q) === 2 && cheb(at, q) >= 1 && sees(him, q));
  area.guards = [{ id: 0, ...by, wp: 1, facing: 0, cool: -9999, alertTicks: 0, downedUntil: 0, targetX: -1, targetY: -1 }];
  s.agents[0].stance = 1;
  change(s, area);
  let t = s;
  for (let i = 1; i < 300; i++) { t = tick(t); if (t.events.some((e) => e.type === "agentBurned")) return i; }
  return Infinity;
}
test("among two guests a guard needs twice as long, walking or sneaking; with one guest, in a hurry or with a weapon out he does not", () => {
  const alone = ticksToBurn({ near: 0 });
  assert.ok(alone >= RULES.detection.burnTicks && alone <= RULES.detection.burnTicks + 2);
  const twice = (n) => assert.ok(Math.abs(n - 2 * alone) <= 2, `${n} against ${alone}`);
  twice(ticksToBurn());
  twice(ticksToBurn({ change: (s) => { s.agents[0].stance = 0; } }));
  assert.equal(ticksToBurn({ near: 1 }), alone);
  assert.equal(ticksToBurn({ change: (s) => { s.agents[0].stance = 2; } }), alone);
  assert.equal(ticksToBurn({ change: (s) => { s.agents[0].drawn = 2; } }), alone);
  // Who runs or stands stunned is no company.
  assert.equal(ticksToBurn({ change: (s, area) => { for (const g of area.guests) g.stunnedUntil = s.tick + 900; } }), alone);
  assert.equal(ticksToBurn({ change: (s, area) => { area.guests[0].runs = 1; } }), alone);
});

test("within two cells, and the page is told by the rule the guards go by", () => {
  for (const [away, yes] of [[1, 1], [2, 1], [3, 0]]) {
    const { s, area } = scene("metro", { guests: 2, away });
    assert.equal(isAmongGuests(s, area, s.agents[0], CFG), !!yes, `${away}`);
    assert.equal(buildView(s, 0, RULES.detection).areas[0].amongGuests, yes);
    // Before they have seen it, too.
    s.agents[0].drawn = 2;
    assert.equal(isAmongGuests(s, area, s.agents[0], CFG), false);
  }
});

test("company behind a wall counts as it does today; with companyNeedsLine it does not, for the guards, the AI Firms and the page alike", () => {
  const behind = (companyNeedsLine, ai) => {
    const rules = { ...RULES, areas: { ...CFG, guests: { ...G, companyNeedsLine } } }, { s, area } = scene("clinic", { guests: 2, rules }), grid = gridOf(s), plan = { width: W, height: H, cells: grid.tiles }, { spots } = guestFloor(grid, "clinic", CFG);
    const floor = Array.from(grid.tiles, (t, i) => ({ t, x: i % W, y: Math.trunc(i / W) })).filter((c) => c.t !== AT_WALL && cheb(c, grid.objective) <= 1);
    const walled = (c) => spots.filter((p) => cheb(p, c) <= 2 && !hasLineOfSight(plan, p.x, p.y, c.x, c.y)), him = floor.find((c) => walled(c).length >= 2), by = floor.find((c) => cheb(c, him) === 1);
    walled(him).slice(0, 2).forEach((p, i) => Object.assign(area.guests[i], { ...p, toX: p.x, toY: p.y }));
    Object.assign(s.agents[0], { areaCol: him.x, areaRow: him.y, stance: 1 }); s.firms[0].isAi = ai;
    area.guards = [{ id: 0, ...by, wp: 1, facing: 0, cool: -9999, alertTicks: 0, downedUntil: 0, targetX: -1, targetY: -1 }];
    const told = buildView(s, 0, RULES.detection).areas[0].amongGuests;
    let t = s, n = 0;
    while (!t.events.some((e) => e.type === "agentBurned")) { t = tick(t); n++; }
    return [told, n];
  };
  const alone = ticksToBurn({ near: 0 });
  for (const ai of [0, 1]) {
    const [off, on] = [behind(0, ai), behind(1, ai)];
    assert.equal(off[0], 1); assert.ok(off[1] >= 2 * alone - 2);
    assert.deepEqual(on, [0, alone]);
  }
  assert.equal(G.companyNeedsLine, 0, "the owner has not ruled yet: as it was");
});

test("an AI Firm is hidden by the same guests, tick for tick", () => {
  const ai = (s) => { s.firms[0].isAi = 1; };
  assert.equal(ticksToBurn({ change: ai }), ticksToBurn());
  assert.equal(ticksToBurn({ near: 0, change: ai }), ticksToBurn({ near: 0 }));
});

// ── AI Firms ──
function aiAt(place, now) {
  let s = atDoor(place, now, { rules: DECIDES_NOW });
  const site = s.sites.find((x) => x.id === cityWith(place).siteId), base = { tier: 1, districtId: site.districtId, siteId: site.id, siteIdB: -1, reward: 300, expiresTick: 0, reservedBy: -1, acceptedBy: 0, stage: 2, stageTicks: 0, graceTicks: 0, burnsTaken: 0, legsDone: 0, breachTicks: 0, timesTaken: 0, contested: 0, runs: [], contestedBy: [], recoverAgentId: -1 };
  s.firms[0].isAi = 1;
  const tent = s.sites.find((x) => Math.abs(x.cellX - site.cellX) + Math.abs(x.cellY - site.cellY) > 12), hq = createHq(s.nextHqId++, 0, tent.cellX, tent.cellY);
  s.hqs.push(hq); s.firms[0].hqId = hq.id;
  s.contractPool = [{ ...base, id: 900, kind: KIND_SURVEILLANCE }];
  s.nextContractId = 901;
  s.agents[0].contractIds = [900];
  return s;
}
test("an AI Firm waits for no hour: it goes into a place that is shut as into one that is open, and comes to the vantage in both", () => {
  const vantages = {};
  for (const place of PLACES) for (const now of [NOON, EVENING + 700]) {
    let s = aiAt(place, now), went = -1, held = false;
    for (let i = 0; i < 6000 && !held; i++) {
      const ai = stepAiFirms(s, DECIDES_NOW, apply);
      assert.ok(!ai.events.some((e) => e.type === "rejected"), `${place} at ${now}: ${JSON.stringify(ai.events.filter((e) => e.type === "rejected"))}`);
      s = tick(ai.state);
      if (went < 0 && s.agents[0].insideAreaId >= 0) went = i;
      held = (s.contractPool.find((c) => c.id === 900)?.stageTicks ?? 0) > 50 && s.agents[0].insideAreaId >= 0;
    }
    assert.ok(went >= 0 && went <= 30, `${place} at ${now}: in after ${went}`);
    vantages[now] = (vantages[now] ?? 0) + held;
  }
  // By day a guard may get him, guests or none (era 22 too).
  assert.ok(vantages[NOON] >= 2 && vantages[EVENING + 700] === PLACES.length, JSON.stringify(vantages));
});

test("at the edge of the guards' round an AI Firm goes by the same rule: among guests it goes on, alone it waits", () => {
  const PATIENT = { ...DECIDES_NOW, ai_firms: { ...DECIDES_NOW.ai_firms, ring: { oneIn: 1e9 } } };
  const sets = (company, { companyNeedsLine = 0, unseen = false } = {}) => {
    const rules = { ...PATIENT, areas: { ...CFG, guests: { ...G, companyNeedsLine } } };
    let s = apply({ ...aiAt("shop", NOON), rules }, { type: CMD_ENTER_AREA, agentId: 0 });
    const area = areaOf(s), { objective } = gridOf(s), x = Math.min(objective.x, W - 2), him = { x, y: H - 2 }, plan = { width: W, height: H, cells: gridOf(s).tiles };
    const near = [-2, -1, 0, 1, 2].flatMap((dx) => [-2, -1, 0, 1].map((dy) => ({ x: x + dx, y: him.y + dy })));
    const by = unseen ? near.filter((p) => !hasLineOfSight(plan, p.x, p.y, him.x, him.y)).slice(0, 2) : [{ x: x - 1, y: H - 2 }, { x: x - 1, y: H - 3 }];
    assert.equal(by.length, 2);
    assert.ok(objective.y < H - 6);
    Object.assign(s.agents[0], { areaCol: him.x, areaRow: him.y, route: [], routeIdx: 0, stance: 0 });
    area.guards = [{ id: 0, x, y: H - 5, wp: 1, facing: 1, cool: -9999, alertTicks: 0, downedUntil: 0, targetX: -1, targetY: -1 }];
    area.guests = company ? by.map((p, id) => ({ id, ...p, facing: 1, cool: 0, toX: p.x, toY: p.y, restUntil: s.tick + 5000, runs: 0, stunnedUntil: 0 })) : [];
    for (let i = 0; i < 20; i++) s = tick(stepAiFirms(s, rules, apply).state);
    return s.agents[0].areaRow < him.y;
  };
  assert.equal(sets(true), true);
  assert.equal(sets(false), false);
  // Company he has no clear line to: as today, and as it would be with the flag.
  assert.deepEqual([sets(true, { unseen: true }), sets(true, { unseen: true, companyNeedsLine: 1 }), sets(true, { companyNeedsLine: 1 })], [true, false, true]);
});

// ── What a seat is told ──
test("everybody in the compound is told, nobody outside; the view has no plans of theirs and says the hours to all", () => {
  const { s } = scene("shop");
  s.agents[0].drawn = 3;
  const [e] = tickCollecting(s, apply, 1).events.filter((x) => x.type === "guestAlarmed");
  assert.equal(relevantTo(e, 0), true);
  assert.equal(relevantTo(e, 1), false);
  const view = buildView(s, 0, RULES.detection), other = buildView(s, 1, RULES.detection);
  assert.deepEqual(Object.keys(view.areas[0].guests[0]).sort(), ["facing", "id", "runs", "stunned", "x", "y"]);
  assert.equal(other.areas.length, 0);
  assert.deepEqual(other.sites.map((x) => x.open), view.sites.map((x) => x.open));
  assert.ok([1, 0, -1].every((v) => view.sites.some((x) => x.open === v) || v === 0));
});

test("a person and an AI Firm at the same deed make the same guests run, and the events are the same", () => {
  const run = (isAi) => { const { s } = scene("metro"); s.firms[0].isAi = isAi; s.agents[0].drawn = 3; const r = tickCollecting(s, apply, 60); return { guests: areaOf(r.state).guests, events: r.events }; };
  assert.deepEqual(run(0), run(1));
});

// ── State ──
const leave = (s, agentId = 0) => apply(s, { type: CMD_EXIT_AREA, agentId }), enter = (s, agentId = 0) => apply(s, { type: CMD_ENTER_AREA, agentId });
// Somebody at the way in, where nobody is on guard.
function atTheWayIn(place, options) {
  const s = inside(place, OPEN_AT[place], options);
  areaOf(s).guards = [];
  return s;
}

test("leaving and coming back throws no dice: for a minute they are who and where they were, before the first tick too", () => {
  for (const place of PLACES) {
    const s = atTheWayIn(place), met0 = structuredClone(areaOf(s).guests);
    let t = s;
    for (let i = 0; i < 5; i++) t = enter(leave(t));
    assert.deepEqual([areaOf(t).guests, t.rng], [met0, s.rng], `${place}: in the same tick`);
    for (const after of [1, 60, G.stayTicks - 1]) {
      const ticked = tick(s), there = structuredClone(ticked.areas[0].guests), gone = tickCollecting(leave(ticked), apply, after).state;
      assert.deepEqual(gone.areas[0].guests, there, `${place}: nobody moves meanwhile, ${after}`);
      assert.deepEqual(areaOf(enter(gone)).guests, there, `${place}: ${after} ticks later`);
    }
    const late = tickCollecting(leave(tick(s)), apply, G.stayTicks + 1).state;
    assert.equal(late.areas[0].guests.length, 0, place);
    const others = areaOf(enter(late)).guests;
    assert.ok(others.length >= 4 && others.every((g) => !met0.some((m) => m.id === g.id)), `${place}: after that there are others`);
  }
});

test("a place whose guests have run is not full again for whoever steps out and in; a rival who comes within the minute meets the same", () => {
  const s = tick(atTheWayIn("metro"));
  areaOf(s).guests.length = 1;
  const one = structuredClone(areaOf(s).guests), out = tick(leave(s));
  assert.deepEqual(areaOf(enter(out)).guests, one);
  const { cellX, cellY } = out.sites.find((x) => x.id === out.areas[0].siteId);
  placeAgent(out, { agentId: 1, firmId: 1, cellX, cellY });
  const his = enter(out, 1);
  assert.deepEqual([his.agents[1].insideAreaId, his.areas[0].guests], [his.areas[0].id, one]);
});

test("a runner goes on when the last man has left, and if it shuts within the minute they walk out on whoever comes back", () => {
  const s = tick(atTheWayIn("shop"));
  areaOf(s).guests[0].runs = 1;
  const { state, events } = tickCollecting(leave(s), apply, 200);
  assert.ok(events.some((e) => e.type === "areaAlarm" && e.by === "guest") && !state.areas[0].guests.some((g) => g.runs));
  const late = tick(Object.assign(atTheWayIn("shop"), { tick: dayTicks - 100 })), shut = enter(tickCollecting(leave(late), apply, 300).state);
  assert.ok(areaOf(shut).guests.length >= 4);
  const end = tickCollecting(shut, apply, 600);
  assert.equal(areaOf(end.state).guests.length, 0);
  assert.ok(!end.events.some((e) => e.type === "areaAlarm"));
  // A shut place keeps no minute: whoever was the last in there before it opens does not keep the guests away.
  let club = inside("club", dayTicks - 20);
  areaOf(club).guards = [];
  club = leave(tickCollecting(club, apply, 10).state);
  club = enter(tickCollecting(club, apply, 30).state);
  assert.ok(areaOf(club).guests.length >= G.count[0], "the club has opened and nobody is there");
});

test("a city that slept has no guests and waits for none", () => {
  const s = inside("shop");
  Object.assign(areaOf(s), { guestsDue: 3, nextGuestAt: 99 });
  settleAreas(s, CFG, 100);
  const { guests, guestsDue, guestsUntil, nextGuestAt } = s.areas[0];
  assert.deepEqual([guests, guestsDue, guestsUntil, nextGuestAt], [[], 0, 0, 0]);
});

// ── New ones ──
test("where too few are left somebody new comes in now and then, by the door, until there are as many as the fewest", () => {
  for (const place of PLACES) {
    // From just after it opens, so that it does not shut before the last one is there.
    let s = inside(place, { club: dayTicks, restaurant: dayTicks / 2 }[place] + 10 || NOON), came = [];
    areaOf(s).guards = []; areaOf(s).guests = [];
    for (let i = 0, after = 0; after < 1000 && i < 7000; i++) {
      const had = new Set(areaOf(s).guests.map((g) => g.id));
      s = tick(s);
      const fresh = areaOf(s).guests.filter((g) => !had.has(g.id));
      assert.ok(fresh.length <= 1 && fresh.every((g) => g.y >= H - 2), place);
      if (fresh.length) came.push(s.tick);
      if (came.length >= G.count[0]) after++;
    }
    assert.equal(came.length, G.count[0], place);
    assert.equal(areaOf(s).guests.length, G.count[0], place);
    const gaps = came.slice(1).map((t, i) => t - came[i]);
    assert.ok(gaps.every((n) => n >= G.refillTicks[0] && n <= G.refillTicks[1] + 2), `${place}: ${gaps}`);
  }
});

test("nobody new comes while an alarm is up, while somebody runs or stands stunned, where it is shut or has no hours, or beyond the fewest", () => {
  const comes = (change, place = "shop", now = OPEN_AT[place]) => {
    let s = inside(place, now);
    areaOf(s).guards = []; areaOf(s).guests = [];
    for (let i = 0; i < 2 * G.refillTicks[1]; i++) { change(s, areaOf(s)); const had = areaOf(s).guests.length; s = tick(s); if (areaOf(s).guests.length > had) return i; }
    return -1;
  };
  const guest = (area, more) => { area.guests = [{ id: 1, x: 12, y: H - 2, facing: 1, cool: 0, toX: 12, toY: H - 2, restUntil: 1e9, runs: 0, stunnedUntil: 0, ...more }]; };
  assert.ok(comes(() => {}) >= G.refillTicks[0]);
  assert.equal(comes((s, area) => { area.alarmStage = 1; area.alarmTicks = 0; }), -1);
  assert.equal(comes((s, area) => guest(area, { runs: 1 })), -1);
  assert.equal(comes((s, area) => guest(area, { stunnedUntil: s.tick + 9 })), -1);
  assert.equal(comes(() => {}, "shop", EVENING), -1);
  assert.equal(comes(() => {}, "office", NOON), -1);
  // And the wait begins again after an alarm: nobody stands at the door until it is over.
  assert.ok(comes((s, area) => { if (s.tick < OPEN_AT.shop + 1500) area.alarmStage = 1; }) >= 1500 + G.refillTicks[0] - 2);
  const full = atTheWayIn("shop"), ids = new Set(areaOf(full).guests.map((g) => g.id));
  assert.ok(areaOf(tickCollecting(full, apply, 2 * G.refillTicks[1]).state).guests.every((g) => ids.has(g.id)));
});

// ── Numbers that say nothing ──
test("the numbers of the guests and of the compound are the same kind whoever was there before, and who came last has any place among them", () => {
  const numbers = (visits, dice) => {
    let s = atTheWayIn("shop", { dice });
    for (let i = 0; i < visits; i++) s = enter(tickCollecting(leave(s), apply, G.stayTicks + 1).state);
    return buildView(s, 0, RULES.detection).areas[0].guests.map((g) => g.id);
  };
  const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length;
  for (const visits of [0, 1, 4]) {
    const all = Array.from({ length: visits ? 12 : 40 }, (_, dice) => numbers(visits, dice));
    for (const ids of all) assert.deepEqual(ids, [...new Set(ids)].sort((a, b) => a - b), "in the order of the numbers");
    assert.ok(Math.abs(mean(all.flat()) / 2 ** 24 - 0.5) < 0.12, `${visits} visits: ${mean(all.flat()) / 2 ** 24}`);
  }
  const ranks = new Set();
  for (let dice = 0; dice < 40; dice++) {
    let s = atTheWayIn("metro", { dice });
    areaOf(s).guests.length = 3; areaOf(s).nextGuestAt = s.tick + 1;
    const had = areaOf(s).guests.map((g) => g.id);
    s = tick(s);
    ranks.add(buildView(s, 0, RULES.detection).areas[0].guests.findIndex((g) => !had.includes(g.id)));
  }
  assert.deepEqual(ranks, new Set([0, 1, 2, 3]));
});

test("with men in two compounds their order does not say which of the two was opened first", () => {
  const seen = (first) => {
    const s = atDoor("shop", NOON), [a, b] = s.sites;
    for (const [agentId, site] of [[0, a], [1, b]]) placeAgent(s, { agentId, firmId: 0, cellX: site.cellX, cellY: site.cellY });
    const both = enter(enter(s, first), 1 - first);
    return buildView(both, 0, RULES.detection).areas.map((x) => x.siteId);
  };
  assert.equal(seen(0).length, 2);
  assert.deepEqual(seen(0), seen(1));
});

test("no two guests in one place have the same number, not even when the dice say so", () => {
  let s = atTheWayIn("metro");
  areaOf(s).guests.length = 2; areaOf(s).nextGuestAt = s.tick + 1;
  const had = areaOf(s).guests.map((g) => g.id), { id: next } = areaOf(tick(s)).guests.find((g) => !had.includes(g.id));
  areaOf(s).guests[0].id = next;
  const ids = areaOf(tick(s)).guests.map((g) => g.id);
  assert.deepEqual([ids.length, new Set(ids).size, ids.includes(next)], [3, 3, true]);
});

test("a compound has the number of its site, however many were opened before it", () => {
  const opened = (before) => {
    let s = atDoor("shop", NOON);
    const { siteId } = cityWith("shop");
    for (const { cellX, cellY, id } of s.sites.filter((x) => x.id !== siteId).slice(0, before)) { placeAgent(s, { agentId: 1, firmId: 1, cellX, cellY }); s = leave(enter(s, 1), 1); assert.ok(s.areas.length > 0, `${id}`); }
    s = enter(s);
    const view = buildView(s, 0, RULES.detection);
    return [view.areas[0].id, view.agents[0].insideAreaId, s.events.find((e) => e.type === "areaEntered").areaId];
  };
  const { siteId } = cityWith("shop");
  assert.deepEqual([opened(0), opened(3)], [[siteId, siteId, siteId], [siteId, siteId, siteId]]);
});

test("a state and its copy, its mirror image too, share no guest", () => {
  const { s } = scene("shop");
  for (const twin of [copyState(s), mirrorState(s)]) {
    twin.areas[0].guests[0].x = 99;
    assert.notEqual(s.areas[0].guests[0].x, 99);
  }
});
