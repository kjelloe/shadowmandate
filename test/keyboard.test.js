// test/keyboard.test.js — playing without a pointer (CF-9, S12; D86/Q145): the mark of the
// arrow keys in all four views, the targets of Tab, and what in the picture gives way. The
// real page is played with keys alone in `npm run ui`.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ARROWS, createKeyMark, openIn, targetAfter } from "../client/js/keymark.js";
import { isTaken, rowAfter, shortcutFor, SHORTCUTS } from "../client/js/keys.js";
import { arrowPlace } from "../client/js/panes.js";
import { ringShows, markLead } from "../client/js/scene.js";
import { json, openScene, operative, streetView, at } from "./feel_scene.js";
import { makeWorld, placeAgent, RULES } from "./helpers.js";
import { isPassable, TILE_COUNT } from "../engine/terrain.js";
import { AT_WALL, AT_COURT, AT_CORRIDOR, AT_DOOR, AT_COVER } from "../engine/areas.js";
import { buildView } from "../engine/view.js";
import { validate } from "../engine/commands.js";

const TOKENS = json("client/assets/metadata/style_tokens.json"), SIZE = 32;
const MAIN = readFileSync(new URL("../client/js/main.js", import.meta.url), "utf8").replace(/^\s*\/\/.*$/gm, "");
const field = { from: { x: 16, y: 16 }, quarter: 0, width: SIZE, height: SIZE, open: () => true };
const DIRECTION = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };

const flat = (width = 640, height = 360, tiles = new Array(SIZE * SIZE).fill(3)) => openScene({ tiles, size: SIZE, width, height });
const view = (more = {}) => streetView(SIZE, { agents: [operative(16, 16, { drawn: 0, aim: [], ...more })] });
const settle = (stage, v, n = 120) => { for (let i = 0; i < n; i++) stage.draw(v); };

test("SCENE: in each of the four views an arrow moves the mark that way on the screen, one cell", async () => {
  const stage = await flat();
  for (let turn = 0; turn < 4; turn++) {
    settle(stage, view());
    const quarter = stage.client.quarter(), screen = ({ x, y }) => stage.client.groundOnScreen(x + 0.5, y + 0.5);
    assert.equal(quarter, turn);
    for (const key of ARROWS) {
      const mark = createKeyMark(), [right, down] = DIRECTION[key];
      let before = { x: 16, y: 16 };
      const start = screen(before);
      for (let n = 1; n <= 6; n++) {
        const now = { ...mark.press(key, { ...field, quarter }) }, a = screen(before), b = screen(now);
        assert.equal(Math.abs(now.x - before.x) + Math.abs(now.y - before.y), 1, "one cell, to one with a side in common");
        assert.ok((b.sx - a.sx) * right + (b.sy - a.sy) * down > 20, `${key} in view ${turn}: ${JSON.stringify([a, b])}`);
        before = now;
        // Held down it goes straight: every second cell is on the line again.
        const off = right ? b.sy - start.sy : b.sx - start.sx;
        if (n % 2 === 0) assert.ok(Math.abs(off) < 0.5, `${key} in view ${turn} drifts by ${off}`);
      }
    }
    stage.client.rotateBy(1);
  }
});

test("the four arrows lead to the four neighbours, and back again", () => {
  const first = ARROWS.map((key) => createKeyMark().press(key, field)).map(({ x, y }) => `${x - 16},${y - 16}`);
  assert.equal(new Set(first).size, 4, first.join(" "));
  for (const [there, back] of [["ArrowUp", "ArrowDown"], ["ArrowLeft", "ArrowRight"]]) {
    for (const [a, b] of [[there, back], [back, there]]) {
      const mark = createKeyMark();
      const one = mark.press(a, field), two = mark.press(a, field);
      assert.deepEqual([mark.press(b, field), two === one], [one, false], `${a} twice, ${b}: the last step is taken back`);
      const again = createKeyMark();
      again.press(a, field);
      assert.deepEqual(again.press(b, field), { x: 16, y: 16 }, `${a}, ${b}`);
    }
  }
});

