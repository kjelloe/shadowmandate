// test/admit.test.js — what a seat may put on the queue (S11, server/admit.js).
//
// Each case here was replayed against the unfixed server first: forged ticks
// moved the world, a forged dormancy frame jumped it days, and a drop-in was
// believed about its own tier.

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { World } from "../server/world.js";
import { LedgerStore } from "../server/ledger.js";
import { admitCommand, CLIENT_FIELDS, SERVER_ONLY } from "../server/admit.js";
import {
  validate, CMD_ADVANCE_TICK, CMD_DORMANCY_TICK, CMD_DISCONNECT, CMD_RECONNECT, CMD_SEAT_FIRMS, CMD_RESUME, CMD_FALL_ASLEEP, CMD_DROP_IN, CMD_MOVE, CMD_BUY_ITEM, CMD_EXTRACT,
  CMD_USE_ITEM, CMD_DRAW, CMD_HOLSTER,
} from "../engine/commands.js";
import { hasLineOfSight } from "../engine/detection.js";
import { RULES, SEATS, placeAgent, quietCell } from "./helpers.js";

function hosted() {
  const dir = mkdtempSync(join(tmpdir(), "sm-admit-"));
  const store = new LedgerStore(join(dir, "ledger.json"), { startingBank: 200 });
  const world = new World({ id: "admit", seed: 4711, size: 64, rules: RULES, ledger: store, ...SEATS(2) });
  const seat = world.state.firms.find((f) => !f.isAi).id;
  return { world, store, seat, done: () => rmSync(dir, { recursive: true, force: true }) };
}

test("the pump's own commands are refused from a seat", () => {
  const { world, store, seat, done } = hosted();
  // A seat that could send its own disconnect would buy 120 seconds of grace.
  for (const raw of [{ type: CMD_ADVANCE_TICK }, { type: CMD_DORMANCY_TICK, elapsedMs: 259_200_000 },
    { type: CMD_DISCONNECT, firmId: seat }, { type: CMD_RECONNECT, firmId: seat },
    { type: CMD_SEAT_FIRMS, names: [0], ai: [], dice: [1, 2, 3, 4] }, { type: CMD_RESUME }, { type: CMD_FALL_ASLEEP }]) {
    assert.ok(validate(raw), "the forged frame must be WELL-FORMED, or this tests nothing");
    assert.deepEqual(admitCommand(raw, seat, world, store), { error: "server_only" });
  }
  assert.deepEqual([...SERVER_ONLY].sort(), [CMD_ADVANCE_TICK, CMD_DORMANCY_TICK, CMD_DISCONNECT, CMD_RECONNECT,
    CMD_SEAT_FIRMS, CMD_RESUME, CMD_FALL_ASLEEP].sort());
  done();
});

test("a drop-in is carried out with the STORED ledger, never the client's", () => {
  const { world, store, seat, done } = hosted();
  const zone = world.dropZones()[0];
  const forged = { type: CMD_DROP_IN, firmId: seat, cellX: zone.cellX, cellY: zone.cellY,
    ledger: { tierUnlocked: 4, reputation: 999, recognition: 999, completedThisTier: 9 } };
  const { command } = admitCommand(forged, seat, world, store);
  assert.equal(command.ledger, undefined);
  const { state } = world;
  world.submit(command); world.drain();
  assert.deepEqual([world.state.firms[seat].state, world.state.firms[seat].tierUnlocked, world.state.firms[seat].reputation], [1, 1, 0]);
  world.state = state;

  // And the other half: saved progress DOES come back (it never did — nothing
  // injected a ledger, so a restart silently returned every Firm to tier 1).
  // Through the store's own writer: `get()` hands back a fresh record for a
  // Firm it has never saved, so poking that object would test nothing.
  store.applyDebrief(world.id, { firmId: seat, tierUnlocked: 3, reputationDelta: 41 }, 0);
  const again = admitCommand({ type: CMD_DROP_IN, firmId: seat, cellX: zone.cellX, cellY: zone.cellY },
    seat, world, store).command;
  world.submit(again); world.drain();
  const firm = world.state.firms[seat];
  assert.equal(firm.tierUnlocked, 3);
  assert.equal(firm.reputation, 41);
  done();
});

test("the bank comes from the store, and unknown fields do not survive", () => {
  const { world, store, seat, done } = hosted();
  const zone = world.dropZones()[0];
  world.submit(admitCommand({ type: CMD_DROP_IN, firmId: seat, cellX: zone.cellX, cellY: zone.cellY },
    seat, world, store).command);
  world.drain();
  const agent = world.state.agents.find((a) => a.firmId === seat);
  const { command } = admitCommand(
    { type: CMD_BUY_ITEM, agentId: agent.id, itemIdx: 0, bank: 1_000_000, smuggled: true },
    seat, world, store);
  for (const key of Object.keys(command)) assert.ok(CLIENT_FIELDS.includes(key), `unexpected field ${key}`);
  world.submit(command); world.drain();
  const played = world.commandLog.at(-1);
  assert.deepEqual([played.type, played.bank, played.smuggled], [CMD_BUY_ITEM, 200, undefined]);
  done();
});

