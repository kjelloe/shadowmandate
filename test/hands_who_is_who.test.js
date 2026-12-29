// test/hands_who_is_who.test.js — a man on the ground, and whoever kneels by him, say nothing about
// who is a person (D68, D90; S04, S11). The same scene twice, and the only difference is whose
// Firm is an AI's: what the one it is about and an onlooker are sent must be the same to the letter.

import { test } from "node:test";
import assert from "node:assert/strict";
import { World } from "../server/world.js";
import { CMD_CAPTURE, CMD_DISCONNECT, CMD_MOVE } from "../engine/commands.js";
import { AGENT_DOWNED, AGENT_HELD } from "../engine/state.js";
import { makeWorld, placeAgent, RULES, SEATS } from "./helpers.js";

const VICTIM = 12, CAPTOR = 4, LOOKS_ON = 13, OTHER = 9;

function row(state) {
  const n = state.size;
  for (let y = 8; y < n - 8; y++) for (let x = 8; x < n - 14; x++) {
    if ([...Array(10)].every((_, i) => state.reachable[y * n + x - 3 + i])) return { x, y };
  }
  throw new Error("no clear row");
}
const { x, y } = row(makeWorld());

// Everything two seats are sent from the first hand on him to the last.
function sent(ai, meanwhile) {
  const world = new World({ id: "w", seed: 4711, size: 64, rules: RULES, ledger: null, now: () => 1_000_000, ...SEATS(1, { ai }) });
  world.start = () => {};
  Object.assign(world.state, { patrols: [], cameras: [], civilians: [] });
  world.state.firms.forEach((f) => { f.aiNextDeployTick = 1e9; f.aiOffset = 0; });
  const got = [];
  for (const id of [VICTIM, LOOKS_ON]) world.seat(id, (m) => got.push([id, m]));
  placeAgent(world.state, { agentId: 0, firmId: VICTIM, cellX: x, cellY: y });
  Object.assign(world.state.agents[0], { state: AGENT_DOWNED, condition: 0 });
  placeAgent(world.state, { agentId: 1, firmId: CAPTOR, cellX: x + 1, cellY: y });
  placeAgent(world.state, { agentId: 2, firmId: LOOKS_ON, cellX: x + 4, cellY: y });
  // The AI's own next move is how it plays, not what is sent; the order is given for both.
  world.run({ type: CMD_CAPTURE, agentId: 1, targetAgentId: 0 });
  assert.ok(world.state.events.some((e) => e.type === "handsStarted"));
  for (let i = 0; i < RULES.combat.downed.captureTicks; i++) { if (i === 9) meanwhile(world); world.tick(); }
  return { got: JSON.stringify(got), state: world.state.agents[0].state, world };
}

test("D68: whoever takes a prisoner looks the same as a person and as an AI, to the end of it", () => {
  const [one, other] = [sent([CAPTOR], () => {}), sent([OTHER], () => {})];
  assert.equal(one.world.state.firms[CAPTOR].isAi, 1);
  assert.equal(other.world.state.firms[CAPTOR].isAi, 0);
  assert.deepEqual([one.state, other.state], [AGENT_HELD, AGENT_HELD]);
  assert.match(one.got, /"atHands":1/, "the onlooker sees him kneel");
  assert.match(one.got, /"inHands":\[\{"act":"capture"/, "and the other is told how far he is");
  assert.equal(one.got, other.got);
});

test("D68, D31: his connection drops in the middle of it, and neither of them can tell", () => {
  const drop = (world) => world.run({ type: CMD_DISCONNECT, firmId: CAPTOR });
  assert.equal(sent([OTHER], drop).got, sent([OTHER], () => {}).got);
});

test("the comparison has teeth: a captor who steps away is told apart", () => {
  const step = (world) => world.run({ type: CMD_MOVE, agentId: 1, cellX: x + 2, cellY: y });
  assert.notEqual(sent([OTHER], step).got, sent([OTHER], () => {}).got);
});