test("there is no cell he cannot get to, whatever he pressed before", () => {
  const seen = new Set(), todo = [[]];
  while (todo.length) {
    const path = todo.shift(), mark = createKeyMark();
    for (const key of path) mark.press(key, field);
    if (path.length) seen.add(`${mark.cell.x - 16},${mark.cell.y - 16}`);
    if (path.length < 6) for (const key of ARROWS) todo.push([...path, key]);
  }
  for (let x = -2; x <= 2; x++) for (let y = -2; y <= 2; y++) assert.ok(seen.has(`${x},${y}`), `${x},${y}`);
});

test("it follows a street, stays in the city, and starts from him again after Esc or a turn", () => {
  // A street that goes up and to the left on the screen: held down, the arrow stays on it.
  const tiles = new Array(SIZE * SIZE).fill(4);
  for (let x = 0; x < SIZE; x++) tiles[16 * SIZE + x] = 1;
  const street = { ...field, open: openIn(tiles, SIZE) }, mark = createKeyMark();
  for (let i = 1; i <= 16; i++) assert.deepEqual(mark.press("ArrowUp", street), { x: 16 - i, y: 16 });
  for (let i = 0; i < 40; i++) mark.press("ArrowUp", { ...field, open: () => false });
  assert.ok(mark.cell.x >= 0 && mark.cell.y >= 0, JSON.stringify(mark.cell));
  for (let i = 0; i < 90; i++) mark.press("ArrowDown", field);
  assert.ok(mark.cell.x < SIZE && mark.cell.y < SIZE, JSON.stringify(mark.cell));
  mark.clear();
  assert.equal(mark.cell, null);
  assert.deepEqual(mark.press("ArrowUp", field), { x: 16, y: 15 });
  assert.deepEqual(mark.press("ArrowDown", { ...field, quarter: 1 }), { x: 17, y: 15 }, "after a turn the last step means nothing");
});

test("what the mark takes for ground is what the engine lets somebody walk on", () => {
  for (let tile = 0; tile < TILE_COUNT; tile++) assert.equal(openIn([tile], 1)(0, 0), isPassable(tile), `tile ${tile}`);
  for (const tile of [AT_WALL, AT_COURT, AT_CORRIDOR, AT_DOOR, AT_COVER]) assert.equal(openIn([tile], 1)(0, 0), tile !== AT_WALL, `indoors ${tile}`);
});

const squareOf = (stage) => { let found = null; stage.scene.traverseVisible((o) => { if (o.userData.role === "keyMark") found = o; }); return found; };

test("SCENE: the mark stands on its cell in its own colour, and looks the same whoever is there", async () => {
  const looks = [];
  for (const rival of [null, { id: 5, firmId: 1, x: at(18), y: at(15), facing: 0, state: 1, detection: 0, drawn: 0, protected: 0 }]) {
    const stage = await flat(), v = { ...view(), rivals: rival ? [rival] : [] };
    settle(stage, v);
    assert.equal(squareOf(stage), null, "there is one before a key was pressed");
    stage.client.setMark({ x: 18, y: 15 });
    settle(stage, v);
    const mark = squareOf(stage);
    assert.deepEqual([mark.position.x, mark.position.z], [18.5, 15.5]);
    assert.equal(`#${mark.material.color.getHexString().toUpperCase()}`, TOKENS.marks.keyMark);
    assert.equal(mark.material.depthTest, false, "a house may not hide it");
    looks.push([mark.position.toArray(), mark.scale.toArray(), mark.material.opacity, mark.geometry.parameters]);
    stage.client.setMark(null);
    settle(stage, v);
    assert.equal(squareOf(stage), null);
  }
  assert.deepEqual(looks[0], looks[1], "it tells that somebody stands there");
});