// A shooter in a seat and somebody of another Firm `distance` cells away in the
// clear, plus a way to send raw frames through admission.
function shootout(distance) {
  const { world, store, seat, done } = hosted();
  const other = world.state.firms.find((f) => f.id !== seat && !f.isAi).id;
  const s = world.state;
  const from = quietCell(s);
  const to = [[1, 0], [0, 1], [-1, 0], [0, -1]]
    .map(([dx, dy]) => ({ x: from.x + dx * distance, y: from.y + dy * distance }))
    .find((c) => s.reachable[c.y * s.size + c.x] && hasLineOfSight(s.map, from.x, from.y, c.x, c.y));
  assert.ok(to, "no clear shot from the quiet cell");
  const [shooter, target] = s.agents.filter((a) => a.state === 0).slice(-2);
  placeAgent(s, { agentId: shooter.id, firmId: seat, cellX: from.x, cellY: from.y });
  placeAgent(s, { agentId: target.id, firmId: other, cellX: to.x, cellY: to.y });
  const send = (raw) => {
    const { command, error } = admitCommand({ agentId: shooter.id, ...raw }, seat, world, store);
    assert.equal(error, undefined, "admission must stay generic — the ENGINE refuses");
    world.submit(command);
  };
  const shoot = () => send({ type: CMD_USE_ITEM, slot: 2, cellX: to.x, cellY: to.y });
  const target_ = () => world.state.agents[target.id];
  return { world, shooter, other, send, shoot, target: target_, done };
}
const reasons = (events) => [...new Set(events.filter((e) => e.type === "rejected").map((e) => e.reason))];

test("a seat spamming draw, holster and shots gets one shot per cadence window", () => {
  const { world, shooter, send, shoot, target, done } = shootout(2);
  const { drawTicks } = RULES.combat.hand;
  const window = RULES.combat.items.sidearm.ticks;
  const events = [];
  for (let i = 0; i < drawTicks + window * 2; i++) {
    for (let n = 0; n < 5; n++) {
      send({ type: CMD_DRAW, slot: 2 });
      shoot();
      // Holstering and drawing again must not be a way to reload.
      if (n < 4 && i > drawTicks) { send({ type: CMD_HOLSTER }); }
    }
    events.push(...world.tick());
  }
  const shots = events.filter((e) => e.type === "shotFired" && e.agentId === shooter.id);
  assert.ok(shots.length >= 1 && shots.length <= 2, `${shots.length} shots in two windows`);
  assert.equal(target().condition,
    RULES.agents.conditionMax - shots.length * RULES.combat.items.sidearm.damage);
  done();
});

test("a seat that keeps the trigger down fires at exactly the rate in the data", () => {
  const { world, shooter, send, shoot, target, done } = shootout(2);
  const window = RULES.combat.items.sidearm.ticks;
  const events = [];
  send({ type: CMD_DRAW, slot: 2 });
  for (let i = 0; i < RULES.combat.hand.drawTicks + window * 2; i++) {
    for (let n = 0; n < 5; n++) shoot();
    events.push(...world.tick());
  }
  assert.equal(events.filter((e) => e.type === "shotFired" && e.agentId === shooter.id).length, 2);
  assert.deepEqual(reasons(events), ["item_not_ready"]);
  assert.equal(target().condition, RULES.agents.conditionMax - 2 * RULES.combat.items.sidearm.damage);
  done();
});

test("a seat cannot fire holstered, nor further than the data allows", () => {
  const near = shootout(2);
  const holstered = [];
  for (let i = 0; i < 30; i++) { near.shoot(); holstered.push(...near.world.tick()); }
  assert.deepEqual(reasons(holstered), ["weapon_holstered"]);
  assert.equal(near.target().condition, RULES.agents.conditionMax);
  near.done();

  const far = shootout(RULES.combat.items.sidearm.range + 1);
  far.send({ type: CMD_DRAW, slot: 2 });
  const events = [...far.world.tick(), ...far.world.tick()];
  for (let i = 0; i < 30; i++) { far.shoot(); events.push(...far.world.tick()); }
  assert.deepEqual(reasons(events), ["out_of_range"]);
  assert.equal(far.target().condition, RULES.agents.conditionMax);
  far.done();
});

test("a seat acts only as itself", () => {
  const { world, store, seat, done } = hosted();
  const rival = world.state.firms.find((f) => f.id !== seat).id;
  assert.deepEqual(admitCommand({ type: CMD_EXTRACT, firmId: rival }, seat, world, store),
    { error: "not_your_firm" });
  assert.deepEqual(admitCommand({ type: CMD_MOVE, agentId: 99999, cellX: 1, cellY: 1 }, seat, world, store),
    { error: "not_your_agent" });
  assert.deepEqual(admitCommand({ type: 9999 }, seat, world, store), { error: "invalid_command" });
  done();
});

test("D68: the season message to a seat carries no archive", () => {
  const { world, seat, done } = hosted();
  const got = [];
  world.seat(seat, (m) => got.push(m));
  world.rotateSeason();
  const msg = got.find((m) => m.type === "seasonRotated");
  assert.ok(msg, "the seat was never told the season rotated");
  const wire = JSON.stringify(msg);
  assert.ok(!wire.includes("isAi"), "the human/AI split crossed the wire");
  assert.deepEqual(Object.keys(msg), ["type", "closed", "opened"]);
  assert.ok(!wire.includes("standings"), "every Firm's ledger crossed the wire");
  done();
});
