// test/disruptor_charge.test.js — the disruptor holds three charges, and one comes back at a time
// (S04; D95/Q181, Q183). Through the commands a seat can send.

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { World } from "../server/world.js";
import { LedgerStore } from "../server/ledger.js";
import { SaveFile } from "../server/save.js";
import { apply } from "../engine/reducer.js";
import { hashState } from "../engine/snapshot.js";
import { hashStateLocal } from "./fixture_hash.js";
import { mirrorState } from "../engine/mirror.js";
import { buildView } from "../engine/view.js";
import { redropAgent } from "../engine/hq.js";
import { ITEM_DISRUPTOR, ITEM_SIDEARM } from "../engine/combat.js";
import { findDropZones } from "../engine/citygen.js";
import { AGENT_ACTIVE, AGENT_HELD } from "../engine/state.js";
import { CMD_DRAW, CMD_DROP_IN, CMD_HOLSTER, CMD_USE_ITEM } from "../engine/commands.js";
import { centralDropZone, makeWorld, placeAgent, runTicks, RULES, SEATS } from "./helpers.js";

const SPEC = RULES.combat.items.disruptor;
const { charges: FULL, ticks: BUSY } = SPEC, BACK = SPEC.refillTicks / FULL;
const { drawTicks, holsterTicks } = RULES.combat.hand;

// An open street with nobody in it who could disturb, and one patrol beside him to shoot at.
function range({ drawn = true } = {}) {
  let s = makeWorld();
  s.map = { ...s.map, cells: s.map.cells.map(() => 1) };
  Object.assign(s, { cameras: [], beams: [], civilians: [] });
  s.patrols = [{ id: 0, districtId: 0, x: 31, y: 30, offX: 0, offY: 0, facing: 0, route: [], routeIdx: 0, targetX: -1, targetY: -1, alertTicks: 0, stunnedUntil: 1_000_000 }];
  placeAgent(s, { agentId: 0, firmId: 0, cellX: 30, cellY: 30 });
  placeAgent(s, { agentId: 1, firmId: 1, cellX: 32, cellY: 30 });
  if (drawn) s = tick(apply(s, { type: CMD_DRAW, agentId: 0, slot: ITEM_DISRUPTOR }), drawTicks);
  return s;
}
const tick = (s, n = 1) => runTicks(s, apply, n);
const shoot = (s, at = { patrolId: 0 }) => apply(s, { type: CMD_USE_ITEM, agentId: 0, slot: ITEM_DISRUPTOR, ...at });
const refusal = (s) => s.events.find((e) => e.type === "rejected")?.reason ?? null;
const fired = (s) => s.events.some((e) => e.type === "shotFired");
const look = (s, firmId) => buildView(s, firmId, RULES.detection);
const own = (s, firmId = 0) => look(s, firmId).agents[0].disruptor;
function empty(s = range()) {
  for (let i = 0; i < FULL; i++) { if (i) s = tick(s, BUSY); s = shoot(s); assert.ok(fired(s), `shot ${i + 1}`); }
  return s;
}

test("Q181: it holds some, each comes back in a whole number of ticks, and nothing else has charges yet", () => {
  assert.ok(FULL > 1 && Number.isInteger(BACK) && BACK > (FULL - 1) * BUSY, "the tests below need it to run dry");
  assert.ok(BACK > SPEC.stunTicks, "Q183: or one patrol is out for as long as somebody stands beside it");
  const others = Object.entries(RULES.combat.items).filter(([key]) => key !== "disruptor");
  for (const [key, spec] of others) assert.equal(spec.charges, undefined, `${key} has none yet (WH-3)`);
});

test("Q181: three shots at the old pace, and the fourth is refused for a reason of its own", () => {
  const s = tick(empty(), BUSY);
  const no = shoot(s);
  assert.equal(refusal(no), "no_charge");
  assert.ok(!fired(no));
  assert.deepEqual(own(no), own(s), "a refusal costs nothing");
  assert.equal(no.agents[0].itemReadyTick, s.agents[0].itemReadyTick);
});

test("Q181: busy hands are named first: that is the shorter wait", () => {
  assert.equal(refusal(shoot(tick(empty()))), "item_not_ready");
});

test("Q181: they come back one at a time, counted from the first shot, and never more than three", () => {
  let s = shoot(range());
  assert.deepEqual(own(s), { charges: FULL - 1, of: FULL, nextIn: BACK });
  s = tick(s, BACK - 1);
  assert.deepEqual(own(s), { charges: FULL - 1, of: FULL, nextIn: 1 });
  s = tick(s);
  assert.deepEqual(own(s), { charges: FULL, of: FULL, nextIn: 0 });
  assert.deepEqual(own(tick(s, 5 * BACK)), { charges: FULL, of: FULL, nextIn: 0 });

  s = empty();
  const gone = (FULL - 1) * BUSY;
  assert.deepEqual(own(s), { charges: 0, of: FULL, nextIn: BACK - gone });
  s = tick(s, BACK - gone - 1);
  assert.equal(refusal(shoot(s)), "no_charge", "a tick early");
  s = shoot(tick(s));
  assert.ok(fired(s));
  assert.deepEqual(own(s), { charges: 0, of: FULL, nextIn: BACK }, "the one that came back is spent, and the next takes as long as any");
  assert.deepEqual(own(tick(s, SPEC.refillTicks)), { charges: FULL, of: FULL, nextIn: 0 });
});

