// test/population.test.js — how full a world is, and how little that says about
// one person (S11, D78/Q99, D68).

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { World } from "../server/world.js";
import { PopulationBand } from "../server/population.js";
import { standingRows } from "../client/js/models.js";
import { RULES, SEATS } from "./helpers.js";

const CFG = RULES.season.population;
const PERIOD = CFG.updateSeconds * 1000;
const START = 1_000_000;

function band({ capacity = 13 } = {}) {
  let clock = START;
  const people = new PopulationBand(CFG, () => clock);
  return {
    people,
    at: (periods) => { clock = START + Math.round(periods * PERIOD); },
    read: (room = true) => people.read(capacity, room),
  };
}

function hosted({ ai = 3 } = {}) {
  let clock = START;
  const world = new World({ id: "pop", seed: 4711, size: 48, rules: RULES, ledger: null,
    ...SEATS(ai), now: () => clock });
  world.start = () => {};
  world.pick = () => 0;
  const seated = new Map();
  return {
    world,
    later: (periods) => { clock += Math.round(periods * PERIOD); },
    join() {
      const { id } = world.freeFirm();
      const got = [], send = (m) => got.push(m);
      world.seat(id, send);
      seated.set(id, send);
      return { id, got };
    },
    leave: (id) => world.unseat(id, seated.get(id)),
  };
}

test("the bands: empty, a few, busy from half of the places for people, full with no room", () => {
  const shown = (count, capacity, room = true) => {
    const b = band({ capacity });
    b.people.restart(count);
    return b.read(room);
  };
  assert.deepEqual([0, 1, 6, 7, 12].map((n) => shown(n, 13)), ["empty", "few", "few", "busy", "busy"]);
  assert.deepEqual([1, 7, 8, 15].map((n) => shown(n, 16)), ["few", "few", "busy", "busy"]);
  assert.equal(shown(13, 13, false), "full");
  assert.equal(shown(2, 13, false), "full", "no room is full, whoever holds the places");
});

test("somebody leaving at the edge does not show before the time he was still in has passed", () => {
  const b = band();
  b.people.restart(7);
  b.at(0.99);
  b.people.observe(6);
  assert.equal(b.read(), "busy");
  b.at(1.01);
  assert.equal(b.read(), "busy", "the drop showed within a minute of his leaving");
  b.at(1.99);
  assert.equal(b.read(), "busy");
  b.at(2);
  assert.equal(b.read(), "few");
});

test("somebody away for less than one period was never away", () => {
  const b = band();
  b.people.restart(7);
  b.at(0.6);
  b.people.observe(6);
  b.at(1.5);
  b.people.observe(7);
  for (const t of [1.5, 2, 2.5, 3, 9]) { b.at(t); assert.equal(b.read(), "busy", `at ${t}`); }
});

test("it does not matter whether anybody had asked before he left", () => {
  const b = band();
  b.people.restart(7);
  b.at(3.5);
  b.people.observe(6);
  b.at(3.6);
  assert.equal(b.read(), "busy");
  b.at(5);
  assert.equal(b.read(), "few");
});

test("somebody arriving shows at the next update, not at once", () => {
  const b = band();
  b.people.restart(6);
  b.at(0.2);
  b.people.observe(7);
  assert.equal(b.read(), "few", "his landing could be matched with the band");
  b.at(1);
  assert.equal(b.read(), "busy");
});

test("nobody reading for a long time does not keep an old crowd", () => {
  const b = band();
  b.people.restart(9);
  b.at(0.5);
  b.people.observe(1);
  b.at(40.5);
  assert.equal(b.read(), "few");
});

test("places kept for the absent count from the period they were kept all the way through", () => {
  const b = band();
  b.people.restart(5, 0);
  b.at(0.5);
  b.people.observe(5, 3);
  b.at(1.5);
  assert.equal(b.read(), "few", "they were still here at the start of the period");
  b.at(2);
  assert.equal(b.read(), "busy", "5 of the 10 that are left");
});

test("no room is said at once, and room again only at the next update", () => {
  const b = band();
  b.people.restart(12);
  b.at(0.3);
  assert.equal(b.read(false), "full");
  b.at(0.4);
  assert.equal(b.read(true), "full");
  b.at(1);
  assert.equal(b.read(true), "busy");
});

