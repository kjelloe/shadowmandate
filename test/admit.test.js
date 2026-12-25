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
  validate, CMD_ADVANCE_TICK, CMD_DORMANCY_TICK, CMD_DROP_IN, CMD_MOVE, CMD_BUY_ITEM, CMD_EXTRACT,
  CMD_USE_ITEM,
} from "../engine/commands.js";
import { hasLineOfSight } from "../engine/detection.js";
import { RULES, placeAgent, quietCell } from "./helpers.js";

function hosted() {
  const dir = mkdtempSync(join(tmpdir(), "sm-admit-"));
  const store = new LedgerStore(join(dir, "ledger.json"), { startingBank: 200 });
  const world = new World({ id: "admit", seed: 4711, size: 64, rules: RULES, ledger: store, aiCount: 2 });
  const seat = world.state.firms.find((f) => !f.isAi).id;
  return { world, store, seat, done: () => rmSync(dir, { recursive: true, force: true }) };
}

test("the pump's own commands are refused from a seat", () => {
  const { world, store, seat, done } = hosted();
  for (const raw of [{ type: CMD_ADVANCE_TICK }, { type: CMD_DORMANCY_TICK, elapsedMs: 259_200_000 }]) {
    assert.ok(validate(raw), "the forged frame must be WELL-FORMED, or this tests nothing");
    assert.deepEqual(admitCommand(raw, seat, world, store), { error: "server_only" });
  }
  assert.deepEqual([...SERVER_ONLY].sort(), [CMD_ADVANCE_TICK, CMD_DORMANCY_TICK].sort());
  done();
});

test("a drop-in carries the STORED ledger, never the client's", () => {
  const { world, store, seat, done } = hosted();
  const zone = world.dropZones()[0];
  const forged = { type: CMD_DROP_IN, firmId: seat, cellX: zone.cellX, cellY: zone.cellY,
    ledger: { tierUnlocked: 4, reputation: 999, recognition: 999, completedThisTier: 9 } };
  const { command } = admitCommand(forged, seat, world, store);
  assert.equal(command.ledger.tierUnlocked, 1);
  assert.equal(command.ledger.reputation, 0);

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
  assert.equal(command.bank, 200);
  assert.equal(command.smuggled, undefined);
  for (const key of Object.keys(command)) {
    assert.ok(CLIENT_FIELDS.includes(key) || key === "bank", `unexpected field ${key}`);
  }
  done();
});

test("a seat spamming well-formed shots gets one effect per cadence window", () => {
  const { world, store, seat, done } = hosted();
  const other = world.state.firms.find((f) => f.id !== seat && !f.isAi).id;
  const s = world.state;
  const from = quietCell(s);
  const to = [[2, 0], [0, 2], [-2, 0], [0, -2]].map(([dx, dy]) => ({ x: from.x + dx, y: from.y + dy }))
    .find((c) => s.reachable[c.y * s.size + c.x] && hasLineOfSight(s.map, from.x, from.y, c.x, c.y));
  assert.ok(to, "no clear shot from the quiet cell");
  const [shooter, target] = s.agents.filter((a) => a.state === 0).slice(-2);
  placeAgent(s, { agentId: shooter.id, firmId: seat, cellX: from.x, cellY: from.y });
  placeAgent(s, { agentId: target.id, firmId: other, cellX: to.x, cellY: to.y });

  const raw = { type: CMD_USE_ITEM, agentId: shooter.id, slot: 2, cellX: to.x, cellY: to.y };
  const window = RULES.combat.items.sidearm.ticks;
  const events = [];
  for (let i = 0; i < window * 2; i++) {
    for (let n = 0; n < 5; n++) {
      const { command, error } = admitCommand(raw, seat, world, store);
      assert.equal(error, undefined, "admission must stay generic — the ENGINE refuses");
      world.submit(command);
    }
    events.push(...world.tick());
  }
  const shots = events.filter((e) => e.type === "shotFired" && e.agentId === shooter.id);
  const refused = events.filter((e) => e.type === "rejected" && e.reason === "item_not_ready");
  assert.equal(shots.length, 2, `${window * 2 * 5} commands over two windows`);
  assert.equal(refused.length, window * 2 * 5 - 2);
  assert.equal(world.state.agents[target.id].condition,
    RULES.agents.conditionMax - 2 * RULES.combat.items.sidearm.damage);
  done();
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
  assert.ok(!wire.includes("standings"), "every Firm's ledger crossed the wire");
  done();
});
