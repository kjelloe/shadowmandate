// test/aim_by_name.test.js — whoever is named is whoever is hit (S04, S17; D76 Q86, D83 Q134).

import { test } from "node:test";
import assert from "node:assert/strict";
import { apply } from "../engine/reducer.js";
import { hashState } from "../engine/snapshot.js";
import { buildView } from "../engine/view.js";
import { AGENT_ACTIVE, AGENT_DOWNED, AGENT_HELD, AGENT_INSIDE } from "../engine/state.js";
import { CMD_ENTER_AREA, CMD_TAKEDOWN, CMD_USE_ITEM, validate } from "../engine/commands.js";
import { ITEM_DISRUPTOR, ITEM_SIDEARM, ITEM_SUPPRESSOR } from "../engine/combat.js";
import { admitCommand } from "../server/admit.js";
import { makeWorld, placeAgent, runTicks, RULES } from "./helpers.js";

const FULL = RULES.agents.conditionMax, HIT = FULL - RULES.combat.items.sidearm.damage;

// The shooter, 0, and two rivals of different Firms, 1 and 2, on ONE cell beside him.
function crowd(slot = ITEM_SIDEARM) {
  const s = makeWorld(), n = s.size;
  s.patrols = []; s.cameras = []; s.civilians = [];
  for (let y = 8; y < n - 8; y++) for (let x = 8; x < n - 14; x++) {
    if (![...Array(8)].every((_, i) => s.reachable[y * n + x - 1 + i])) continue;
    placeAgent(s, { agentId: 0, firmId: 0, cellX: x, cellY: y });
    for (const id of [1, 2]) placeAgent(s, { agentId: id, firmId: id, cellX: x + 1, cellY: y });
    s.agents[0].drawn = slot === ITEM_SUPPRESSOR ? 0 : slot + 1;
    return { s, x, y };
  }
  throw new Error("no clear row");
}
const use = (s, slot, at) => apply(s, { type: CMD_USE_ITEM, agentId: 0, slot, ...at });
const refusal = (s) => s.events.find((e) => e.type === "rejected")?.reason ?? null;
const conditions = (s) => [1, 2].map((id) => s.agents[id].condition);

test("Q134: of two on one cell the one who is named is hit, whichever it is", () => {
  for (const [target, expected] of [[1, [HIT, FULL]], [2, [FULL, HIT]]]) {
    const { s, x, y } = crowd(), shot = use(s, ITEM_SIDEARM, { targetAgentId: target });
    assert.equal(refusal(shot), null);
    assert.deepEqual(conditions(shot), expected);
    const fired = shot.events.find((e) => e.type === "shotFired");
    assert.deepEqual([fired.targetAgentId, fired.hit, fired.cellX, fired.cellY], [target, 1, x + 1, y]);
  }
});

test("Q134: the suppressor takes the one who is named", () => {
  for (const target of [1, 2]) {
    const { s } = crowd(ITEM_SUPPRESSOR), done = use(s, ITEM_SUPPRESSOR, { targetAgentId: target });
    assert.deepEqual([1, 2].map((id) => done.agents[id].state === AGENT_DOWNED), [target === 1, target === 2]);
  }
});

test("Q134: somebody who lies there stops nothing, and cannot be shot again", () => {
  const { s, x, y } = crowd();
  Object.assign(s.agents[1], { state: AGENT_DOWNED, condition: 0 });
  for (const at of [{ targetAgentId: 2 }, { cellX: x + 1, cellY: y }]) assert.deepEqual(conditions(use(s, ITEM_SIDEARM, at)), [0, HIT]);
  const again = use(s, ITEM_SIDEARM, { targetAgentId: 1 });
  assert.equal(refusal(again), "target_down");
  assert.equal(hashState(again), hashState(s), "a refusal costs nothing");
  s.agents[2].state = AGENT_DOWNED;
  assert.equal(use(s, ITEM_SIDEARM, { cellX: x + 1, cellY: y }).events.find((e) => e.type === "shotFired").hit, 0);
});

