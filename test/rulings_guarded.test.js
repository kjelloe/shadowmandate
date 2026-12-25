// test/rulings_guarded.test.js — rulings that were built and that no test would have
// missed: an audit took each of them out and the suite stayed green (2026-12-25).

import { test } from "node:test";
import assert from "node:assert/strict";
import { Vector3 } from "three";
import { handPress, firePress, suppressPress, standoffPress, WARN_MS } from "../client/js/hand.js";
import { pixelLookOn } from "../client/js/models.js";
import { apply } from "../engine/reducer.js";
import { buildView } from "../engine/view.js";
import { itemCatalog } from "../engine/combat.js";
import { dropIn } from "../engine/hq.js";
import {
  CMD_ADVANCE_TICK, CMD_DRAW, CMD_USE_ITEM, CMD_MOVE, CMD_SET_STANCE, CMD_STANDOFF_CHOICE,
} from "../engine/commands.js";
import { RULES, makeWorld, placeAgent } from "./helpers.js";
import { openScene, operative, streetView } from "./feel_scene.js";

const items = itemCatalog(RULES.combat);
const [SUPPRESSOR, DISRUPTOR, SIDEARM] = [0, 1, 2], ENGAGE = 0, WITHDRAW = 1;
const viewOf = (state) => buildView(state, 0, RULES.detection);
const tick = (state, n = 1) => { for (let i = 0; i < n; i++) state = apply(state, { type: CMD_ADVANCE_TICK }); return state; };
const refusal = (state) => state.events.find((e) => e.type === "rejected")?.reason ?? null;

function street(gap) {
  const state = makeWorld(), { size } = state;
  state.patrols = [];
  for (let y = 4; y < size - 4; y++) for (let x = 6; x < size - 10; x++) {
    if (![-1, 0, 1, 2, 3].every((d) => state.map.cells[y * size + x + d] === 1)) continue;
    placeAgent(state, { cellX: x, cellY: y });
    placeAgent(state, { agentId: 1, firmId: 1, cellX: x + gap, cellY: y });
    return state;
  }
  throw new Error("no straight street");
}
function standoff() {
  const state = street(1);
  for (const a of state.agents.slice(0, 2)) a.detection = 1;
  const open = tick(state);
  assert.equal(open.standoffs.length, 1);
  return open;
}

test("Q81: whoever is withdrawing takes a new order at once, and keeps his protection from a new standoff", () => {
  let state = standoff();
  const { id } = state.standoffs[0];
  for (const agentId of [0, 1]) state = apply(state, { type: CMD_STANDOFF_CHOICE, agentId, standoffId: id, choice: WITHDRAW });
  state = tick(state);
  assert.equal(viewOf(state).agents[0].withdrawing, 1);
  const me = state.agents[0], here = { x: me.x >> 8, y: me.y >> 8 };
  const free = [[-1, 0], [0, 1], [0, -1], [-1, 1], [-1, -1]].map(([dx, dy]) => ({ x: here.x + dx, y: here.y + dy }))
    .find((c) => ![4, 10].includes(state.map.cells[c.y * state.size + c.x]) && (c.x !== me.targetX >> 8 || c.y !== me.targetY >> 8));
  const moved = apply(state, { type: CMD_MOVE, agentId: 0, cellX: free.x, cellY: free.y });
  assert.equal(refusal(moved), null);
  assert.deepEqual([moved.agents[0].targetX >> 8, moved.agents[0].targetY >> 8], [free.x, free.y]);
  assert.equal(viewOf(moved).agents[0].withdrawing, 1, "an order must not cost him the protection");
  for (const order of [{ type: CMD_SET_STANCE, agentId: 0, stance: 0 }, { type: CMD_DRAW, agentId: 0, slot: SIDEARM }]) {
    assert.equal(refusal(apply(state, order)), null, JSON.stringify(order));
  }
});

test("Q91: the street setting and the landing protection are the same for AI Firms and for people", () => {
  const shot = (shooterAi, targetAi, set) => {
    const state = street(2);
    state.firms[0].isAi = shooterAi; state.firms[1].isAi = targetAi;
    set(state);
    const drawn = tick(apply(state, { type: CMD_DRAW, agentId: 0, slot: SIDEARM }), 3);
    const b = drawn.agents[1];
    return refusal(apply(drawn, { type: CMD_USE_ITEM, agentId: 0, slot: SIDEARM, cellX: b.x >> 8, cellY: b.y >> 8 }));
  };
  const worlds = {
    "free attacks": [() => {}, null],
    "no street attacks": [(s) => { s.streetAttacks = 0; }, "street_attacks_off"],
    "just landed": [(s) => { s.firms[1].protectedUntil = s.tick + 500; }, "target_protected"],
    "connection down": [(s) => { s.firms[1].graceTicks = 500; }, "target_protected"],
  };
  for (const [name, [set, want]] of Object.entries(worlds)) {
    for (const [a, b] of [[0, 0], [0, 1], [1, 0], [1, 1]]) assert.equal(shot(a, b, set), want, `${name}, shooter AI ${a}, target AI ${b}`);
  }
});

