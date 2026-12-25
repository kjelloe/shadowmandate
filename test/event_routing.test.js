// test/event_routing.test.js — who is told what (S11). Two real seats in one
// world, and only what actually reached each of them.

import { test } from "node:test";
import assert from "node:assert/strict";
import { World, relevantTo } from "../server/world.js";
import { CMD_MOVE, CMD_DRAW, CMD_USE_ITEM, CMD_HOLSTER, CMD_STANDOFF_CHOICE } from "../engine/commands.js";
import { ITEM_SIDEARM } from "../engine/combat.js";
import { DET_NOTICED } from "../engine/state.js";
import { grantHeatIntel } from "../engine/buildings.js";
import { placeAgent, RULES, SEATS } from "./helpers.js";

const A = 0, B = 1, C = 2;

// Seats A and B stand `distance` apart; C is on the far side of the city.
function seated({ distance = 2, far = 30 } = {}) {
  const world = new World({ id: "route", seed: 4711, size: 64, rules: RULES, ledger: null,
    ...SEATS(0), now: () => 1_000_000 });
  world.start = () => {};
  const s = world.state, n = s.size;
  s.patrols = [];
  let at = null;
  for (let i = 0; i < n * n && !at; i++) {
    const x = i % n, y = (i / n) | 0;
    if ([0, 1, 2, 3].every((d) => x + d < n && s.reachable[y * n + x + d])) at = { x, y };
  }
  const away = s.reachable.findIndex((ok, i) =>
    ok && Math.abs((i % n) - at.x) + Math.abs(((i / n) | 0) - at.y) > far);
  placeAgent(s, { agentId: A, firmId: A, cellX: at.x, cellY: at.y });
  placeAgent(s, { agentId: B, firmId: B, cellX: at.x + distance, cellY: at.y });
  placeAgent(s, { agentId: C, firmId: C, cellX: away % n, cellY: (away / n) | 0 });
  const got = { [A]: [], [B]: [], [C]: [] };
  for (const f of [A, B, C]) world.seat(f, (m) => got[f].push(...(m.events ?? [])));
  const to = { x: at.x + distance, y: at.y };
  return { world, got, to, types: (f) => got[f].map((e) => e.type) };
}

test("a refused command is told to the seat that sent it, and to nobody else", () => {
  const { world, got, types } = seated();
  world.submit({ type: CMD_MOVE, agentId: A, cellX: -9, cellY: -9 });
  world.submit({ type: CMD_USE_ITEM, agentId: B, slot: ITEM_SIDEARM, cellX: 1, cellY: 1 });
  world.submit({ type: 11, firmId: B });
  world.tick();
  assert.deepEqual(got[A].filter((e) => e.type === "rejected").map((e) => e.reason), ["no_route"]);
  assert.deepEqual(got[B].filter((e) => e.type === "rejected").map((e) => e.reason),
    ["weapon_holstered", "no_hq"]);
  assert.ok(!types(C).includes("rejected"));
  assert.equal(relevantTo({ type: "rejected", reason: "x" }, A), false, "unattributed goes to nobody");
});

test("a shot is told to the shooter, the victim and whoever sees the shooter", () => {
  const { world, got, to, types } = seated();
  world.submit({ type: CMD_DRAW, agentId: A, slot: ITEM_SIDEARM });
  world.tick(); world.tick();
  assert.ok(types(A).includes("weaponDrawn"));
  assert.ok(!types(B).includes("weaponDrawn"), "the view says it, by its own fog");
  world.submit({ type: CMD_USE_ITEM, agentId: A, slot: ITEM_SIDEARM, cellX: to.x, cellY: to.y });
  world.tick();
  for (const f of [A, B]) {
    const shot = got[f].find((e) => e.type === "shotFired");
    assert.equal(shot?.hit, 1);
    assert.equal(shot.targetAgentId, B);
    assert.ok(!("condition" in shot));
  }
  assert.ok(types(B).includes("agentHurt"));
  assert.ok(!types(A).includes("agentHurt"), "the victim's condition is the victim's business");
  assert.ok(!types(C).includes("shotFired"), "heard across the whole city");
});

test("both sides of a standoff hear of it; the choice stays with who made it", () => {
  const { world, got, types } = seated({ distance: 1 });
  for (const id of [A, B]) world.state.agents[id].detection = DET_NOTICED;
  world.tick();
  const id = world.state.standoffs[0].id;
  world.submit({ type: CMD_STANDOFF_CHOICE, agentId: A, standoffId: id, choice: 1 });
  world.submit({ type: CMD_STANDOFF_CHOICE, agentId: B, standoffId: id, choice: 1 });
  world.tick();
  for (const f of [A, B]) {
    assert.ok(types(f).includes("standoffStarted") && types(f).includes("standoffEnded"));
    assert.deepEqual(got[f].filter((e) => e.type === "standoffChoice").map((e) => e.agentId), [f]);
  }
  assert.ok(!types(C).some((t) => t.startsWith("standoff")));
  world.submit({ type: CMD_HOLSTER, agentId: A });
});

test("a pact running out is told to its two Firms", () => {
  const { world, types } = seated();
  world.state.pacts.push({ firmA: A, firmB: B, expiresTick: world.state.tick + 1 });
  world.tick();
  assert.ok(types(A).includes("pactExpired") && types(B).includes("pactExpired"));
  assert.ok(!types(C).includes("pactExpired"));
});

test("sites seeded near a new HQ are news for that Firm only", () => {
  assert.equal(relevantTo({ type: "sitesSeeded", firmId: A }, A), true);
  assert.equal(relevantTo({ type: "sitesSeeded", firmId: A }, B), false);
});

test("D20: an event does not carry the exact heat to a Firm without intel", () => {
  const { world, got } = seated();
  grantHeatIntel(world.state, world.state.firms[B], 0, 1000);
  world.broadcast([{ type: "heatChanged", districtId: 0, heat: 3, delta: 1 }]);
  assert.deepEqual(got[A].at(-1), { type: "heatChanged", districtId: 0, heatBand: 1 });
  assert.deepEqual(got[B].at(-1), { type: "heatChanged", districtId: 0, heat: 3, delta: 1 });
});