test("a world says full exactly when a newcomer would be turned away", () => {
  const w = hosted();
  const people = [];
  while (w.world.freeFirm()) {
    assert.notEqual(w.world.standing().population, "full", `${people.length} in, and there is room`);
    people.push(w.join());
  }
  assert.equal(people.length, 13);
  assert.equal(w.world.standing().population, "full");

  // A Firm left in the city keeps its place, so there is still no room.
  w.world.state.firms[people[0].id].state = 1;
  w.leave(people[0].id);
  w.later(3);
  assert.equal(w.world.freeFirm(), undefined);
  assert.equal(w.world.standing().population, "full");
  w.leave(people[1].id);
  w.later(3);
  assert.equal(w.world.standing().population, "busy");
});

test("a sleeping world is empty, and says so of the first arrival as soon as it wakes", () => {
  const w = hosted();
  assert.equal(w.world.standing().population, "empty");
  const { id } = w.join();
  assert.equal(w.world.standing().population, "few");
  w.leave(id);
  assert.notEqual(w.world.sleepingSince, null);
  assert.equal(w.world.standing().population, "empty");
});

test("a player pulling the plug does not show in the band while it could be matched with his Firm", () => {
  const w = hosted();
  const { id } = w.join();
  w.world.state.firms[id].state = 1;
  w.leave(id);
  assert.equal(w.world.sleepingSince, null, "his Firm keeps the world awake");
  w.later(1);
  assert.equal(w.world.standing().population, "few");
  assert.ok(PERIOD > RULES.season.reconnectGraceTicks * 100, "the grace is on screen for longer than the band waits");
  w.later(1);
  assert.equal(w.world.standing().population, "empty");
});

test("whoever is in the world is not told that it is empty", () => {
  const w = hosted();
  const first = w.join();
  w.world.state.firms[first.id].state = 1;
  w.leave(first.id);
  w.later(3);
  assert.equal(w.world.standing().population, "empty");
  const { id, got } = w.join();
  assert.equal(w.world.standing().population, "empty", "outside, his arrival waits for the update");
  assert.equal(w.world.briefingFor(id).standing.population, "few");
  w.world.rotateSeason();
  const told = got.find((m) => m.type === "seasonRotated");
  assert.deepEqual([told.closed.population, told.opened.population], ["few", "few"]);
});

test("two people or five: everything the server says about the world is the same", () => {
  const said = (people) => {
    const w = hosted();
    const { id, got } = w.join();
    for (let i = 1; i < people; i++) w.join();
    w.later(1);
    w.world.tick();
    const wire = [w.world.standing(), w.world.pulse(), w.world.briefingFor(id)];
    w.world.rotateSeason();
    return JSON.stringify([...wire, ...got]);
  };
  assert.equal(said(2), said(5));
});

test("D68: the briefing counts rivals, and does not say which are played by people", () => {
  const rivals = (human) => {
    const w = hosted();
    w.world.state.firms[0].state = 1;
    w.world.state.firms[5].state = 1;
    w.world.state.firms[5].isAi = !human;
    const { id } = w.join();
    w.world.state.firms[id].state = 1;
    return w.world.briefingFor(id).news.find((n) => n.kind === "rivalsActive").count;
  };
  assert.equal(rivals(true), rivals(false));
  assert.equal(rivals(true), hosted().world.state.firms.filter((f) => f.isAi && f.state !== 0 && f.id !== 0).length + 2);
});

test("the splash says the band in words, in both languages", () => {
  const row = (population) => standingRows({ season: 1, day: 0, days: 28, population }).find(([k]) => k === "splash.population");
  assert.equal(row(undefined), undefined, "an older server is not an empty world");
  for (const lang of ["en", "no"]) {
    const texts = JSON.parse(readFileSync(new URL(`../client/i18n/${lang}.json`, import.meta.url), "utf8"));
    const words = ["empty", "few", "busy", "full"].map((b) => texts[row(b)[1]]);
    assert.ok(texts["splash.population"] && words.every(Boolean), `${lang}: ${words}`);
    assert.equal(new Set(words).size, 4);
  }
});