test("SCENE: the camera goes along with the mark, in all four views, and back to him without it", async () => {
  for (const [width, height] of [[640, 360], [390, 844]]) {
    const stage = await flat(width, height), place = (x, y) => stage.client.groundOnScreen(x, y);
    for (let turn = 0; turn < 4; turn++) {
      settle(stage, view());
      const home = place(16.5, 16.5);
      stage.client.setMark({ x: 22, y: 12 });
      settle(stage, view());
      const { sx, sy } = place(22.5, 12.5);
      assert.ok(Math.abs(sx - width / 2) < width * 0.28 && Math.abs(sy - height / 2) < height * 0.28, `${width}x${height}, view ${turn}: ${sx.toFixed()},${sy.toFixed()}`);
      stage.client.setMark(null);
      settle(stage, view());
      const back = place(16.5, 16.5);
      assert.ok(Math.hypot(back.sx - home.sx, back.sy - home.sy) < 1, "the camera stayed out there");
      stage.client.rotateBy(1);
    }
  }
  assert.equal(markLead(0.2, 1.75), 0, "near him the picture does not move");
});

test("Tab goes through the engine's targets both ways and then lets go", () => {
  const targets = [{ at: "rival:4" }, { at: "rival:9" }, { at: "patrol:1" }];
  const walk = (back) => { const out = []; let now = null; do { now = targetAfter(targets, now, back); out.push(now); } while (now); return out; };
  assert.deepEqual(walk(false), ["rival:4", "rival:9", "patrol:1", null]);
  assert.deepEqual(walk(true), ["patrol:1", "rival:9", "rival:4", null]);
  assert.equal(targetAfter([], null), null);
  assert.equal(targetAfter(targets, "rival:77"), "rival:4", "the one he had is gone");
});

test("SCENE: what Tab can choose is what the engine marked, and the chosen one is framed", async () => {
  const state = makeWorld(), { size, map: { cells } } = state;
  state.patrols = []; state.civilians = [];
  let spot = null;
  for (let y = 6; y < size - 6 && !spot; y++) for (let x = 6; x < size - 12; x++) if ([0, 1, 2].every((d) => cells[y * size + x + d] === 1)) { spot = { x, y }; break; }
  placeAgent(state, { cellX: spot.x, cellY: spot.y });
  placeAgent(state, { agentId: 1, firmId: 1, cellX: spot.x + 1, cellY: spot.y });
  state.agents[0].drawn = 3;
  const v = buildView(state, 0, RULES.detection), stage = await openScene({ tiles: cells, size });
  settle(stage, v);
  assert.deepEqual(stage.client.targets(), v.agents[0].aim.map((a) => ({ at: `rival:${a.id}`, blocked: a.blocked })));
  assert.equal(stage.client.targets().length, 1);
  stage.client.chooseTarget("rival:1");
  settle(stage, v);
  const mark = squareOf(stage);
  assert.ok(Math.hypot(mark.position.x - spot.x - 1.5, mark.position.z - spot.y - 0.5) < 0.6, "it is not round him");
  assert.ok(mark.scale.x < 0.6, "a target is a person and no cell");
  stage.client.chooseTarget("rival:3");
  settle(stage, v);
  assert.equal(squareOf(stage), null, "nobody of that name is marked");
});

test("Enter sends what a tap sends", () => {
  const go = MAIN.slice(MAIN.indexOf("function goToMark("), MAIN.indexOf("function nextTarget("));
  assert.match(go, /fireAt\(target\)/);
  assert.match(go, /session\.send\(\{ type: 20, agentId: own\.id, cellX: cell\.x, cellY: cell\.y \}\)/);
  assert.ok(validate({ type: 20, agentId: 0, cellX: 4, cellY: 7 }));
});

// ── The keys ───────────────────────────────────────────────────────────────

test("the arrows belong to a list, a slider or a panel when that has the focus", () => {
  for (const key of ARROWS) {
    assert.ok(isTaken(key, { tag: "INPUT", type: "range" }), "the volume");
    assert.ok(isTaken(key, { tag: "BUTTON", pane: true }), "a panel that scrolls");
    assert.ok(!isTaken(key, { tag: "BUTTON", pane: false }) && !isTaken(key, null) && !isTaken(key, { tag: "CANVAS" }));
    assert.equal(shortcutFor({ key }).act, "mark");
  }
  assert.deepEqual([rowAfter("ArrowDown", 0, 3), rowAfter("ArrowDown", 2, 3), rowAfter("ArrowUp", 0, 3), rowAfter("ArrowLeft", 1, 3), rowAfter("ArrowUp", 0, 0)], [1, 2, 0, null, null]);
});