test("Q181: whoever fires as fast as he can gets three and then waits for each", () => {
  let s = range(), shots = 0;
  for (let i = 0; i < 6000; i++) { s = shoot(s); shots += fired(s); s = tick(s); }
  assert.equal(shots, FULL + Math.floor(5999 / BACK));
});

test("Q181: a miss is a use, and putting it away brings nothing back", () => {
  let s = shoot(range(), { cellX: 30, cellY: 32 });
  assert.equal(s.events.find((e) => e.type === "shotFired").hit, 0);
  assert.equal(own(s).charges, FULL - 1);
  s = tick(s, BUSY);
  const kept = own(s);
  s = apply(s, { type: CMD_HOLSTER, agentId: 0 });
  assert.deepEqual(own(s), kept);
  s = tick(s, holsterTicks);
  s = tick(apply(s, { type: CMD_DRAW, agentId: 0, slot: ITEM_DISRUPTOR }), drawTicks);
  assert.deepEqual(own(s), { ...kept, nextIn: kept.nextIn - holsterTicks - drawTicks });
});

test("Q181: the sidearm neither needs a charge nor spends one", () => {
  let s = tick(empty(), BUSY);
  const left = own(s);
  s = tick(apply(s, { type: CMD_DRAW, agentId: 0, slot: ITEM_SIDEARM }), drawTicks + holsterTicks);
  s = apply(s, { type: CMD_USE_ITEM, agentId: 0, slot: ITEM_SIDEARM, cellX: 30, cellY: 32 });
  assert.ok(fired(s));
  assert.equal(own(s).charges, left.charges);
  assert.equal(own(s).nextIn, left.nextIn - drawTicks - holsterTicks);
});

test("Q181: only he is told: a rival who sees him learns nothing of it, and neither does his record", () => {
  const s = shoot(range());
  const seen = look(s, 1);
  const him = seen.rivals.find((r) => r.id === 0);
  assert.ok(him, "the test needs him seen");
  assert.ok(!("disruptor" in him));
  const full = structuredClone(s);
  full.agents[0].disruptorFullTick = 0;
  assert.deepEqual(look(full, 1), seen, "his charges change nothing in another's view");
  for (const e of s.events) assert.ok(!Object.keys(e).some((k) => /charge/i.test(k)), e.type);
});

test("Q181: it is state: in both hashes, a copy of its own, and turned with the mirror", () => {
  const before = range(), hash = hashState(before), s = shoot(before);
  assert.equal(hashState(before), hash);
  assert.equal(own(before).charges, FULL);
  const other = structuredClone(s);
  other.agents[0].disruptorFullTick -= 1;
  assert.notEqual(hashState(other), hashState(s));
  assert.notEqual(hashStateLocal(other), hashStateLocal(s));
  assert.equal(hashStateLocal(s), hashState(s));
  assert.equal(mirrorState(s).agents[0].disruptorFullTick, s.agents[0].disruptorFullTick);
});

test("Q181: whoever lands or is dropped in again starts with all of them", () => {
  let s = makeWorld();
  const { cellX, cellY } = centralDropZone(s, findDropZones(s, RULES.citygen));
  for (const a of s.agents) a.disruptorFullTick = 900;
  s = apply(s, { type: CMD_DROP_IN, firmId: 0, cellX, cellY });
  assert.deepEqual(own(s), { charges: FULL, of: FULL, nextIn: 0 });
  Object.assign(s.agents[0], { state: AGENT_HELD, firmId: 0, disruptorFullTick: 900 });
  assert.equal(redropAgent(s, 0, RULES.hq, RULES.combat, RULES.agents), null);
  assert.equal(s.agents.find((a) => a.firmId === 0 && a.state === AGENT_ACTIVE).disruptorFullTick, 0);
});

test("Q181: a restart of the server keeps what is left and the time to the next", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "sm-charge-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const start = () => {
    const world = new World({ id: "w", seed: 4711, size: 64, rules: RULES, now: () => 1_800_000_000_000,
      ledger: new LedgerStore(join(dir, "ledger.json"), { startingBank: 200, say: () => {} }),
      saves: new SaveFile(join(dir, "world.json"), () => {}), ...SEATS(3) });
    world.start = () => {};
    return world;
  };
  const world = start();
  placeAgent(world.state, { agentId: 0, firmId: 0, cellX: 30, cellY: 30 });
  world.state.agents[0].disruptorFullTick = world.state.tick + 2 * BACK + 7;
  world.base = world.state;
  world.commandLog = [];
  world.save();
  const again = start();
  assert.deepEqual(own(again.state), { charges: 0, of: FULL, nextIn: 7 });
  assert.equal(hashState(again.state), hashState(world.state));
});