test("Q134: a protected operative shields nobody but himself", () => {
  const { s } = crowd();
  s.firms[1].protectedUntil = 500;
  assert.deepEqual(conditions(use(s, ITEM_SIDEARM, { targetAgentId: 2 })), [FULL, HIT]);
  assert.equal(refusal(use(s, ITEM_SIDEARM, { targetAgentId: 1 })), "target_protected");
  const aim = buildView(s, 0, RULES.detection).agents[0].aim;
  assert.deepEqual(aim.map(({ id, blocked }) => [id, blocked]), [[1, "target_protected"], [2, null]]);
});

test("the shot goes to where he is now, not to where he was seen", () => {
  const { s, x, y } = crowd();
  s.agents[2].x += 256;
  assert.deepEqual(conditions(use(s, ITEM_SIDEARM, { targetAgentId: 2, cellX: x + 1, cellY: y })), [FULL, HIT]);
  s.agents[2].x += 256;
  assert.equal(refusal(use(s, ITEM_SIDEARM, { targetAgentId: 2 })), "out_of_range");
});

// An order without a name comes from a page of before; the game has none of its own.
test("by place alone it works while it is plain who is meant; between two the engine does not choose", () => {
  const { s, x, y } = crowd(), at = { cellX: x + 1, cellY: y };
  const unclear = use(s, ITEM_SIDEARM, at);
  assert.equal(refusal(unclear), "which_target");
  assert.equal(hashState(unclear), hashState(s));
  s.agents[1].x += 512;
  assert.deepEqual(conditions(use(s, ITEM_SIDEARM, at)), [FULL, HIT]);
  assert.equal(use(s, ITEM_SIDEARM, { cellX: x, cellY: y + (s.reachable[(y + 1) * s.size + x] ? 1 : 0) }).agents[0].itemReadyTick > 0, true, "into the empty street: a miss");
});

test("D68: naming somebody he cannot see tells him nothing about where that one is", () => {
  const { s, x } = crowd();
  const far = { x: (x > 32 ? 4 : 58) * 256 + 128 };
  const answers = [
    () => {}, (a) => Object.assign(a, far), (a) => Object.assign(a, { ...far, state: AGENT_DOWNED }), (a) => { a.state = AGENT_HELD; },
    (a) => Object.assign(a, { state: AGENT_INSIDE, insideBuildingId: 0 }), (a) => { a.insideAreaId = 0; }, (a) => { a.state = 0; },
  ].map((change) => { const t = crowd().s; change(t.agents[2]); return refusal(use(t, ITEM_SIDEARM, { targetAgentId: 2 })); });
  assert.equal(answers[0], null);
  assert.deepEqual([...new Set(answers.slice(1))], ["no_target"]);
  assert.equal(refusal(use(s, ITEM_SIDEARM, { targetAgentId: 4000 })), "no_target");
  assert.equal(refusal(use(s, ITEM_SIDEARM, { targetAgentId: 0 })), "no_target");
});

test("the disruptor goes to the patrol that is named, where it is now", () => {
  const { s, x, y } = crowd(ITEM_DISRUPTOR), patrol = (id, px) => ({ id, districtId: 0, x: px, y, route: [], routeIdx: 0, targetX: -1, targetY: -1, alertTicks: 0, stunnedUntil: 0 });
  s.patrols = [patrol(0, x + 2), patrol(1, x - 1)];
  const stunned = (t) => t.patrols.map((p) => p.stunnedUntil > t.tick);
  assert.deepEqual(stunned(use(s, ITEM_DISRUPTOR, { patrolId: 0, cellX: x, cellY: y })), [true, false]);
  assert.equal(refusal(use(s, ITEM_DISRUPTOR, { patrolId: 9 })), "no_target");
});

