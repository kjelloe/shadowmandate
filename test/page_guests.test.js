// test/page_guests.test.js — guests on the page (IN-8, D104; S12, S17): the open house, the board's hours, the stunner's button and marks, what is said and drawn.

import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { buildArea, setAreaTokens } from "../client/js/area3d.js";
import { tableUp } from "../client/js/furniture.js";
import { aimLabelKey, aimMarks, amongGuests, armedAgent, fireCommand, firePress, flashesNow, handSlots } from "../client/js/hand.js";
import { journalLine, toastsFor } from "../client/js/models.js";
import { jobPlace, offerPlaces } from "../client/js/places.js";
import { rescueCommand } from "../client/js/controls.js";
import { CMD_DRAW, CMD_USE_ITEM } from "../engine/commands.js";
import { PLAN_OF } from "../debugging/interior_lib.mjs";
import { areaEntryDoors, buildAreaGrid } from "../engine/areas.js";
import { RULES, makeWorld, placeAgent } from "./helpers.js";
import { buildView } from "../engine/view.js";
import { json, openScene, operative, streetView } from "./feel_scene.js";

const tokens = json("client/assets/metadata/style_tokens.json"), EN = json("client/i18n/en.json"), NO = json("client/i18n/no.json"), { width: W, height: H } = RULES.areas;
const say = (catalogue) => (key, ...args) => { assert.ok(catalogue[key], key); return catalogue[key].replace(/\{(\d)\}/g, (_, i) => args[i]); };
const ITEMS = [{ slot: 0, key: "suppressor", ticks: 20, range: 1, needsDrawn: 0 }, { slot: 1, key: "disruptor", ticks: 20, range: 2, needsDrawn: 1 }, { slot: 2, key: "sidearm", ticks: 10, range: 2, needsDrawn: 1 }];
const houseOf = (kit, siteId = 3) => { const g = buildAreaGrid(4711, siteId, RULES.areas, PLAN_OF[kit]); return { id: 0, siteId, width: W, height: H, tiles: Array.from(g.tiles), objective: g.objective, doors: areaEntryDoors(g.tiles, W, H), guards: [], terminals: [], occupants: [], guests: [] }; };
const guest = (id, x, y, more = {}) => ({ id, x, y, facing: 1, runs: 0, stunned: 0, ...more });
const inside = (guests, him = {}, more = {}) => ({ agents: [{ id: 4, state: 1, x: 128, y: 128, insideAreaId: 0, insideBuildingId: -1, areaCol: 5, areaRow: 5, drawn: 0, itemReadyIn: 0, disruptor: { charges: 3, of: 3, nextIn: 0 }, aim: [], ...him }], areas: [{ ...houseOf("shop"), guests, ...more }] });

test("each of the six looks open when it is, and a place that says nothing is shut", () => {
  setAreaTokens(tokens.areaPalette, tokens.tone.compounds);
  const made = (kit, options) => buildArea(houseOf(kit), 0, 0, { look: tokens.look, kit, ...options }).children.map((m) => m.geometry?.attributes.position.count);
  for (const kit of Object.keys(RULES.areas.guests.hours)) {
    assert.notDeepEqual(made(kit, { open: true }), made(kit, { open: false }), kit);
    assert.deepEqual(made(kit, {}), made(kit, { open: false }), kit);
  }
});

test("with guests in the house the chairs stand on the floor, and closed they stand on the tables", () => {
  const seats = (open) => { const at = [], none = () => {}; tableUp({ open, box: (u, y, v, su, sy, sv, name) => { if (name === "chair") at.push(y); }, cyl: none, lit: none }, 0, 0, 0.5); return at; };
  assert.ok(seats(true).length >= 2 && seats(true).every((y) => y < 0.06));
  assert.ok(seats(false).length >= 2 && Math.max(...seats(false)) > 0.08);
});

