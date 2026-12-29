// test/kept_a_week.test.js — how long a Firm is kept for somebody who stays away, and what
// becomes of it (S10, S11, D86/Q143).

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { World } from "../server/world.js";
import { LedgerStore } from "../server/ledger.js";
import { hqOf, leadAgent } from "../engine/hq.js";
import { AGENT_DOWNED, AGENT_HELD, AGENT_INSIDE } from "../engine/state.js";
import { CMD_ACTIVATE_EVAC, CMD_DROP_IN, CMD_ENTER_AREA, CMD_ENTER_BUILDING } from "../engine/commands.js";
import { cellToWorld } from "../shared/fixedmath.js";
import { RULES, SEATS } from "./helpers.js";

const HUMANS = 13, DAY = 86_400_000, KEPT = RULES.server.firmKeptDays * DAY;
const PERIOD = RULES.season.population.updateSeconds * 1000;

function host(t) {
  const dir = mkdtempSync(join(tmpdir(), "sm-week-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  let clock = 1_800_000_000_000;
  const open = () => {
    const ledger = new LedgerStore(join(dir, "ledger.json"), { startingBank: 200 });
    const world = new World({ id: "w", seed: 4711, size: 48, rules: RULES, ledger, now: () => clock, ...SEATS(3) });
    world.start = () => {};
    return { ledger, world };
  };
  const h = {
    dir, ...open(),
    later: (ms) => { clock += ms; },
    ticks: (n) => { for (let i = 0; i < n; i++) { clock += 100; h.world.tick(); } },
    restart: () => Object.assign(h, open()),
    hello(person = {}) {
      const got = [], send = (m) => { got.push(m); };
      const { firmId, issued, error } = h.world.join(person.token ?? null, send);
      return error ? { error } : { ...person, ...issued, firmId, send, got };
    },
    land(person) {
      const zone = h.world.autoDropZone(person.firmId);
      h.world.submit({ type: CMD_DROP_IN, firmId: person.firmId, cellX: zone.cellX, cellY: zone.cellY });
      h.world.tick();
      assert.equal(h.world.state.firms[person.firmId].state, 1, "he did not land");
      return person;
    },
    leave: (person) => h.world.unseat(person.firmId, person.send),
    goHome(person) {
      const { state } = h.world;
      state.hqs = state.hqs.filter((q) => q.firmId !== person.firmId);
      for (const a of state.agents) if (a.firmId === person.firmId) a.state = 0;
      state.firms[person.firmId].state = 0;
      h.leave(person);
    },
    played() { const p = h.land(h.hello()); h.goHome(p); return p; },
    fill() { return [...Array(HUMANS)].map(() => h.played()); },
  };
  return h;
}

test("Q143: a full world has room again when somebody has been away for seven days, and not an hour before", (t) => {
  const h = host(t), first = h.played();
  h.later(DAY);
  for (let i = 1; i < HUMANS; i++) h.played();
  assert.equal(h.hello().error, "world_full");
  assert.equal(h.world.standing().population, "full");
  h.later(KEPT - DAY - 3_600_000);
  assert.equal(h.hello().error, "world_full");
  h.later(3_600_000);
  assert.notEqual(h.world.standing().population, "full", "it says it is full, and lets people in");
  const stranger = h.hello();
  assert.equal(stranger.firmId, first.firmId, "the only one who has been away that long");
  assert.equal(h.hello().error, "world_full", "one place, not thirteen");
});

test("Q143: while another Firm is free nobody loses his, however long he is away", (t) => {
  const h = host(t), away = [...Array(HUMANS - 1)].map(() => h.played());
  h.later(20 * DAY);
  const visitor = h.hello();
  assert.ok(!away.some((p) => p.firmId === visitor.firmId));
  h.leave(visitor);
  for (const p of away) {
    const back = h.hello(p);
    assert.equal(back.firmId, p.firmId);
    h.leave(back);
  }
});

test("Q143: the days are counted from when he was last connected", (t) => {
  const h = host(t), all = h.fill(), he = all[5];
  h.later(KEPT - DAY);
  h.leave(h.hello(he));                            // he only looked
  h.later(DAY);
  const given = [...Array(HUMANS)].map(() => h.hello().firmId);
  assert.equal(given.filter((id) => id !== undefined).length, HUMANS - 1);
  assert.ok(!given.includes(he.firmId));
  assert.equal(h.hello(he).firmId, he.firmId);
});

test("Q143: whoever is connected is not away, though he landed weeks ago", (t) => {
  const h = host(t), he = h.hello();
  h.land(he);
  for (let i = 1; i < HUMANS; i++) h.played();
  h.later(3 * KEPT);
  for (let i = 1; i < HUMANS; i++) assert.notEqual(h.hello().firmId, he.firmId);
  assert.equal(h.hello().error, "world_full");
});

test("Q143, D80: he comes back to another Firm with his career; bank and tier stayed with the old one", (t) => {
  const h = host(t), all = h.fill(), he = all[0], { person } = h.ledger.whoIs(he.token, "w");
  h.ledger.applyDebrief("w", { firmId: he.firmId, banked: 300, tierUnlocked: 3, recognition: 9 }, 5, person);
  h.later(KEPT);
  const strangers = [];
  for (let i = 0; i < 3; i++) strangers.push(h.hello());
  const heir = strangers.find((s) => s.firmId === he.firmId);
  assert.ok(heir, "the one away longest is the first to go");
  assert.deepEqual([h.world.ledgerOf(heir.firmId).bank, h.world.ledgerOf(heir.firmId).tierUnlocked], [500, 3]);
  assert.deepEqual([h.world.ledgerOf(heir.firmId).recognition, h.world.ledgerOf(heir.firmId).sorties], [0, 0]);
  const back = h.hello(he);
  assert.notEqual(back.firmId, he.firmId);
  assert.ok(h.world.holdsSeat(heir.firmId, heir.send));
  assert.deepEqual([h.world.ledgerOf(back.firmId).recognition, h.world.ledgerOf(back.firmId).sorties], [9, 1]);
});

test("Q143: his news are not told to whoever gets the Firm", (t) => {
  const h = host(t), all = h.fill();
  for (const p of all) h.ledger.tellLater("w", p.firmId, { debrief: { firmId: p.firmId, banked: 1 }, sortieLost: true });
  h.later(KEPT);
  const heir = h.hello();
  assert.notEqual(heir.firmId, undefined, "the test needs an heir");
  assert.equal(h.world.takeDebrief(heir.firmId), null);
  assert.equal(h.world.briefingFor(heir.firmId).sortieLost, false);
});

test("Q143: nobody took it after all, and he has it still", (t) => {
  const h = host(t), all = h.fill();
  h.later(KEPT);
  const looked = h.hello();
  h.leave(looked);
  const he = all.find((p) => p.firmId === looked.firmId);
  assert.equal(h.hello(he).firmId, he.firmId);
});

test("Q143: over a restart the days go on; a ledger from before counts from its first start", (t) => {
  const h = host(t);
  h.fill();
  h.later(KEPT - DAY);
  h.restart();
  assert.equal(h.hello().error, "world_full");
  h.later(DAY);
  h.restart();
  assert.ok(h.hello().firmId !== undefined, "a server that is restarted every week never has room");

  const old = host(t), path = join(old.dir, "ledger.json");
  old.fill();
  const file = JSON.parse(readFileSync(path, "utf8"));
  delete file.worlds.w.away;
  writeFileSync(path, JSON.stringify(file));
  old.later(20 * DAY);
  old.restart();
  assert.equal(old.hello().error, "world_full", "it cannot know, so it starts to count");
  old.later(KEPT);
  assert.ok(old.hello().firmId !== undefined);
});

test("Q143: a server that dies while he is connected does not count from the last time he had left", (t) => {
  const h = host(t), all = h.fill();
  h.later(KEPT - DAY);
  for (const p of all) h.hello(p);
  h.world.ledger.save();
  h.restart();
  h.later(DAY + 3_600_000);
  assert.equal(h.hello().error, "world_full");
});

test("Q143: of several the one away longest goes first", (t) => {
  const h = host(t), all = [];
  for (let i = 0; i < HUMANS; i++) { all.push(h.played()); h.later(3_600_000); }
  // Whatever his number is.
  h.leave(h.hello(all[0]));
  h.later(KEPT);
  assert.deepEqual([1, 2, 3].map(() => h.hello().firmId), [all[1], all[2], all[3]].map((p) => p.firmId));
});

test("Q143: a new season forgets who was away", (t) => {
  const h = host(t);
  h.fill();
  h.world.rotateSeason();
  assert.deepEqual([h.world.freeFirms().length, h.world.absent()], [HUMANS, 0]);
});

test("Q143: the band counts a Firm that can be given away as a place", (t) => {
  const h = host(t);
  for (let i = 0; i < 9; i++) h.played();
  for (let i = 0; i < 3; i++) h.hello();
  h.later(PERIOD * 2);
  assert.equal(h.world.standing().population, "busy", "3 of the 4 that are left");
  h.later(KEPT);
  h.world.standing();
  h.later(PERIOD * 2);
  assert.equal(h.world.standing().population, "few", "3 of 13");
});

// ── Whose operative stands in the city still ───────────────────────────────

const inTheField = {
  "in the street": () => {},
  "far from home": (h, a) => { const c = h.world.state.districts[2]; Object.assign(a, { x: cellToWorld(c.coreX), y: cellToWorld(c.coreY) }); },
  "in a building": (h, a) => {
    const b = h.world.state.buildings.find((x) => x.kind === 0 && x.districtId === 1);
    Object.assign(a, { state: AGENT_INSIDE, insideBuildingId: b.id, x: cellToWorld(b.entranceX), y: cellToWorld(b.entranceY) });
  },
  "in a compound": (h, a) => {
    const s = h.world.state.sites[0];
    Object.assign(a, { x: cellToWorld(s.cellX), y: cellToWorld(s.cellY) });
    h.world.run({ type: CMD_ENTER_AREA, agentId: a.id });
    assert.ok(h.world.state.agents[a.id].insideAreaId >= 0, "the test needs him inside");
  },
  "lying in the street": (h, a) => { h.world.state.patrols = []; Object.assign(a, { state: AGENT_DOWNED, condition: 0 }); },
  "in custody": (h, a) => { Object.assign(a, { state: AGENT_HELD, holdingSiteId: h.world.state.holdingSites[0].id }); },
};
for (const [where, put] of Object.entries(inTheField)) {
  test(`Q143: away for a week with his operative ${where}: he is taken home, and then there is room`, (t) => {
    const h = host(t), he = h.land(h.hello());
    h.leave(he);
    for (let i = 1; i < HUMANS; i++) h.hello();       // everybody else is there
    // Nobody else's doing: this is about the way home.
    h.world.state.patrols = [];
    hqOf(h.world.state, he.firmId).cacheResources = 40;
    put(h, leadAgent(h.world.state, he.firmId));
    h.ticks(400);
    assert.equal(h.world.state.firms[he.firmId].state, 1, "before his time he is left alone");
    h.later(KEPT);
    for (let i = 0; i < 200 && h.world.state.firms[he.firmId].state !== 0; i++) h.ticks(20);
    assert.equal(h.world.state.firms[he.firmId].state, 0, "he stands there for ever");
    assert.equal(h.ledger.firmRecord("w", he.firmId).bank, 240, "his cache is in the bank, as after any extraction");
    assert.equal(h.ledger.careerOf(h.ledger.whoIs(he.token, "w").person).sorties, 1);
    assert.ok(h.hello().firmId !== undefined);
  });
}

test("Q143: one who cannot be taken home does not keep the next one there, and one place at a time is enough", (t) => {
  const h = host(t), out = [0, 1, 2].map(() => { const p = h.land(h.hello()); h.leave(p); h.later(60_000); return p; });
  for (let i = out.length; i < HUMANS; i++) h.hello();
  h.world.state.patrols = [];
  Object.assign(leadAgent(h.world.state, out[0].firmId), { state: AGENT_DOWNED, condition: 0 });
  h.later(KEPT);
  const home = () => out.map((p) => h.world.state.firms[p.firmId].state === 0);
  for (let i = 0; i < 100 && !home().includes(true); i++) h.ticks(20);
  h.ticks(600);
  assert.deepEqual(home(), [false, true, false]);
});

test("Q143, Q166: he went indoors with his beacon running, and it waits for him: he is told to come out", (t) => {
  const h = host(t), he = h.land(h.hello()), { id } = leadAgent(h.world.state, he.firmId);
  h.world.run({ type: CMD_ACTIVATE_EVAC, firmId: he.firmId });
  h.world.run({ type: CMD_ENTER_BUILDING, agentId: id });
  assert.deepEqual([h.world.state.agents[id].state, hqOf(h.world.state, he.firmId).evacActive], [AGENT_INSIDE, 1]);
  h.leave(he);
  for (let i = 1; i < HUMANS; i++) h.hello();
  h.ticks(500);
  assert.equal(h.world.state.firms[he.firmId].state, 2, "before his time he is left alone");
  h.later(KEPT);
  h.ticks(600);
  assert.equal(h.world.state.firms[he.firmId].state, 0);
});

test("Q143: nobody is taken home while there is room for newcomers", (t) => {
  const h = host(t), he = h.land(h.hello());
  h.leave(he);
  h.later(3 * KEPT);
  h.ticks(1500);
  assert.equal(h.world.state.firms[he.firmId].state, 1);
});
