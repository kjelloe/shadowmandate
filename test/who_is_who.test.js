// test/who_is_who.test.js — nobody can tell a person's Firm from an AI's by anything
// he is sent (D68, D80/Q106; S07, S11). What is left is how each of them plays.

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { World } from "../server/world.js";
import { LedgerStore } from "../server/ledger.js";
import { drawSeating, seatSecret } from "../server/seating.js";
import { apply } from "../engine/reducer.js";
import { CMD_DISCONNECT, CMD_DROP_IN, CMD_RECONNECT, CMD_RESUME, CMD_SEAT_FIRMS, CMD_USE_ITEM, validate } from "../engine/commands.js";
import { hashState } from "../engine/snapshot.js";
import { hashStateLocal } from "./fixture_hash.js";
import { MAX_FIRMS } from "../engine/state.js";
import { stepStandoffs } from "../engine/standoff.js";
import { stepAiFirms } from "../engine/ai_firms.js";
import { cellToWorld } from "../shared/fixedmath.js";
import { RULES, makeWorld, SEATS } from "./helpers.js";

const NAMES = RULES.firms.firms.map((f) => f.id);
const SEEDS = [4711, 90210, 7];
const draw = (secret, more = {}) => drawSeating({ secret, worldId: "w", season: 1, firms: MAX_FIRMS,
  names: NAMES, aiCount: 3, ...more });
const secrets = (n) => [...Array(n)].map((_, i) => `secret number ${i} of a test`);