test("the board says OPEN or CLOSED, in words, for a job that is done inside such a place, and for no other job", () => {
  const s = makeWorld({ seed: 1274 }); placeAgent(s, { cellX: 30, cellY: 30 });
  const view = buildView(s, 0, RULES.detection), by = (v) => view.sites.find((x) => x.open === v), [open, shut, none] = [by(1), by(0), by(-1)];
  const offer = (id, kind, x, more = {}) => ({ id, kind, siteId: x.id, siteIdB: -1, goalX: x.cellX, goalY: x.cellY, ...more });
  for (const [t, yes, no] of [[say(EN), " · OPEN", " · CLOSED"], [say(NO), " · ÅPENT", " · STENGT"]]) {
    const at = offerPlaces(view, [offer(1, 1, open), offer(2, 2, shut), offer(3, 1, none), offer(4, 0, open), offer(5, 2, open, { recovery: 1 }), offer(6, 2, open, { goalX: 1, goalY: 1 })], null, tokens.walk, t);
    assert.ok(at.get(1).endsWith(yes) && at.get(2).endsWith(no), JSON.stringify([...at]));
    for (const id of [3, 4, 5, 6]) assert.ok(!at.get(id).endsWith(yes) && !at.get(id).endsWith(no), at.get(id));
  }
});

test("in a compound the stunner has its button while there are guests, and no other weapon has; what he carried in can be put away", () => {
  assert.deepEqual(handSlots(inside([]), ITEMS), []);
  const [row, ...others] = handSlots(inside([guest(0, 6, 5)]), ITEMS);
  assert.equal(others.length, 0);
  assert.deepEqual([row.slot, row.command], [1, { type: CMD_DRAW, agentId: 4, slot: 1 }]);
  assert.deepEqual(handSlots(inside([], { drawn: 3 }), ITEMS).map((r) => [r.slot, r.drawn]), [[2, true]]);
  assert.equal(amongGuests(inside([guest(0, 6, 5)], { state: 2 })), null);
  // What is for the street stays there: his cell in the street is that of the door.
  const view = { ...inside([guest(0, 6, 5)]), rivals: [] };
  assert.equal(armedAgent(view), null);
  assert.equal(rescueCommand({ ...view, agents: [...view.agents, { ...view.agents[0], id: 5, state: 2 }] }), null);
});

test("guests are aimed at in the compound's own cells, and the order names the guest", () => {
  const view = inside([guest(0, 6, 5), guest(1, 20, 5)], { drawn: 2, aim: [{ kind: "guest", id: 1, cellX: 20, cellY: 5, blocked: "out_of_range" }, { kind: "guest", id: 0, cellX: 6, cellY: 5, blocked: null }] }), marks = aimMarks(view);
  assert.deepEqual(marks.map((m) => [m.id, m.away]), [[0, 1]], "one who is far off is not marked");
  assert.equal(aimLabelKey(marks[0]), "aim.stun");
  assert.deepEqual(fireCommand(view, marks[0]), { type: CMD_USE_ITEM, agentId: 4, slot: 1, guestId: 0 });
  assert.ok(flashesNow(view, marks[0]));
  // No warning about his protection: a guest is nobody's operative.
  assert.ok(firePress({ ...view, agents: [{ ...view.agents[0], protectedTicks: 100 }] }, marks[0], null, 0).command);
});