test("a name is a number, and the server lets it through", () => {
  const order = { type: CMD_USE_ITEM, agentId: 0, slot: ITEM_SIDEARM };
  assert.ok(validate({ ...order, targetAgentId: 1 }) && validate({ ...order, patrolId: 1 }) && validate({ ...order, cellX: 1, cellY: 1 }));
  for (const wrong of [{}, { targetAgentId: "1" }, { targetAgentId: 1.5, cellX: 1, cellY: 1 }, { patrolId: null }, { cellX: 1 }]) assert.ok(!validate({ ...order, ...wrong }), JSON.stringify(wrong));
  const { s } = crowd();
  assert.equal(admitCommand({ ...order, targetAgentId: 2 }, 0, { state: s }).command.targetAgentId, 2);
  for (const more of [{ targetAgentId: 2 }, { guardId: 1 }]) {
    assert.deepEqual(admitCommand({ type: CMD_TAKEDOWN, agentId: 0, ...more }, 0, { state: s }).command, { type: CMD_TAKEDOWN, agentId: 0, ...more });
  }
  assert.ok(!validate({ type: CMD_TAKEDOWN, agentId: 0, guardId: "0" }));
});

// ── In a compound ──────────────────────────────────────────────────────────

// 0, 1 and 2 in one compound, the two rivals on one cell beside him, every guard far away.
function indoors() {
  const { s } = crowd(), site = s.sites[0];
  for (const id of [0, 1, 2]) Object.assign(s.agents[id], { x: site.cellX * 256 + 128, y: site.cellY * 256 + 128, drawn: 0 });
  const w = [0, 1, 2].reduce((at, agentId) => apply(at, { type: CMD_ENTER_AREA, agentId }), s);
  for (const id of [1, 2]) w.agents[id].areaCol += 1;
  w.areas[0].guards.forEach((g) => Object.assign(g, { x: 1, y: 1 }));
  return w;
}
const takedown = (s, more = {}) => apply(s, { type: CMD_TAKEDOWN, agentId: 0, ...more });

test("Q134: a takedown takes the one who is named, and nobody when it is not plain who is meant", () => {
  for (const target of [1, 2]) {
    const done = takedown(indoors(), { targetAgentId: target });
    assert.equal(refusal(done), null);
    assert.deepEqual([1, 2].map((id) => done.agents[id].state === AGENT_DOWNED), [target === 1, target === 2]);
  }
  assert.equal(refusal(takedown(indoors())), "which_target");
  const alone = indoors();
  alone.agents[1].areaCol += 5;
  assert.equal(takedown(alone).agents[2].state, AGENT_DOWNED);
  assert.equal(refusal(takedown(alone, { targetAgentId: 1 })), "no_target");
});

test("Q134: with a guard in reach as well, the name says which; a guard who faces him is no target", () => {
  const w = indoors(), a = w.agents[0], [guard] = w.areas[0].guards;
  Object.assign(guard, { x: a.areaCol - 1, y: a.areaRow, facing: 2 });
  assert.equal(takedown(w, { targetAgentId: 2 }).agents[2].state, AGENT_DOWNED);
  const down = takedown(w, { guardId: guard.id });
  assert.ok(down.areas[0].guards[0].downedUntil > down.tick && down.agents[2].state === AGENT_ACTIVE);
  guard.facing = 0;
  assert.equal(refusal(takedown(w, { guardId: guard.id })), "no_target");
  assert.equal(refusal(takedown(w, { guardId: 77 })), "no_target");
});

test("a run of them: the same seed and the same names give the same fight", () => {
  const fight = () => {
    let { s } = crowd();
    for (let i = 0; i < 6; i++) s = runTicks(use(s, ITEM_SIDEARM, { targetAgentId: 1 + (i % 2) }), apply, RULES.combat.items.sidearm.ticks);
    return hashState(s);
  };
  assert.equal(fight(), fight());
});