test("every key that the page listens for is in the list of keys", () => {
  const listed = new Set(SHORTCUTS.flatMap((s) => s.keys.map(([k]) => k)));
  for (const key of [...ARROWS, "Enter", "Escape", "Tab"]) assert.ok(listed.has(key), key);
  // Named in the code, outside the table: only what the table has too, and what every list does.
  const named = new Set([...MAIN.matchAll(/ev\.key === "([^"]+)"|key === "([^"]+)"/g)].map((m) => m[1] ?? m[2]));
  for (const key of named) assert.ok(listed.has(key) || key === " ", `"${key}" does something and is in no list`);
});

// ── What gives way in the picture ──────────────────────────────────────────

test("SCENE: the arrow to the objective points where it is on the screen, whichever way the camera looks", async () => {
  const stage = await flat(), angles = [];
  for (let turn = 0; turn < 4; turn++) {
    settle(stage, view());
    const from = stage.client.groundOnScreen(16.5, 16.5), to = stage.client.groundOnScreen(26.5, 16.5);
    const angle = Math.atan2(to.sy - from.sy, to.sx - from.sx), { tip } = arrowPlace({ angle, width: 640, height: 360 });
    assert.ok(Math.abs(Math.atan2(tip.y, tip.x) - angle) < 1e-9);
    angles.push(Math.sign(tip.x) + "," + Math.sign(tip.y));
    stage.client.rotateBy(1);
  }
  assert.equal(new Set(angles).size, 4, `the same way in several views: ${angles.join(" ")}`);
  assert.match(MAIN, /angle: angleTo\(renderer\.groundOnScreen\(own\.x \/ 256, own\.y \/ 256\), renderer\.groundOnScreen\(arrowTo\.cellX \+ 0\.5, arrowTo\.cellY \+ 0\.5\)\)/);
});

test("the arrow to the objective lies on nobody he could shoot at", () => {
  const free = arrowPlace({ angle: 0, width: 640, height: 360 });
  assert.ok(free.tip.x > 100 && Math.abs(free.tip.y) < 1e-9);
  const apart = ({ tip, text }, p) => Math.min(Math.hypot(tip.x - p.x, tip.y - p.y), Math.hypot(text.x - p.x, text.y - p.y));
  let moved = 0, none = 0;
  for (let x = 20; x < 180; x += 5) {
    const place = arrowPlace({ angle: 0, width: 640, height: 360, clear: [{ x, y: 0 }] });
    if (!place) { none++; continue; }
    assert.ok(apart(place, { x, y: 0 }) >= 40, `target at ${x}`);
    if (place.tip.x !== free.tip.x) moved++;
  }
  const pane = { left: 60, right: 300, top: -100, bottom: 100 };
  assert.equal(arrowPlace({ angle: 0, width: 640, height: 360, pane }), null, "half behind a pane");
  assert.deepEqual(arrowPlace({ angle: Math.PI, width: 640, height: 360, pane }).tip.x, -free.tip.x);
  assert.ok(moved > 0 && none > 0 && none < 20, `${moved} moved, ${none} left out`);
});

const ringsOf = (stage, colour) => { const out = []; stage.scene.traverseVisible((o) => { if (o.userData.role === "hud" && o.material.color && `#${o.material.color.getHexString().toUpperCase()}` === colour) out.push(o); }); return out; };

test("SCENE: the rings of the HQ and the cover shop let go of whoever stands in them", async () => {
  assert.ok(ringShows(0) < 0.3 && ringShows(0.42) < 0.3 && ringShows(1) === 1);
  const shop = { id: 3, kind: 2, cellX: 20, cellY: 16, exitX: -1, exitY: -1 };
  const shown = async (x) => {
    const stage = await flat(), v = { ...view({ x: at(x), targetX: at(x) }), hq: { cellX: 12, cellY: 16 }, buildings: [shop] };
    settle(stage, v);
    return [TOKENS.marks.ownHq, TOKENS.marks.coverShop].map((c) => ringsOf(stage, c)[0]?.material.opacity);
  };
  const [[hqIn, shopFar], [hqFar, shopIn], [hqAway, shopAway]] = [await shown(12), await shown(20), await shown(16)];
  assert.ok(hqIn < 0.3 && shopIn < 0.3, `${hqIn} ${shopIn}`);
  assert.deepEqual([shopFar, hqFar, hqAway, shopAway], [1, 1, 1, 1]);
});