function host(t, more = {}) {
  const dir = mkdtempSync(join(tmpdir(), "sm-who-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const open = (extra = {}) => {
    const ledger = new LedgerStore(join(dir, "ledger.json"), { startingBank: 200 });
    const world = new World({ id: "w", seed: 4711, size: 48, rules: RULES, ledger, aiCount: 3,
      now: () => 1_000_000, ...more, ...extra });
    world.start = () => {};
    return world;
  };
  return { open, world: open() };
}
const aiOf = (world) => world.state.firms.filter((f) => f.isAi).map((f) => f.id);
function hello(world, token = null) {
  const got = [], send = (m) => got.push(m);
  return { ...world.join(token, send), got, send };
}

// ── The draw ───────────────────────────────────────────────────────────────

test("Q106: there is a name for every Firm, and no two alike", () => {
  assert.equal(NAMES.length, MAX_FIRMS);
  assert.deepEqual(NAMES, [...NAMES.keys()], "a name's id is its place in the list");
  assert.equal(new Set(RULES.firms.firms.map((f) => f.name)).size, MAX_FIRMS);
});

test("Q106: over many secrets every seat and every name is an AI's equally often", () => {
  const N = 3200, seats = Array(MAX_FIRMS).fill(0), names = Array(MAX_FIRMS).fill(0);
  const first = Array(MAX_FIRMS).fill(0);
  for (const secret of secrets(N)) {
    const { ai, names: given } = draw(secret);
    assert.equal(new Set(ai).size, 3);
    assert.deepEqual([...given].sort((a, b) => a - b), NAMES);
    for (const id of ai) { seats[id] += 1; names[given[id]] += 1; }
    first[ai[0]] += 1;       // whose temperament is the first in the data
  }
  // Chi-square, 15 degrees of freedom: 37.7 is passed by chance once in a thousand. The
  // secrets are fixed, so this never passes or fails by luck.
  const chi = (counts, expected) => counts.reduce((sum, n) => sum + (n - expected) ** 2 / expected, 0);
  assert.ok(chi(seats, N * 3 / MAX_FIRMS) < 37.7, `seats: ${seats}`);
  assert.ok(chi(names, N * 3 / MAX_FIRMS) < 37.7, `names: ${names}`);
  assert.ok(chi(first, N / MAX_FIRMS) < 37.7, `temperaments: ${first}`);
});

test("Q106: the draw follows the secret, the world and the season, and nothing a player is sent", () => {
  assert.deepEqual(draw("a secret of some length"), draw("a secret of some length"));
  for (const other of [draw("another secret, as long"), draw("a secret of some length", { season: 2 }),
    draw("a secret of some length", { worldId: "x" })]) {
    assert.notDeepEqual(other, draw("a secret of some length"));
  }
  const world = (seatSecret, seed = 4711) => new World({ id: "w", seed, size: 48, rules: RULES, ledger: null, seatSecret });
  const who = (w) => w.state.firms.map((f) => [f.isAi, f.nameId, f.aiPersonality]);
  assert.deepEqual(who(world("a secret of some length")), who(world("a secret of some length", 7)),
    "the seed of the city is sent to everybody");
  const unset = [...Array(6)].map(() => JSON.stringify(who(world(undefined))));
  assert.ok(new Set(unset).size > 1, "without a secret of its own every server draws the same");
});

test("Q106: a secret that is too short stops the server; none at all is a random one", () => {
  assert.throws(() => seatSecret({ SEAT_SECRET: "short" }), /SEAT_SECRET/);
  assert.equal(seatSecret({ SEAT_SECRET: "sixteen or longer" }), "sixteen or longer");
  assert.notEqual(seatSecret({}), seatSecret({}));
  assert.ok(seatSecret({}).length >= 32);
});

// ── The engine's half: an input, once, before anybody plays ────────────────

test("Q106: seating is one command, taken once, and a replay needs nothing but the log", (t) => {
  const { world } = host(t);
  const { state, commandLog } = world;
  assert.equal(commandLog[0].type, CMD_SEAT_FIRMS);
  assert.ok(validate(commandLog[0]));
  assert.ok(state.firms.every((f) => f.nameId >= 0));
  assert.equal(aiOf(world).length, 3);
  assert.deepEqual(state.firms.filter((f) => f.isAi).map((f) => f.aiPersonality).sort(), [0, 1, 2], "one of each temperament");

  const again = apply(state, commandLog[0]);
  assert.equal(again.events[0].type, "rejected");
  assert.equal(hashState(again), hashState(state));
  for (const wrong of [{ names: null }, { names: [...NAMES.slice(1), 1.5] }, { ai: null }, { ai: [{ firmId: 0 }] }]) {
    assert.ok(!validate({ ...commandLog[0], ...wrong }), JSON.stringify(wrong));
  }

  const start = world.base;
  const p = hello(world), zone = world.dropZones()[0];
  world.submit({ type: CMD_DROP_IN, firmId: p.firmId, cellX: zone.cellX, cellY: zone.cellY });
  for (let i = 0; i < 400; i++) world.tick();
  let replay = start;
  for (const command of world.commandLog) {
    if (command.type === 1) replay = stepAiFirms(replay, RULES, apply).state;
    replay = apply(replay, command);
  }
  assert.equal(hashState(replay), world.stateHash());
  assert.equal(hashStateLocal(replay), world.stateHash());
});

test("Q106: two worlds that differ only in who is who do not hash alike", () => {
  const s = makeWorld({ size: 48 });
  const seated = (more) => apply(s, { type: CMD_SEAT_FIRMS, names: NAMES,
    ai: [{ firmId: 5, personality: 1, deployTick: 90, offset: 4 }], ...more });
  const hashes = [seated({}), seated({ names: [1, 0, ...NAMES.slice(2)] }),
    seated({ ai: [{ firmId: 5, personality: 1, deployTick: 90, offset: 3 }] }),
    seated({ ai: [{ firmId: 6, personality: 1, deployTick: 90, offset: 4 }] })];
  assert.equal(new Set(hashes.map(hashState)).size, 4);
  for (const state of hashes) assert.equal(hashState(state), hashStateLocal(state));
});

// ── Over a season, and a restart ───────────────────────────────────────────

test("Q106: a restart keeps who is who, and moves when the AI Firms land", (t) => {
  const { open, world } = host(t, { seatSecret: "the same at every start" });
  const who = (w) => w.state.firms.map((f) => [f.isAi, f.nameId, f.aiPersonality]);
  const landings = (w) => w.state.firms.filter((f) => f.isAi).map((f) => f.aiNextDeployTick);
  const after = open();
  assert.deepEqual(who(after), who(world));
  assert.notDeepEqual(landings(after), landings(world), "whoever lands at the same tick twice is an AI's");
});

test("Q106: a save from before this never makes an AI's Firm of one that is kept for a person", (t) => {
  for (const secret of secrets(30)) {
    const { open, world } = host(t, { seatSecret: secret });
    const { ledger } = world;
    delete ledger.data.worlds.w.seating;
    ledger.data.worlds.w.kept = Object.fromEntries([...Array(10).keys()].map((i) => [i + 3, `person ${i}`]));
    ledger.save();
    assert.ok(aiOf(open()).every((id) => id < 3 || id > 12));
  }
});

test("Q106: a new season seats everybody again, whoever is connected is told where", (t) => {
  let moved = 0, stayedAi = 0;
  for (const secret of secrets(12)) {
    const { world } = host(t, { seatSecret: secret });
    const [a, b, gone] = [hello(world), hello(world), hello(world)];
    world.unseat(gone.firmId, gone.send);
    const before = aiOf(world), names = world.state.firms.map((f) => f.nameId);
    world.rotateSeason();
    stayedAi += aiOf(world).filter((id) => before.includes(id)).length;
    assert.notDeepEqual(world.state.firms.map((f) => f.nameId), names);
    for (const p of [a, b]) {
      const [rotated, welcome] = p.got.slice(-2);
      assert.deepEqual([rotated.type, welcome.type], ["seasonRotated", "welcome"]);
      assert.ok(world.holdsSeat(welcome.firmId, p.send));
      assert.equal(welcome.view.firm.id, welcome.firmId);
      assert.ok(!world.state.firms[welcome.firmId].isAi, "a person was put on an AI's Firm");
      assert.equal(hello(world, p.issued.token).firmId, welcome.firmId, "and it is his when he comes back");
      if (welcome.firmId !== p.firmId) moved += 1;
    }
    if (hello(world, gone.issued.token).firmId !== gone.firmId) moved += 1;
  }
  assert.ok(moved >= 24, `${moved} of 36 got another number`);
  assert.ok(stayedAi <= 18, `${stayedAi} of 36 AI Firms kept their number`);
});

// ── What a seat receives ───────────────────────────────────────────────────

// Every field of whatever is sent, as path -> the kinds of value seen there.
function shape(value, path = "", out = new Map()) {
  if (value && typeof value === "object") {
    for (const [k, v] of Object.entries(value)) shape(v, `${path}.${Array.isArray(value) ? "*" : k}`, out);
    if (!Object.keys(value).length) (out.get(path) ?? out.set(path, new Set()).get(path)).add("empty");
  } else {
    const kind = typeof value === "number" && value < 0 ? "negative" : value === null ? "null" : typeof value;
    (out.get(path) ?? out.set(path, new Set()).get(path)).add(kind);
  }
  return out;
}

// Two rivals in plain sight of the watcher, landed by the same command. Then the same
// world again with the only difference being which of the two is a person's.
function watched(seed, swapped) {
  const world = new World({ id: "w", seed, size: 64, rules: RULES, ledger: null, now: () => 1_000_000,
    ...SEATS(3, { ai: swapped ? [9, 1, 2] : [4, 1, 2] }) });
  world.start = () => {};
  const got = [];
  world.seat(12, (m) => got.push(m));
  for (const firmId of [12, 4, 9]) {
    const zone = world.dropZones().find((z) => world.state.hqs.every((h) =>
      Math.abs(h.cellX - z.cellX) + Math.abs(h.cellY - z.cellY) > 16));
    world.run({ type: CMD_DROP_IN, firmId, cellX: zone.cellX, cellY: zone.cellY });
  }
  const at = (firmId) => world.state.agents.find((a) => a.firmId === firmId);
  const spot = { x: at(12).x, y: at(12).y };
  const near = [[1, 0], [-1, 0], [0, 1], [0, -1], [2, 0], [-2, 0], [0, 2], [0, -2]].map(([dx, dy]) =>
    ({ x: spot.x + cellToWorld(dx) - 128, y: spot.y + cellToWorld(dy) - 128 }));
  Object.assign(at(4), near[0]); Object.assign(at(9), near[1]);
  world.state.firms[12].knownRivalHqs = world.state.hqs.map((h) => h.id);
  return { world, got };
}

test("D68: a person's Firm and an AI's are told apart by no field of anything that is sent", () => {
  for (const seed of SEEDS) {
    const [one, other] = [watched(seed, false), watched(seed, true)];
    for (const { world } of [one, other]) assert.equal(world.viewFor(12).rivals.length, 2);
    assert.equal(one.world.state.firms[4].isAi, 1);
    assert.equal(other.world.state.firms[4].isAi, 0);
    const said = ({ world }) => [world.viewFor(12), world.briefingFor(12), world.standing(), world.pulse(),
      world.welcomeFor(12), world.districtSummary(12)];
    // The whole of it, to the letter: nothing sent depends on which of the two it is.
    assert.deepEqual(said(one), said(other));
    // And from their own seats: nobody finds a field that only one of them has.
    const { world } = one;
    const ofAi = shape(world.viewFor(4)), ofPerson = shape(world.viewFor(9));
    for (const path of [".firm.nameId", ".firm.id", ".firm.tierUnlocked", ".firm.reputation", ".hq.condition"]) {
      assert.deepEqual(ofAi.get(path), ofPerson.get(path), path);
    }
    const rows = world.viewFor(12).firms;
    assert.deepEqual(shape(rows.find((f) => f.id === 4)), shape(rows.find((f) => f.id === 9)));
    assert.ok(rows.every((f) => f.nameId >= 0), "a Firm without a name");
    assert.deepEqual(new Set(rows.map((f) => f.tier)), new Set([1]), "somebody began with a tier");
  }
});

// Firm 4 is a person's in one of the two worlds and Firm 9 in the other; the other one
// of the pair is an AI's. The landing is over. Whatever happens to the person happens in
// both, so all that is sent to Firm 12 must be the same to the letter.
function pairOfWorlds(seed, happens) {
  return [false, true].map((swapped) => {
    const { world, got } = watched(seed, swapped);
    for (const f of world.state.firms) f.protectedUntil = 0;
    world.state.patrols = [];
    happens(world, world.state.firms[4].isAi ? 9 : 4);
    got.length = 0;
    world.broadcast(world.state.events);
    return { world, sent: JSON.stringify([got, world.briefingFor(12), world.standing(), world.pulse(), world.welcomeFor(12)]) };
  });
}
const agentOf = (world, firmId) => world.state.agents.find((a) => a.firmId === firmId);

test("Q113: a person whose connection drops, and a restart, change nothing that a rival is sent", () => {
  const happenings = {
    "his connection drops": (w, person) => w.run({ type: CMD_DISCONNECT, firmId: person }),
    "and somebody aims at both": (w, person) => {
      Object.assign(agentOf(w, 12), { drawn: 3, itemReadyTick: 0 });
      w.run({ type: CMD_DISCONNECT, firmId: person });
    },
    "a restart, and he is back first": (w, person) => {
      agentOf(w, 12).drawn = 3;
      w.run({ type: CMD_RESUME });
      w.run({ type: CMD_RECONNECT, firmId: person });
    },
  };
  for (const seed of SEEDS) for (const [what, happens] of Object.entries(happenings)) {
    const [one, other] = pairOfWorlds(seed, happens);
    assert.equal(one.sent, other.sent, what);
    const view = one.world.viewFor(12);
    assert.deepEqual(view.rivals.map((r) => r.protected), [0, 0], `${what}: the mark is for landings`);
    if (agentOf(one.world, 12).drawn) assert.equal(view.agents[0].aim.length, 2, "the test needs both of them in his sights");
  }
});

test("Q113: in a standoff neither of the two is told by anything that the other one is a person", () => {
  for (const seed of SEEDS) for (const left of [false, true]) {
    // Firm 12 faces Firm 4: a person in one world, an AI in the other.
    const [one, other] = pairOfWorlds(seed, (w, person) => {
      const [me, them, third] = [12, 4, 9].map((id) => agentOf(w, id));
      Object.assign(them, { x: me.x + 256, y: me.y, detection: 1 });
      Object.assign(me, { detection: 1 });
      Object.assign(third, { x: cellToWorld(2), y: cellToWorld(2) });
      stepStandoffs(w.state, RULES.standoff, RULES.detection, RULES.agents);
      if (left) w.run({ type: CMD_DISCONNECT, firmId: person });
      else w.state.events = [];
    });
    assert.ok(one.world.viewFor(12).standoff, "the test needs them in a standoff");
    assert.equal(one.sent, other.sent, left ? "and his connection drops" : "a standoff");
  }
});

test("Q113: a shot at him is refused all the same, in the same word for every kind of shield", () => {
  const shields = {
    landing: (w) => { w.state.firms[4].protectedUntil = w.state.tick + 100; },
    "a dropped connection": (w) => w.run({ type: CMD_DISCONNECT, firmId: 4 }),
    "a restart": (w) => w.run({ type: CMD_RESUME }),
  };
  const answers = Object.entries(shields).map(([what, set]) => {
    const { world } = watched(4711, true), me = agentOf(world, 12), them = agentOf(world, 4);
    for (const f of world.state.firms) f.protectedUntil = 0;
    Object.assign(them, { x: me.x + 256, y: me.y });
    agentOf(world, 9).x = cellToWorld(2);
    world.state.map = { ...world.state.map, cells: world.state.map.cells.map(() => 0) };
    set(world);
    Object.assign(agentOf(world, 12), { drawn: 3, itemReadyTick: 0 });
    const events = world.run({ type: CMD_USE_ITEM, agentId: me.id, slot: 2, cellX: them.x >> 8, cellY: them.y >> 8 });
    assert.equal(agentOf(world, 4).condition, 100, what);
    return JSON.stringify(events.map((e) => world.eventFor(e, 12)));
  });
  assert.match(answers[0], /target_protected/);
  assert.deepEqual(new Set(answers).size, 1, answers.join("\n"));
});

test("D68: whoever is raided is not told by whom, because only AI Firms raid", () => {
  const world = new World({ id: "w", seed: 4711, size: 48, rules: RULES, ledger: null, ...SEATS(3) });
  for (const type of ["raidIncoming", "raidDispatched", "raidSucceeded", "raidEnded"]) {
    const sent = world.eventFor({ type, raidId: 1, firmId: 5, byFirmId: 0, targetKind: 0 }, 5);
    assert.deepEqual(sent, { type, raidId: 1, firmId: 5, targetKind: 0 });
  }
});

test("D96, Q180: whoever is looted is sent the sum and not by whom, an AI Firm or a person; the looter is sent all of it", () => {
  const world = new World({ id: "w", seed: 4711, size: 48, rules: RULES, ledger: null, ...SEATS(3) });
  const looted = { type: "cacheLooted", firmId: 5, amount: 3 };
  for (const byFirmId of [0, 7]) {
    assert.notEqual(world.state.firms[0].isAi, world.state.firms[7].isAi, "the test needs one of each");
    assert.deepEqual(world.eventFor({ ...looted, byFirmId }, 5), looted);
    assert.deepEqual(world.eventFor({ ...looted, byFirmId }, byFirmId), { ...looted, byFirmId });
  }
});

test("Q106: the tick an AI Firm acts on is not its number", () => {
  const phases = new Set(), other = [];
  for (const secret of secrets(12)) {
    const world = new World({ id: "w", seed: 4711, size: 48, rules: RULES, ledger: null, seatSecret: secret });
    world.start = () => {};
    world.seat(world.freeFirm().id, () => {});
    const cadence = RULES.ai_firms.decisionCadence;
    const seen = new Set();
    for (const f of world.state.firms.filter((x) => x.isAi)) { f.aiNextDeployTick = 0; seen.add(f.id); }
    for (let i = 0; i < cadence * 2 && seen.size; i++) {
      const { tick } = world.state;
      for (const e of world.tick()) {
        if (e.type !== "firmDeployed" || !seen.delete(e.firmId)) continue;
        const phase = tick % cadence;
        phases.add(phase);
        if ((phase + e.firmId) % cadence !== 0) other.push(e.firmId);
      }
    }
  }
  assert.ok(phases.size >= 7, [...phases].join());
  assert.ok(other.length >= 20, `${other.length} of 36`);
});