test("Q91: an AI Firm is protected after landing like anybody, and loses it by drawing like anybody", () => {
  const left = (isAi) => {
    const state = makeWorld(), firm = state.firms[5];
    firm.isAi = isAi;
    const at = state.buildings.find((b) => b.kind === 0);
    assert.equal(dropIn(state, 5, at.entranceX, at.entranceY, RULES.hq, RULES.agents), null);
    const landed = firm.protectedUntil - state.tick, agent = state.agents.find((a) => a.firmId === 5);
    const drawn = apply(state, { type: CMD_DRAW, agentId: agent.id, slot: SIDEARM });
    return [landed, Math.max(0, drawn.firms[5].protectedUntil - drawn.tick)];
  };
  assert.deepEqual(left(1), left(0));
  assert.deepEqual(left(1), [RULES.hq.landingProtectionTicks, 0]);
});

test("SCENE Q57: the camera looks down at 45 degrees, in all four views", async () => {
  const stage = await openScene({ tiles: new Array(32 * 32).fill(3), size: 32 });
  for (let quarter = 0; quarter < 4; quarter++) {
    for (let i = 0; i < 120; i++) stage.draw(streetView(32, { agents: [operative(16, 16)] }));
    const { camera } = stage.client.inspect(), look = camera.getWorldDirection(new Vector3());
    assert.ok(Math.abs(Math.asin(-look.y) * (180 / Math.PI) - 45) < 0.01, `view ${quarter}: ${Math.asin(-look.y) * (180 / Math.PI)}`);
    stage.client.rotateBy(1);
  }
});

test("SCENE Q102: with a weapon drawn 5.2 cells across on 16:9, and 4.5 on a phone", async () => {
  const across = async (width, height) => {
    const stage = await openScene({ tiles: new Array(32 * 32).fill(3), size: 32, width, height });
    for (let i = 0; i < 120; i++) stage.draw(streetView(32, { agents: [operative(16, 16, { drawn: 3, aim: [] })] }));
    return stage.client.inspect().shownCells;
  };
  assert.ok(Math.abs(await across(1280, 720) - 2.9 * (16 / 9)) < 0.01, "2.9 cells high on a wide screen");
  assert.ok(Math.abs(await across(390, 844) - 4.5) < 0.01, "4.5 cells across on a phone");
});

test("Q56: the pixel look is off until this browser has been told otherwise", () => {
  for (const stored of [null, undefined, "", "0"]) assert.equal(pixelLookOn(stored), false, String(stored));
  assert.equal(pixelLookOn("1"), true);
});

test("Q94: under protection the first press of anything hostile only warns, the second does it", () => {
  const safe = (state) => { state.firms[0].protectedUntil = state.tick + 300; return state; };
  const armedRow = () => {
    const state = tick(apply(street(2), { type: CMD_DRAW, agentId: 0, slot: SIDEARM }), 3);
    return safe(state);
  };
  const target = { kind: "agent", id: 1, cellX: 1, cellY: 1 };
  const presses = {
    draw: ["hand.warn", viewOf(safe(street(2))), (v, armed, now) => handPress(v, items, SIDEARM, armed, now), CMD_DRAW],
    engage: ["hand.warnEngage", viewOf(safe(standoff())), (v, armed, now) => standoffPress(v, ENGAGE, armed, now), CMD_STANDOFF_CHOICE],
    shoot: ["hand.warnFire", viewOf(armedRow()), (v, armed, now) => firePress(v, target, armed, now), CMD_USE_ITEM],
    suppress: ["hand.warnFire", viewOf(safe(street(1))), (v, armed, now) => suppressPress(v, items, armed, now), CMD_USE_ITEM],
  };
  for (const [name, [warnKey, view, press, type]] of Object.entries(presses)) {
    const first = press(view, null, 1000);
    assert.equal(first.command, null, `${name} went at the first press`);
    assert.deepEqual(first.warn, { key: warnKey, seconds: Math.ceil(view.agents[0].protectedTicks / 10) }, name);
    const second = press(view, first.armed, 1500);
    assert.equal(second.command?.type, type, `${name} did not go at the second press`);
    assert.equal(second.warn, null);
    assert.equal(press(view, first.armed, 1000 + WARN_MS).command, null, `${name}: a yes does not last`);
    const bare = { ...view, agents: [{ ...view.agents[0], protectedTicks: 0 }] };
    assert.equal(press(bare, null, 1000).command?.type, type, `${name}: nothing to lose, nothing to ask`);
  }
});

test("Q94: what is not hostile never asks", () => {
  const talk = standoff();
  talk.firms[0].protectedUntil = talk.tick + 300;
  for (const choice of [1, 2]) assert.equal(standoffPress(viewOf(talk), choice, null, 0).command?.choice, choice);
  assert.equal(standoffPress(viewOf(street(3)), ENGAGE, null, 0).command, null, "no standoff, nothing to answer");
  const drawn = apply(street(2), { type: CMD_DRAW, agentId: 0, slot: DISRUPTOR });
  drawn.firms[0].protectedUntil = drawn.tick + 300;
  const view = viewOf(drawn);
  assert.ok(handPress(view, items, DISRUPTOR, null, 0).command, "putting it away");
  assert.ok(firePress(view, { kind: "patrol", cellX: 1, cellY: 1 }, null, 0).command, "a patrol is nobody's operative");
  assert.equal(suppressPress(view, items, null, 0).command, null, SUPPRESSOR);
});