test("SCENE: a ring that a pane would cut in half is not there while the pane is open", async () => {
  const stage = await flat(), v = { ...view(), hq: { cellX: 17, cellY: 16 } }, there = () => ringsOf(stage, TOKENS.marks.ownHq).length;
  settle(stage, v);
  const { sx, sy } = stage.client.groundOnScreen(17.5, 16.5);
  assert.equal(there(), 1);
  stage.client.shiftPicture(0, 0, { left: sx + 5, right: 640, top: 40, bottom: 350 });
  settle(stage, v);
  assert.equal(there(), 0);
  stage.client.shiftPicture(0, 0, { left: sx + 120, right: 640, top: 40, bottom: 350 });
  settle(stage, v);
  assert.equal(there(), 1, "a pane beside it is no reason");
  stage.client.shiftPicture(0, 0, null);
  settle(stage, v);
  assert.equal(there(), 1, `${sx},${sy}`);
});

test("SCENE: he goes in through the door that opens for him, and comes out of it", async () => {
  const tiles = new Array(SIZE * SIZE).fill(4);
  for (let x = 0; x < SIZE; x++) tiles[17 * SIZE + x] = 1;
  tiles[16 * SIZE + 16] = 5;                               // a door, its street to the south
  const house = { id: 7, kind: 0, cellX: 16, cellY: 16, exitX: -1, exitY: -1 };
  const outside = { ...view(), buildings: [house] }, inside = { ...view({ state: 4, insideBuildingId: 7 }), buildings: [house] };
  const stage = await flat(640, 360, tiles), z = () => stage.people("agent")[0]?.position.z ?? null;
  settle(stage, outside);
  const leaf = () => { let l = null; stage.scene.traverseVisible((o) => { if (o.name === "leafL") l = o; }); return Math.abs(l.position.x); };
  const open = leaf(), street = z();
  assert.ok(street > 16.8, `he waits at the street side: ${street}`);
  const seconds = TOKENS.walk.doorSeconds, way = [];
  for (let i = 0; i < seconds * 30; i++) { stage.draw(inside); way.push(z()); }
  assert.ok(way.every((p, i) => p !== null && (i === 0 || p <= way[i - 1] + 1e-6)) && way.at(-1) < street - 0.2, "he is not seen going in");
  assert.ok(leaf() >= open - 1e-6, "through a door that is shut");
  settle(stage, inside);
  assert.equal(z(), null, "he still stands in the street");
  assert.ok(leaf() < open, "the door does not shut behind him");
  stage.draw(outside);
  assert.ok(z() < street - 0.2, "he comes out of nowhere");
  settle(stage, outside);
  assert.ok(Math.abs(z() - street) < 0.02);
  // Whoever is inside when the page is opened is not seen going in.
  const later = await flat(640, 360, tiles);
  later.draw(inside);
  assert.equal(later.people("agent").length, 0);
});

test("SCENE: with less motion wanted, the mark, the camera and the door have no way to go", async () => {
  globalThis.matchMedia = (q) => ({ matches: q.includes("reduced-motion") });
  try {
    const stage = await flat();
    settle(stage, view());
    stage.client.setMark({ x: 22, y: 12 });
    stage.draw(view());
    const once = stage.client.groundOnScreen(22.5, 12.5);
    settle(stage, view());
    const later = stage.client.groundOnScreen(22.5, 12.5);
    assert.ok(Math.hypot(once.sx - later.sx, once.sy - later.sy) < 2, JSON.stringify([once, later]));
    stage.draw({ ...view({ state: 4, insideBuildingId: 7 }), buildings: [] });
    assert.equal(stage.people("agent").length, 0);
  } finally { delete globalThis.matchMedia; }
});
