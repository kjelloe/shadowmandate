// test/page_inside.test.js — what the page tells somebody inside a compound (PI-1, the sixth audit; S12, S17): one goal for
// the top line, the ring and the arrow; the hours; a guest who runs out of the picture; the one shot there is in there.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as THREE from "three";
import { createHoursWatch } from "../client/js/controls.js";
import { LOW } from "../client/js/furniture.js";
import { labelPlace } from "../client/js/hand.js";
import { LEGEND_GUESTS, LEGEND_GROUPS, figureKey, goalInside, isWatching, jobAtHand, kitPanel, missionBanner, newsFor } from "../client/js/models.js";
import { arrowPlace, edgePlaces } from "../client/js/panes.js";
import { jobPlace, secondsInside } from "../client/js/places.js";
import { PLAN_OF } from "../debugging/interior_lib.mjs";
import { areaEntryDoors, buildAreaGrid } from "../engine/areas.js";
import { RULES } from "./helpers.js";
import { json, openScene, operative, streetView } from "./feel_scene.js";

const tokens = json("client/assets/metadata/style_tokens.json"), EN = json("client/i18n/en.json"), NO = json("client/i18n/no.json"), { width: W, height: H } = RULES.areas;
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8"), MAIN = read("client/js/main.js").replace(/^\s*\/\/.*$/gm, "");
const say = (texts) => (key, ...args) => { assert.ok(texts[key], key); return texts[key].replace(/\{(\d)\}/g, (_, i) => args[i]); };
const GOODS = 7, WATCH = 1, FETCH = 2;
const shop = (() => { const g = buildAreaGrid(4711, 3, RULES.areas, PLAN_OF.shop); return { id: 0, siteId: 3, width: W, height: H, tiles: Array.from(g.tiles), objective: g.objective, doors: areaEntryDoors(g.tiles, W, H), guards: [], terminals: [], occupants: [], cameras: [], beams: [], guests: [], alarmStage: 0, suppressed: 0, assetTaken: 0 }; })();
const guest = (id, x, y, more = {}) => ({ id, x, y, facing: 1, runs: 0, stunned: 0, ...more });
const job = (kind, more = {}) => ({ id: kind, kind, stage: 2, siteId: 3, siteIdB: -1, recovery: 0, handsFull: 0, stageTicks: 0, stageTarget: 0, goalX: 15, goalY: 15, ...more });
const inside = (active, him = {}, area = {}, open = 1) => streetView(32, { worldSeed: 1, agents: [operative(15, 15, { insideAreaId: 0, areaCol: 12, areaRow: 12, carryKind: 0, ...him })], active, areas: [{ ...shop, ...area }], sites: [{ id: 3, type: 0, districtId: 0, cellX: 15, cellY: 15, alarmStage: 0, open }] });
const ring = { areaCol: shop.objective.x + 1, areaRow: shop.objective.y }, away = { areaCol: 1, areaRow: 1 };

test("who is there to watch is sent to the ring whatever he has in his hands, and to a door when the job is done", () => {
  for (const carryKind of [0, GOODS, 1]) {
    const view = inside([job(WATCH)], { ...away, carryKind }), at = inside([job(WATCH)], { ...ring, carryKind });
    assert.deepEqual([goalInside(view).at, goalInside(view).x, goalInside(view).y], ["ring", shop.objective.x, shop.objective.y]);
    assert.deepEqual([missionBanner(view).hintKey, missionBanner(at).hintKey], ["banner.fetch", "banner.hold"], `${carryKind}`);
  }
  for (const both of [[job(FETCH), job(WATCH)], [job(WATCH), job(FETCH)]]) assert.equal(jobAtHand(inside(both)).kind, WATCH, "to watch comes first: the goods would end nothing of it");
  for (const active of [[], [job(WATCH, { stage: 3 })], [job(WATCH, { siteId: 9 })]]) assert.equal(goalInside(inside(active, { carryKind: GOODS })).at, "door");
});