test("each thing a guest does is said, in both languages, and the alarm says that it was a guest", () => {
  const events = [...["weapon", "down", "work"].map((reason) => ({ type: "guestAlarmed", areaId: 0, guestId: 1, reason })), { type: "guestStunned", areaId: 0, guestId: 1, agentId: 4 }, { type: "areaAlarm", areaId: 0, stage: 1, by: "guest" }, { type: "areaAlarm", areaId: 0, stage: 1, firmId: 0 }];
  const toasts = toastsFor(events, 0), log = events.map((e) => journalLine(e, 0));
  assert.equal(toasts.length, 6);
  assert.equal(new Set(toasts.map((x) => x.key)).size, 6);
  for (const catalogue of [EN, NO]) for (const { key, args = [] } of [...toasts, ...log]) assert.ok(!/undefined|\{/.test(say(catalogue)(key, ...args)), key);
});

test("among guests the line at the top says so, and in a small window it says only that", () => {
  const view = { ...inside([], {}, { amongGuests: 1 }), sites: [] }, job = { siteId: 3 };
  assert.equal(jobPlace(view, null, job, tokens.walk, say(EN)), "Among guests");
  assert.equal(jobPlace({ ...view, areas: [{ ...view.areas[0], amongGuests: 0 }] }, null, job, tokens.walk, say(EN)), "");
});

const SIZE = 32, flat = () => openScene({ tiles: new Uint8Array(SIZE * SIZE).fill(1), size: SIZE });
const sceneView = (guests, { open = 1, him = {}, more = {} } = {}) => streetView(SIZE, { agents: [operative(15, 15, { insideAreaId: 0, areaCol: 12, areaRow: 12, ...him })], sites: [{ id: 3, type: 0, districtId: 0, cellX: 15, cellY: 15, open }], areas: [{ ...houseOf("shop"), guests, ...more }] });
const meshes = (stage) => { const out = []; stage.scene.traverse((o) => { if (o.isMesh && o.visible) out.push(o); }); return out; };
const ringsOf = (stage, mark) => meshes(stage).filter((o) => o.material.color?.getHex() === new THREE.Color(tokens.marks[mark]).getHex() && o.renderOrder > 0);

test("SCENE: guests are drawn with the crowd's few calls, and who runs has a ring, who walks or stands stunned has none", async () => {
  const stage = await flat(), eight = (more) => Array.from({ length: 8 }, (_, i) => guest(i, 11 + (i % 3), 11 + Math.trunc(i / 3), more));
  stage.draw(sceneView([])); const empty = meshes(stage).filter((o) => o.isInstancedMesh && o.count).length;
  assert.equal(empty, 0);
  stage.draw(sceneView(eight()));
  const calls = meshes(stage).filter((o) => o.isInstancedMesh && o.count);
  assert.ok(calls.length >= 4 && calls.length <= 14, `${calls.length} calls`);
  assert.equal(calls.filter((o) => o.userData.part === "shade")[0].count, 8);
  assert.equal(ringsOf(stage, "guestRuns").length, 0);
  stage.draw(sceneView([...eight().slice(0, 7), guest(7, 12, 11, { runs: 1 })]));
  assert.equal(ringsOf(stage, "guestRuns").length, 1);
  stage.draw(sceneView([...eight().slice(0, 7), guest(7, 12, 11, { runs: 1, stunned: 1 })]));
  assert.equal(ringsOf(stage, "guestRuns").length, 0);
});

test("SCENE: when it opens or shuts with him inside, the house is furnished anew, and not otherwise", async () => {
  const stage = await flat(), house = () => { let g = null; stage.scene.traverse((o) => { if (o.userData.kit) g = o; }); return g; };
  stage.draw(sceneView([], { open: 0 })); const shut = house();
  stage.draw(sceneView([], { open: 0 })); assert.equal(house(), shut);
  stage.draw(sceneView([], { open: 1 })); assert.notEqual(house(), shut);
});

test("SCENE: an aimed guest has the mark of an aim, white when he can be hit", async () => {
  const stage = await flat(), aim = (blocked) => ({ drawn: 2, aim: [{ kind: "guest", id: 0, cellX: 12, cellY: 11, blocked }], itemReadyIn: 0, disruptor: { charges: 3, of: 3, nextIn: 0 } });
  for (const [blocked, mark] of [[null, "aimClear"], ["no_line_of_fire", "aimBlocked"]]) {
    stage.draw(sceneView([guest(0, 12, 11)], { him: aim(blocked) }));
    // On him, and not only the line that leads to him.
    assert.ok(ringsOf(stage, mark).some((o) => Math.hypot(o.position.x + 47.5, o.position.z + 48.5) < 0.1), mark);
  }
});

test("SCENE: with the stunner out the picture shows at least what it shows in the street", async () => {
  const stage = await flat(), across = (drawn) => { for (let i = 0; i < 40; i++) stage.draw(sceneView([guest(0, 12, 11)], { him: { drawn, aim: [], itemReadyIn: 0, disruptor: { charges: 3, of: 3, nextIn: 0 } } })); return stage.client.inspect().shownCells; };
  const { down } = tokens.camera.drawn, before = across(0), after = across(2);
  assert.ok(after >= down * 1.3 && after >= before, `${before} -> ${after}`);
  assert.ok(after > before * 1.1, `${before} -> ${after}`);
});
