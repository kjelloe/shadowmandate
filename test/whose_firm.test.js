// test/whose_firm.test.js — which Firm a person gets, and who keeps one (S10, S11,
// D79/Q103, Q105).

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { World } from "../server/world.js";
import { LedgerStore } from "../server/ledger.js";
import { issueIdentity, claimWithCode } from "../server/identity.js";
import { CMD_DROP_IN } from "../engine/commands.js";
import { RULES, SEATS } from "./helpers.js";

const HUMANS = 13;                        // 16 Firms less 3 AI

function host(t) {
  const dir = mkdtempSync(join(tmpdir(), "sm-whose-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  let clock = 1_000_000;
  const open = () => {
    const ledger = new LedgerStore(join(dir, "ledger.json"), { startingBank: 200 });
    const world = new World({ id: "w", seed: 4711, size: 48, rules: RULES, ledger, now: () => clock, ...SEATS(3) });
    world.start = () => {};
    return { ledger, world };
  };
  const h = {
    ...open(),
    later: (ms) => { clock += ms; },
    restart: () => Object.assign(h, open()),
    // What the socket does with a hello, for somebody new or somebody known.
    hello(person = {}) {
      const got = [], send = (m) => got.push(m);
      const { firmId, issued } = h.world.join(person.token ?? null, send);
      return firmId === undefined ? null : { ...person, ...issued, firmId, send, got };
    },
    dropIn(person) {
      const zone = h.world.dropZones().find((z) => h.world.state.hqs.every((q) => Math.abs(q.cellX - z.cellX) + Math.abs(q.cellY - z.cellY) > 12));
      h.world.submit({ type: CMD_DROP_IN, firmId: person.firmId, cellX: zone.cellX, cellY: zone.cellY });
      h.world.tick();
      assert.equal(h.world.state.firms[person.firmId].state, 1, "he did not land");
    },
    // Out of the city, as after an extraction, and off the line.
    goHome(person) {
      const { state } = h.world;
      state.hqs = state.hqs.filter((q) => q.firmId !== person.firmId);
      for (const a of state.agents) if (a.firmId === person.firmId) a.state = 0;
      state.firms[person.firmId].state = 0;
      h.world.unseat(person.firmId, person.send);
    },
    played() { const p = h.hello(); h.dropIn(p); h.goHome(p); return p; },
  };
  return h;
}
const isFree = (h, firmId) => h.world.freeFirms().some((f) => f.id === firmId);

test("Q103: a Firm that has dropped in goes to nobody else, and its player gets it back", (t) => {
  const h = host(t), a = h.played();
  const others = [];
  for (let next; (next = h.hello());) others.push(next.firmId);
  assert.equal(others.length, HUMANS - 1, "his place is not free");
  assert.ok(!others.includes(a.firmId), "a stranger got his Firm");
  assert.equal(h.hello(a).firmId, a.firmId);
});

test("Q103: a Firm that never dropped in is given to the next one", (t) => {
  const h = host(t);
  for (let i = 0; i < HUMANS * 2; i++) {
    const looked = h.hello();
    assert.ok(looked, `turned away after ${i} who only looked`);
    h.world.unseat(looked.firmId, looked.send);
  }
});

test("Q103: it is kept from the moment he lands, also when his line is cut in the same tick, and after a restart", (t) => {
  const h = host(t), a = h.hello();
  const zone = h.world.dropZones()[0];
  h.world.submit({ type: CMD_DROP_IN, firmId: a.firmId, cellX: zone.cellX, cellY: zone.cellY });
  h.world.unseat(a.firmId, a.send);
  assert.ok(!isFree(h, a.firmId), "given away while his landing is in the queue");
  h.world.tick();
  assert.equal(h.world.kept.get(a.firmId), h.ledger.whoIs(a.token, "w").person, "kept for nobody in particular");
  const b = h.played();
  h.restart();
  assert.ok(!isFree(h, b.firmId));
  assert.equal(h.world.state.firms[a.firmId].state, 0, "a restart begins the city again");
  assert.ok(!isFree(h, a.firmId));
  assert.equal(h.hello(a).firmId, a.firmId);
});

test("Q103: from another browser, with the recovery code, he is the same person", (t) => {
  const h = host(t), a = h.played();
  const { token } = claimWithCode(h.ledger, a.recoveryCode);
  assert.notEqual(token, a.token);
  assert.equal(h.hello({ token }).firmId, a.firmId);
});

test("Q103: a new season frees every Firm, and two people never end up with one", (t) => {
  const h = host(t), a = h.played();
  h.world.rotateSeason();
  assert.equal(h.world.freeFirms().length, HUMANS);
  h.restart();
  assert.equal(h.world.freeFirms().length, HUMANS, "the last season's Firms are kept again after a restart");
  h.world.pick = () => h.world.freeFirms().findIndex((f) => f.id === a.firmId);
  const c = h.hello();
  assert.equal(c.firmId, a.firmId, "the test needs his old Firm to go to a stranger");
  h.world.pick = () => 0;
  // Connected is enough: he may drop in at any moment.
  const again = h.hello(a);
  assert.notEqual(again.firmId, c.firmId);
  assert.ok(h.world.holdsSeat(c.firmId, c.send), "the stranger was thrown out");
  h.world.unseat(again.firmId, again.send);
  assert.equal(h.hello(a).firmId, again.firmId, "and he keeps the new one");
  h.restart();
  assert.equal(h.hello(a).firmId, again.firmId);
});

test("Q103: two people on one Firm in an old save: it stays with the first of them, the other gets one of his own", (t) => {
  const h = host(t);
  const [first, second] = [issueIdentity(h.ledger, 5), issueIdentity(h.ledger, 5)];
  h.ledger.applyDebrief("w", { firmId: 5, banked: 100, tierUnlocked: 2 }, 10);
  h.ledger.data.worlds = {};
  h.ledger.save();
  h.restart();
  const b = h.hello(second);
  assert.notEqual(b.firmId, 5, "the bank went to whoever came first after the update");
  h.dropIn(b);
  assert.equal(h.hello(first).firmId, 5);
  h.restart();
  assert.deepEqual([h.hello(first).firmId, h.hello(second).firmId], [5, b.firmId]);
});

test("D80: last season's Firm is nobody's own: he gets a random one like everybody else", (t) => {
  const h = host(t), seen = new Set();
  const a = h.played();
  for (let i = 0; i < 40; i++) {
    h.world.rotateSeason();
    const { firmId, send } = h.hello(a);
    seen.add(firmId);
    h.world.unseat(firmId, send);
    assert.equal(h.hello(a).firmId, firmId, "for the rest of the season it is his");
    h.world.unseat(firmId, h.world.seats.get(firmId).send);
  }
  assert.ok(seen.size >= 6, `in 40 seasons he played ${[...seen]}`);
});

test("Q103: nobody is seated on an AI's Firm by an old token", (t) => {
  const h = host(t), old = issueIdentity(h.ledger, 1);
  assert.ok(h.world.state.firms[1].isAi);
  assert.ok(!h.world.state.firms[h.hello(old).firmId].isAi);
});

test("Q103: full counts the Firms that are kept, awake or asleep, until the season is over", (t) => {
  const h = host(t);
  for (let i = 0; i < HUMANS; i++) h.played();
  assert.notEqual(h.world.sleepingSince, null);
  assert.equal(h.hello(), null);
  assert.equal(h.world.standing().population, "full", "it says there is room, and turns people away");
  // Nobody is there to wake it on the last day; the next newcomer must be able to.
  h.later((RULES.season.days + 1) * 86_400_000);
  assert.notEqual(h.world.standing().population, "full");
  assert.ok(h.hello(), "a world whose season ended in its sleep turns newcomers away for ever");
  assert.equal(h.world.seasonNumber, 2);
  assert.equal(h.world.standing().population, "few");
});

test("Q103: the band measures people against the places that are not kept for somebody absent", (t) => {
  const h = host(t), period = RULES.season.population.updateSeconds * 1000;
  for (let i = 0; i < 3; i++) h.hello();
  h.later(period);
  assert.equal(h.world.standing().population, "few", "3 of 13");
  const away = [...Array(7)].map(() => h.played());
  assert.equal(h.world.standing().population, "few", "at the next update, not at once");
  h.later(period * 2);
  assert.equal(h.world.standing().population, "busy", "3 of the 6 that are left");
  const back = h.hello(away[0]);
  h.world.unseat(back.firmId, back.send);
  assert.equal(h.world.standing().population, "busy");
});

test("somebody whose Firm is kept leaves: the band does not show it before its time", (t) => {
  const h = host(t), period = RULES.season.population.updateSeconds * 1000;
  // Six of thirteen are few, six of twelve would be busy.
  for (let i = 0; i < 5; i++) h.hello();
  const a = h.hello();
  h.dropIn(a);
  h.later(period * 3.5);
  h.world.unseat(a.firmId, a.send);
  h.hello();
  assert.equal(h.world.standing().population, "few");
  h.later(period * 0.4);
  assert.equal(h.world.standing().population, "few");
  h.later(period * 2);
  assert.equal(h.world.standing().population, "busy");
});

test("Q105: the Firm is a random one of the free ones", (t) => {
  const h = host(t), asked = [];
  h.world.pick = (n) => { asked.push(n); return n - 1; };
  const last = Math.max(...h.world.freeFirms().map((f) => f.id));
  assert.equal(h.hello().firmId, last);
  assert.equal(h.hello().firmId, last - 1);
  assert.deepEqual(asked, [HUMANS, HUMANS - 1]);

  const seen = new Set(), real = host(t).world;
  for (let i = 0; i < 600; i++) seen.add(real.freeFirm().id);
  assert.equal(seen.size, HUMANS, "some Firm is never given out");
});
