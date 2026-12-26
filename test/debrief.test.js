// test/debrief.test.js — what a sortie completed is in its debrief and in the career of
// whoever played it (S05, S10, D82).

import { test } from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import { CMD_DROP_IN } from "../engine/commands.js";
import { KIND_COURIER, STAGE_RETURN } from "../engine/contracts.js";
import { hashState } from "../engine/snapshot.js";
import { World } from "../server/world.js";
import { SaveFile } from "../server/save.js";
import { cellToWorld } from "../shared/fixedmath.js";
import { connect, hostedServer, tempDir, until } from "./live_server.js";
import { RULES, SEATS } from "./helpers.js";

// His man stands beside the tent with the package, at the door it is for, and the dropship
// comes in 40 ticks. The world tick does the rest.
function lastStep(state, firmId) {
  const agent = state.agents.find((a) => a.firmId === firmId && a.state === 1);
  const hq = state.hqs.find((h) => h.firmId === firmId);
  const job = state.contractPool.find((c) => c.kind === KIND_COURIER && !c.contested && c.acceptedBy < 0);
  const to = state.sites.find((s) => s.id === job.siteIdB);
  Object.assign(job, { acceptedBy: firmId, reservedBy: firmId, stage: STAGE_RETURN });
  Object.assign(agent, { x: cellToWorld(to.cellX), y: cellToWorld(to.cellY), route: [], routeIdx: 0, contractIds: [job.id], carryKind: 1, carryRef: job.id });
  Object.assign(hq, { cellX: to.cellX, cellY: to.cellY, evacActive: 1, evacTicks: 40 });
  state.firms[firmId].state = 2;
  state.patrols = [];
}

test("D82: over a real socket: a contract completed in the field is in the debrief and in his career", async (t) => {
  const dir = tempDir(t), first = await hostedServer(t, {}, dir), he = await connect(first.port);
  const { firmId, token } = he.welcome;
  assert.equal(he.welcome.briefing.ledger.contractsCompleted, 0);
  he.send({ type: "dropZones" });
  const { auto } = await he.next("dropZones");
  he.send({ type: "command", command: { type: CMD_DROP_IN, firmId, cellX: auto.cellX, cellY: auto.cellY } });
  await until("the landing", () => he.got.find((m) => m.view?.agents?.length));
  await first.stop();

  const file = new SaveFile(join(dir, "ledger.world-sample.json")), save = file.load(() => null);
  lastStep(save.state, firmId);
  file.write({ ...save, hash: hashState({ ...save.state, rules: RULES }) });

  const second = await hostedServer(t, {}, dir), back = await connect(second.port, token);
  assert.equal(second.said(), "", "the test needs its own scene to be loaded");
  const { debrief, ledger } = await back.next("debrief");
  assert.deepEqual([debrief.contractsCompleted, debrief.completedByKind[KIND_COURIER]], [1, 1]);
  assert.deepEqual([ledger.contractsCompleted, ledger.completedByKind, ledger.sorties], [1, [1, 0, 0, 0, 0, 0], 1]);
  back.socket.close();
  const again = (await connect(second.port, token)).welcome.briefing.ledger;
  assert.deepEqual([again.contractsCompleted, again.completedByKind], [1, [1, 0, 0, 0, 0, 0]], "HISTORY reads it here");
});

test("D82: the next sortie counts from nothing, and an AI Firm's jobs are counted for nobody", () => {
  const world = new World({ id: "w", seed: 4711, size: 64, rules: RULES, ledger: null, now: () => 1_000_000, ...SEATS(3) });
  world.start = () => {};
  const told = [];
  world.sendDebrief = (firmId, debrief) => told.push([firmId, debrief.contractsCompleted, debrief.completedByKind]);
  const sortie = (work) => {
    const { cellX, cellY } = world.dropZones()[0];
    world.submit({ type: CMD_DROP_IN, firmId: 7, cellX, cellY });
    world.tick();
    if (work) lastStep(world.state, 7);
    else { world.state.hqs.find((h) => h.firmId === 7).evacActive = 1; world.state.firms[7].state = 2; }
    for (let i = 0; i < 45; i++) world.tick();
  };
  world.seats.set(7, { send: () => {}, close: () => {}, person: null });
  sortie(true);
  sortie(false);
  assert.deepEqual(told, [[7, 1, [1]], [7, 0, []]]);

  Object.assign(world.state.firms[1], { state: 1 });
  world.count([{ type: "contractCompleted", firmId: 1, kind: 0 }, { type: "contractCompleted", firmId: 7, kind: 2 }]);
  assert.deepEqual([[...world.completedFor], [...world.completedKindFor]], [[[7, 1]], [[7, [0, 0, 1]]]]);
});
