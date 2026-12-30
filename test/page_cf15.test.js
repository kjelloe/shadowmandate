// test/page_cf15.test.js — a new era said on the splash, and a district too hot to come home to (CF-15).

import { test } from "node:test";
import assert from "node:assert/strict";
import { captureSituation, districtsPanel, districtUnder, TOO_HOT } from "../client/js/models.js";
import { newEraLine } from "../client/js/controls.js";
import { STEPS } from "../client/js/steps.js";
import { districtAt } from "../engine/detection.js";
import { buildView } from "../engine/view.js";
import { serverSettings } from "../server/settings.js";
import { World } from "../server/world.js";
import { makeWorld, RULES } from "./helpers.js";
import { json } from "./feel_scene.js";

const catalog = (tongue) => { const texts = json(`client/i18n/${tongue}.json`); return (key, ...args) => (texts[key] ?? key).replace(/\{(\d+)\}/g, (_, i) => args[i]); };
const DAY_MS = 86400000, at = (text) => Date.parse(text);

test("the server says that a new era comes until it is there, by its own clock", () => {
  let now = at("2027-01-04T12:00Z");
  const city = (NEW_ERA_AT) => new World({ id: "w", seed: 4711, size: 64, rules: RULES, ledger: null, now: () => now, newEra: serverSettings({ NEW_ERA_AT }).newEra });
  const said = (w) => w.briefingFor(0).newEra;
  assert.equal(said(city(undefined)), null);
  const hour = city("2027-01-06T19:00+01:00"), day = city("2027-01-06");
  assert.deepEqual(said(hour), { at: at("2027-01-06T18:00Z"), isDay: false, leftMs: 2 * DAY_MS + 6 * 3600000 });
  assert.deepEqual(said(day), { at: at("2027-01-06"), isDay: true, leftMs: 2.5 * DAY_MS });
  now = at("2027-01-06T17:59:59Z"); assert.equal(said(hour).leftMs, 1000);
  now = at("2027-01-06T18:00Z"); assert.equal(said(hour), null);
  assert.ok(said(day), "the day is not over");
  now = at("2027-01-07"); assert.equal(said(day), null);
});

test("the splash says when, that sorties end and what stays, in both languages, and nothing without one or after it", () => {
  const en = catalog("en"), no = catalog("no"), day = { at: at("2027-01-06"), isDay: true, until: 5000 }, hour = { at: at("2027-01-06T18:00Z"), isDay: false, until: 5000 };
  assert.match(newEraLine(day, 0, en, "en"), /on Wednesday,? 6 January\. .*[Ss]orties.*end.*[Bb]ank, tier and paid upgrades stay/);
  assert.match(newEraLine(day, 0, no, "nb"), /onsdag 6\. januar\. .*[Tt]okt.*[Bb]ank, nivå og kjøpte oppgraderinger/);
  assert.match(newEraLine(hour, 0, en, "en", "Europe/Oslo"), /Wednesday,? 6 January at 19:00 (CET|GMT\+1)\./);
  assert.match(newEraLine(hour, 0, no, "nb", "Asia/Tokyo"), /torsdag 7\. januar kl\. 03:00 .*(JST|GMT\+9)\./, "his own hour, and the day it is there");
  assert.match(newEraLine(day, 0, en, "en", "America/Los_Angeles"), /6 January/, "a day is the operator's");
  for (const [era, now] of [[null, 0], [undefined, 0], [day, 5000], [hour, 9000]]) assert.equal(newEraLine(era, now, en, "en"), "");
});

const home = (district, more = {}) => captureSituation({ agents: [{ id: 0, state: 3 }], bank: 100, bailCost: 20, hq: { cellX: 20, cellY: 20 }, patrols: [], districts: [{ id: 0, coreX: 22, coreY: 20, heatBand: 0, heat: -1, ...district }, { id: 1, coreX: 60, coreY: 60, heatBand: 2, heat: 5 }], ...more });

test("the district of his HQ is too hot where whoever is seen is taken, as far as the view says it", () => {
  const { arrest, heat } = json("data/detection.json");
  assert.equal(TOO_HOT, arrest.burnedAtHeat);
  assert.ok(heat.fuzzBands[1] >= TOO_HOT, "a lockdown is always too hot");
  assert.equal(home({ heatBand: 2 }).hotAtDoor, true);
  assert.equal(home({ heatBand: 1 }).hotAtDoor, false, "2 or 3: only somebody who has paid for it knows");
  assert.equal(home({ heatBand: 1, heat: TOO_HOT }).hotAtDoor, true);
  assert.equal(home({ heatBand: 1, heat: TOO_HOT - 1 }).hotAtDoor, false);
  assert.equal(home({}).hotAtDoor, false, "another district is nobody's business");
  assert.equal(home({ heatBand: 2 }, { hq: null }).hotAtDoor, false);
  assert.equal(home({ heatBand: 2 }).canBail, true, "he may pay all the same");
});

// As the page has it: the engine's view, and the map that came with the welcome (session.js).
const pageView = (state) => ({ ...buildView(state, 0, state.rules.detection), districtOwner: Array.from(state.districtOwner) });

test("the page takes every cell for the district that the engine takes it for", () => {
  let border = 0;
  for (const seed of [4711, 1000, 1548, 3192]) {
    const state = makeWorld({ seed }), { size } = state, view = pageView(state);
    for (let i = 0; i < size * size; i++) {
      const x = i % size, y = Math.floor(i / size), mine = districtAt(state, x, y);
      assert.equal(districtUnder(view, x, y).id, mine, `${seed}: ${x},${y}`);
      if (districtUnder({ ...view, districtOwner: null }, x, y).id !== mine) border++;
    }
  }
  assert.ok(border > 100, "beside borders the nearest core is another one's: the map is needed");
});

test("heat, advice, bail and the counts of the districts pane all go by it", () => {
  const state = makeWorld({ seed: 4711 }), { size } = state, view = pageView(state);
  const odd = view.districtOwner.findIndex((id, i) => districtUnder({ ...view, districtOwner: null }, i % size, Math.floor(i / size)).id !== id);
  const x = odd % size, y = Math.floor(odd / size), mine = view.districtOwner[odd], hot = view.districts.map((d) => ({ ...d, heatBand: d.id === mine ? 2 : 0 }));
  const there = { ...view, districts: hot, hq: { cellX: x, cellY: y }, holdingSites: [{ cellX: x, cellY: y, heldOwn: [0] }] };
  assert.equal(captureSituation({ ...there, agents: [{ id: 0, state: 3 }] }).hotAtDoor, true);
  assert.deepEqual(districtsPanel(there).filter((d) => d.holdsYours && d.hasHq).map((d) => d.id), [mine]);
  const lockdown = STEPS.find((s) => s.id === "lockdown");
  assert.equal(lockdown.when({ ...there, agents: [{ id: 0, state: 1, x: x * 256 + 128, y: y * 256 + 128, insideAreaId: -1, insideBuildingId: -1 }] }), true);
});
