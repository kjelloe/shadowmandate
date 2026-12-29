// test/refusals_say_no_more.test.js — a refusal tells no more than the view does (D68, FX-1; S04, S06,
// S08, S11). Every order that names somebody or something he may not know of, given in worlds that
// differ only in what he cannot see: the answers must be the same to the letter.

import { test } from "node:test";
import assert from "node:assert/strict";
import { World } from "../server/world.js";
import { admitCommand } from "../server/admit.js";
import * as CMD from "../engine/commands.js";
import { AGENT_ABSENT, AGENT_ACTIVE, AGENT_DOWNED, AGENT_HELD, AGENT_INSIDE } from "../engine/state.js";
import { makeWorld, placeAgent, quietCell, reachableDestination, RULES, SEATS } from "./helpers.js";

const ME = 5, THEM = 9, here = quietCell(makeWorld()), far = reachableDestination(makeWorld(), here, 40);
const near = reachableDestination(makeWorld(), here, 1);
assert.ok(Math.abs(far.x - here.x) + Math.abs(far.y - here.y) > 10, "far enough not to be seen");

function city(change = () => {}) {
  const world = new World({ id: "w", seed: 4711, size: 64, rules: RULES, ledger: null, now: () => 1_000_000, ...SEATS(0) });
  world.start = () => {};
  Object.assign(world.state, { patrols: [], cameras: [], beams: [], civilians: [] });
  world.seat(ME, () => true);
  placeAgent(world.state, { agentId: 0, firmId: ME, cellX: here.x, cellY: here.y });
  placeAgent(world.state, { agentId: 1, firmId: THEM, cellX: far.x, cellY: far.y });
  world.tick();
  change(world.state);
  return world;
}
function answer(world, order) {
  const { command, error } = admitCommand(order, ME, world);
  return error ?? world.play(command).find((e) => e.type === "rejected")?.reason ?? "ok";
}
const said = (order, changes) => [...new Set(changes.map((change) => answer(city(change), order)))];
const him = (more) => (s) => { Object.assign(s.agents[1], more); };

test("about a man he cannot see there is one answer: up, down, in custody, indoors, nobody", () => {
  const states = [AGENT_ACTIVE, AGENT_DOWNED, AGENT_HELD, AGENT_ABSENT].map((state) => him({ state }));
  states.push(him({ state: AGENT_INSIDE, insideBuildingId: 2 }), him({ insideAreaId: 0 }));
  states.push((s) => { s.agents[1].state = AGENT_DOWNED; s.firms[THEM].protectedUntil = 1e6; });
  for (const type of [CMD.CMD_CAPTURE, CMD.CMD_RESCUE]) assert.deepEqual(said({ type, agentId: 0, targetAgentId: 1 }, states), ["no_target"]);
  assert.deepEqual(said({ type: CMD.CMD_USE_ITEM, agentId: 0, slot: 0, targetAgentId: 1 }, states), ["no_target"]);
  // One he does see he is told about.
  const beside = (more) => (s) => { Object.assign(placeAgent(s, { agentId: 1, firmId: THEM, cellX: near.x, cellY: near.y }), more); };
  assert.deepEqual(said({ type: CMD.CMD_CAPTURE, agentId: 0, targetAgentId: 1 }, [beside({})]), ["not_downed"]);
  assert.deepEqual(said({ type: CMD.CMD_CAPTURE, agentId: 0, targetAgentId: 1 }, [beside({ state: AGENT_DOWNED })]), ["ok"]);
});

test("whose a rival's man is in custody, and whether there is one, bail does not say", () => {
  const states = [AGENT_ACTIVE, AGENT_HELD, AGENT_ABSENT].map((state) => him({ state }));
  assert.deepEqual(said({ type: CMD.CMD_PAY_BAIL, firmId: ME, agentId: 1 }, states), ["not_your_agent"]);
  assert.deepEqual(said({ type: CMD.CMD_SURRENDER, agentId: 1 }, states), ["not_your_agent"]);
});

test("a standoff between two others is not there for him", () => {
  const between = (s) => { s.standoffs.push({ id: 3, agentA: 1, agentB: 2, ticksLeft: 50, choiceA: -1, choiceB: -1 }); };
  assert.deepEqual(said({ type: CMD.CMD_STANDOFF_CHOICE, agentId: 0, standoffId: 3, choice: 1 }, [() => {}, between]), ["no_such_standoff"]);
});

test("a job that is not on his board: taken, free, another's, of a higher tier or not there at all", () => {
  const job = (more) => (s) => {
    const c = s.contractPool.find((x) => x.reservedBy !== ME && !s.offers.some((o) => o.firmId === ME && (o.teaserId === x.id || o.contractIds.includes(x.id))));
    Object.assign(c, { id: 9000, contested: 0, contestedBy: [], runs: [], reservedBy: -1, acceptedBy: -1, tier: 1, ...more });
  };
  const changes = [() => {}, job({}), job({ reservedBy: THEM }), job({ reservedBy: THEM, acceptedBy: THEM, stage: 1 }), job({ tier: 3 }),
    job({ contested: 1, contestedBy: [THEM] }), job({ contested: 1, contestedBy: [THEM], tier: 3 })];
  assert.deepEqual(said({ type: CMD.CMD_ACCEPT_CONTRACT, agentId: 0, contractId: 9000 }, changes), ["not_offered_to_you"]);
  // The one shown in grey he is told about.
  const world = city(), { teaserId } = world.state.offers.find((o) => o.firmId === ME);
  assert.ok(teaserId >= 0);
  assert.equal(answer(world, { type: CMD.CMD_ACCEPT_CONTRACT, agentId: 0, contractId: teaserId }), "tier_locked");
});

test("a job that is not his cannot be given up, whoever has it", () => {
  const theirs = (s) => { Object.assign(s.contractPool[0], { id: 9000, acceptedBy: THEM, reservedBy: THEM, stage: 1 }); };
  assert.equal(said({ type: CMD.CMD_ABANDON_CONTRACT, agentId: 0, contractId: 9000 }, [() => {}, theirs]).length, 1);
});

test("a patrol he cannot see: whether it is there and whether somebody put it out", () => {
  const patrol = (more) => (s) => { s.patrols = [{ ...makeWorld().patrols[0], x: far.x, y: far.y, stunnedUntil: 0, ...more }]; };
  const changes = [() => {}, patrol({ id: 4 }), patrol({ id: 4, stunnedUntil: 1e6 })];
  assert.equal(said({ type: CMD.CMD_LIFT_CREDENTIAL, agentId: 0, patrolId: 4 }, changes).length, 1);
  assert.equal(said({ type: CMD.CMD_USE_ITEM, agentId: 0, slot: 1, patrolId: 4 }, changes).length, 1);
});

test("a junction box he cannot see: whether somebody has cut it", () => {
  const cut = (cutUntil) => (s) => { Object.assign(s.junctions[0], { cellX: far.x, cellY: far.y, cutUntil }); };
  assert.equal(said({ type: CMD.CMD_CUT_JUNCTION, agentId: 0, junctionId: makeWorld().junctions[0].id }, [cut(0), cut(1e6)]).length, 1);
});