test("who fetches goes to the ring until he has the goods, and then to the nearest door", () => {
  assert.equal(goalInside(inside([job(FETCH)])).at, "ring");
  const [a] = shop.doors, goal = goalInside(inside([job(FETCH)], { carryKind: GOODS, areaCol: a.x, areaRow: a.y }));
  assert.deepEqual(goal, { at: "door", x: a.x, y: a.y, there: false });
  for (const door of shop.doors) { const g = goalInside(inside([], { areaCol: door.x, areaRow: door.y })); assert.deepEqual([g.x, g.y], [door.x, door.y]); }
});

test("the top line, the ring and the arrow never send him to two places", () => {
  const kinds = [[], [job(WATCH)], [job(FETCH)], [job(WATCH), job(FETCH)], [job(0, { stage: 1 })], [job(0, { stage: 1 }), job(WATCH)], [job(WATCH, { stage: 3 })], [job(FETCH, { handsFull: 1 })], [job(FETCH, { recovery: 1, siteId: -1 })]];
  for (const active of kinds) for (const carryKind of [0, 1, GOODS]) for (const where of [ring, away]) {
    const view = inside(active, { carryKind, ...where }), { hintKey } = missionBanner(view), goal = goalInside(view);
    assert.equal(hintKey === "banner.getOut" ? "door" : "ring", goal.at, `${JSON.stringify(active.map((j) => j.kind))} ${carryKind}`);
    assert.equal(hintKey === "banner.hold", goal.at === "ring" && goal.there && jobAtHand(view).kind === WATCH);
  }
  assert.equal(goalInside(inside([job(WATCH)], { insideAreaId: -1 })), null);
});

test("goods that come into his hands while he watches are no news and not what he came for", () => {
  const events = [{ type: "areaAssetTaken", agentId: 0, firmId: 0, siteId: 3 }, { type: "areaAlarm", areaId: 0, stage: 1 }];
  const watching = inside([job(WATCH)], { carryKind: GOODS }), fetching = inside([job(FETCH)], { carryKind: GOODS });
  assert.ok(isWatching(watching) && !isWatching(fetching));
  assert.deepEqual(newsFor(watching, events), [events[1]]);
  assert.deepEqual(newsFor(watching, [{ ...events[0], agentId: 9 }]).length, 1, "another's");
  assert.equal(newsFor(fetching, events), events);
  const said = (view) => JSON.stringify(kitPanel(view, { items: [] }));
  assert.ok(said(watching).includes("kit.carry.byTheWay") && !said(watching).includes("kit.carry.areaAsset"));
  assert.ok(said(fetching).includes("kit.carry.areaAsset"));
  assert.ok(MAIN.indexOf("events = newsFor(s.view") < MAIN.indexOf("journalLine(e, s.firmId)"), "the log and the sound hear it first");
});

test("the page counts his steps inside as the engine walks them", () => {
  const steps = read("engine/areas.js").match(/STANCE_STEP = \[(\d+), (\d+), (\d+)\]/).slice(1).map(Number);
  steps.forEach((ticks, stance) => assert.ok(Math.abs(secondsInside(inside([], { stance }), 10, tokens.walk) - ticks) < 0.1, `${stance}`));
});

test("he is told when the place opens or closes round him, and never what he found when he came in", () => {
  const news = createHoursWatch(), at = (open, him) => news(inside([], him, {}, open));
  assert.equal(at(1), null); assert.equal(at(1), null);
  assert.equal(at(0).key, "toast.shutsHere"); assert.equal(at(0), null);
  assert.equal(at(1).key, "toast.opensHere");
  assert.equal(at(1, { insideAreaId: -1 }), null);
  assert.equal(at(0), null, "it closed while he was in the street");
  assert.equal(at(-1), null); assert.equal(at(0), null, "a place without hours");
  // He plays another of his men, who is in another house; or the season has ended and it is another city.
  const other = (open, siteId, worldSeed) => { const v = inside([], {}, { siteId }, open); return news({ ...v, worldSeed, sites: [{ ...v.sites[0], id: siteId }] }); };
  assert.equal(other(1, 3, 1).key, "toast.opensHere"); assert.equal(other(0, 4, 1), null); assert.equal(other(1, 4, 2), null);
  for (const key of ["toast.shutsHere", "toast.opensHere"]) assert.ok(EN[key] && NO[key]);
  assert.match(MAIN, /const hours = hoursNews\(view\);\s+if \(hours\) \{ addToast\(t\(hours\.key\)\); journal\.push\(/);
});

test("inside, the top line says whether the place is open, in full and in a small window", () => {
  for (const [texts, yes, no] of [[EN, "OPEN", "CLOSED"], [NO, "ÅPENT", "STENGT"]]) for (const [open, word] of [[1, yes], [0, no]]) for (const brief of [false, true]) {
    const at = (area) => jobPlace(inside([], {}, area, open), { traits: [0] }, null, tokens.walk, say(texts), brief);
    assert.ok(at({}).endsWith(` · ${word}`), at({}));
    if (!brief) assert.ok(at({ amongGuests: 1 }).includes(word) && at({ amongGuests: 1 }).length > at({}).length);
    else assert.equal(at({ amongGuests: 1 }), texts["place.amongGuestsShort"]);
  }
  assert.doesNotMatch(jobPlace(inside([], {}, {}, -1), { traits: [0] }, null, tokens.walk, say(EN)), /OPEN|CLOSED/);
});

test("in Norwegian `stengt` is said of a place with hours, and the top of the alarm has a word of its own", () => {
  assert.deepEqual(Object.keys(NO).filter((k) => /steng/i.test(NO[k])).sort(), ["board.isShut", "toast.shutsHere"]);
  for (const key of ["alarm.site2", "alarm.compound2"]) assert.match(NO[key], /^FULL ALARM /);
});

test("the legend has a guest who stands and one who is stunned, in the colours they are drawn in", () => {
  const groups = LEGEND_GROUPS.map((g) => g.key ?? g.groupKey), shapes = LEGEND_GUESTS.map((g) => g.shape);
  for (const { group, labelKey } of LEGEND_GUESTS) { assert.ok(groups.includes(group), group); assert.ok(EN[labelKey] && NO[labelKey]); }
  assert.deepEqual(LEGEND_GUESTS.map((g) => g.colour(tokens)), [tokens.marks.civilian, tokens.effects.arcs.color]);
  assert.equal(new Set(shapes).size, 2, "told apart by colour alone");
  for (const shape of shapes) assert.ok(shape === "dot" || read("client/style.css").includes(`.swatch.${shape}`));
  assert.match(EN["legend.mark.civilian"], /street/i, "a guest is a target");
});

test("a mark at the edge is at the edge, whichever way, and gives way inward", () => {
  const frame = { left: -400, right: 400, top: -190, bottom: 200 }, label = { width: 80, height: 16 };
  for (let i = 0; i < 48; i++) {
    const angle = (i / 48) * 2 * Math.PI, radii = edgePlaces(angle, frame), at = arrowPlace({ angle, radii, label }), { x, y } = at.tip;
    assert.ok(x >= frame.left && x <= frame.right && y >= frame.top && y <= frame.bottom);
    assert.ok(Math.min(x - frame.left, frame.right - x, y - frame.top, frame.bottom - y) < 20, `${i}`);
    assert.ok(radii.every((r, k) => !k || r < radii[k - 1]) && radii.at(-1) > 40);
  }
});

test("under the buttons of an upright phone there is still a place for it, whichever way", () => {
  const frame = { left: -172, right: 172, top: -312, bottom: 312 }, behind = [{ left: -172, right: 172, top: -312, bottom: -250 }, { left: -172, right: 60, top: -240, bottom: -130 }, { left: 30, right: 172, top: -240, bottom: -110 }, { left: -172, right: -50, top: 190, bottom: 312 }, { left: -14, right: 14, top: -20, bottom: 0 }];
  for (let i = 0; i < 48; i++) { const angle = (i / 48) * 2 * Math.PI; assert.ok(arrowPlace({ angle, radii: edgePlaces(angle, frame), behind, label: { width: 80, height: 16 } }), `${Math.round(i * 7.5)} degrees`); }
});

test("what is written at a mark is whole: inside the picture and under no button", () => {
  const size = { width: 120, height: 14 }, button = { left: 300, right: 360, top: 200, bottom: 260 };
  for (let sx = 0; sx <= 390; sx += 5) for (let sy = 150; sy <= 300; sy += 10) {
    const at = labelPlace({ sx, sy }, size, 390, [button]);
    assert.ok(at.sx >= 60 && at.sx <= 330, `${sx}`);
    assert.ok(at.sx + 60 <= button.left || at.sx - 60 >= button.right || at.sy + 7 <= button.top || at.sy - 7 >= button.bottom, `${sx}, ${sy}`);
  }
  assert.deepEqual(labelPlace({ sx: 150, sy: 100 }, size, 390, [button]), { sx: 150, sy: 100 });
});

test("in an open place nobody mops the floor", () => {
  const made = (open) => { let n = 0; const count = () => { n++; }, p = new Proxy({ open }, { get: (o, k) => (k in o ? o[k] : count) }); LOW.bucket(p, 0, 0, 0); return n; };
  assert.equal(made(true), 0); assert.ok(made(false) > 0);
});

const flat = (more = {}) => openScene({ tiles: new Uint8Array(32 * 32).fill(1), size: 32, ...more });
const meshes = (stage) => { const out = []; stage.scene.traverseVisible((o) => { if (o.isMesh) out.push(o); }); return out; };
const house = (stage) => { let g = null; stage.scene.traverseVisible((o) => { if (o.userData.kit) g = o; }); return g; };

test("SCENE: his figure and his ring are found in the picture in a compound as in the street", async () => {
  const stage = await flat(), view = inside([job(WATCH)]);
  for (let i = 0; i < 3; i++) stage.draw(view);
  const key = figureKey(view, 0), at = stage.client.figureOnScreen(key), round = stage.client.ringOnScreen(key);
  assert.ok(at && round, key);
  const feet = stage.client.inAreaOnScreen(12.5, 12.5);
  assert.ok(Math.hypot(at.feet.sx - feet.sx, at.feet.sy - feet.sy) < 12);
  assert.equal(figureKey({ ...view, agents: [{ ...view.agents[0], insideAreaId: -1 }] }, 0), "agent:0");
  assert.match(MAIN, /renderer\?\.figureOnScreen\(figureKey\(lastView, own\.id\)\)/);
  assert.match(MAIN, /renderer\?\.ringOnScreen\(figureKey\(lastView, own\.id\)\)/);
  // A message keeps off him and off the buttons, and not off the advice, which makes way for it.
  assert.doesNotMatch(MAIN.match(/function placeToasts[\s\S]*?\n\}/)[0].replace(/\/\/.*$/gm, ""), /#step/);
});

test("SCENE: the disruptor's shot at a guest is drawn, a rival's too, and nobody's who is not in the picture", async () => {
  const stage = await flat(), seen = () => { let light = 0, over = 0; stage.scene.traverseVisible((o) => { if (o.isPointLight) light += o.intensity; if (o.isMesh && o.renderOrder === 6) over++; }); return { light, over }; };
  const aim = [{ kind: "guest", id: 0, cellX: 12, cellY: 11, blocked: null }], armed = { drawn: 2, aim, itemReadyIn: 0, disruptor: { charges: 3, of: 3, nextIn: 0 } };
  const view = inside([job(WATCH)], armed, { guests: [guest(0, 12, 11)], occupants: [{ id: 9, x: 14, y: 11, state: 1, firmId: 1 }] });
  for (let i = 0; i < 60; i++) stage.draw(view);
  const quiet = seen();
  stage.client.fired(figureKey(view, 0), stage.client.overlay().aims[0]);
  stage.draw(view, 0.02);
  assert.ok(seen().light > quiet.light, "no flash at the tap");
  stage.draw(view, 0.15);
  const stunned = (agentId, guestId = 0) => { stage.client.stunned({ type: "guestStunned", areaId: 0, guestId, agentId }, view); stage.draw(view, 0.02); const more = seen().over - quiet.over; for (let i = 0; i < 20; i++) stage.draw(view, 0.1); return more; };
  assert.ok(stunned(0) >= 2, "no line");
  assert.ok(stunned(9) >= 2, "a rival's");
  assert.equal(stunned(77), 0, "told of somebody he does not see");
  assert.equal(stunned(0, 5), 0, "a guest who is not in the view");
  assert.match(MAIN, /if \(e\.type === "guestStunned"\) renderer\.stunned\(e, s\.view\)/);
});

test("SCENE: of the guests who run the nearest one out of the picture is told, and only that", async () => {
  const stage = await flat({ width: 320, height: 180 }), told = (guests, him = {}) => { const view = inside([job(WATCH)], { areaCol: 2, areaRow: 2, ...him }, { guests }); for (let i = 0; i < 90; i++) stage.draw(view); return stage.client.overlay().runner; };
  const far = guest(0, W - 2, H - 2, { runs: 1 }), farther = guest(1, W - 1, H - 1, { runs: 1 });
  const one = told([far]);
  assert.ok(one && (one.sx < 0 || one.sy < 0 || one.sx > 320 || one.sy > 180));
  const same = told([farther, far]);
  assert.ok(Math.hypot(same.sx - one.sx, same.sy - one.sy) < 1, "the nearer of the two");
  assert.equal(told([{ ...far, runs: 0 }]), null, "a guest who only stands there");
  assert.equal(told([{ ...far, stunned: 1 }]), null);
  assert.equal(told([guest(0, 3, 2, { runs: 1 })]), null, "in the picture");
  stage.draw(streetView(32, { agents: [operative(15, 15)] }));
  assert.equal(stage.client.overlay().runner, null, "and none in the street");
  assert.match(MAIN, /const \{ aims, words, runner \} = overlayNow\(\);[\s\S]{1,400}?placeRunner\(runner, aims\);\s+placeArrow\(aims\);/);
});

test("SCENE: guests stand in their rings as everybody else does, and passers-by in the street do not", async () => {
  const stage = await flat(), marked = () => meshes(stage).filter((o) => o.isInstancedMesh && o.count && o.userData.part !== "shade").map((o) => o.material.stencilWrite);
  const street = streetView(32, { agents: [operative(15, 15)], civilians: [{ id: 1, x: 16, y: 15, offX: 0, offY: 0, facing: 0, fleeing: 0 }] }), house = inside([], {}, { guests: [guest(0, 12, 11, { runs: 1 })] });
  for (const [view, keepsOff] of [[street, false], [house, true], [street, false]]) { stage.draw(view); assert.ok(marked().length >= 3 && marked().every((on) => on === keepsOff)); }
});

test("SCENE: it is cleared when the last guest has gone, and the new house is drawn with the programs of the old one", async () => {
  const stage = await flat(), view = (open, guests) => inside([], {}, { guests }, open);
  stage.draw(view(1, [guest(0, 12, 11)])); const open = house(stage);
  stage.draw(view(0, [guest(0, 12, 11)])); assert.equal(house(stage), open, "chairs on the tables round a guest");
  const shaders = stage.shaders.length;
  stage.draw(view(0, [])); assert.notEqual(house(stage), open);
  assert.equal(stage.shaders.length, shaders, "the card had to make its programs anew, and the picture stands still for that");
  let left = 0; stage.scene.traverse((o) => { if (o.userData.kit) left++; });
  assert.equal(left, 1, "the old house stayed");
});
