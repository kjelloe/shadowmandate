// test/client_interface.test.js — the interface's own rules, without a browser (CF-8,
// S12). What lies over what is measured in one: `npm run mobile`.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { nextStep, nearestStep, defaultZoom, createWheel } from "../client/js/zoom.js";
import { createToasts, placeFor, SHOW_MS, HURRY_MS } from "../client/js/toasts.js";
import { SHORTCUTS, PRINTED, shortcutFor, isTaken, tabAfter } from "../client/js/keys.js";
import { pictureShift } from "../client/js/panes.js";
import { isLate } from "../client/js/smooth.js";
import { CITY_TABS, legendRows } from "../client/js/models.js";
import { createMinimap } from "../client/js/minimap.js";
import { FIGURE_HEIGHT } from "../client/js/asset_factory.js";
import { json, openScene, operative, streetView } from "./feel_scene.js";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const TOKENS = json("client/assets/metadata/style_tokens.json"), { steps } = TOKENS.camera;
const EN = json("client/i18n/en.json"), NO = json("client/i18n/no.json");
const HTML = read("client/index.html"), MAIN = read("client/js/main.js").replace(/^\s*\/\/.*$/gm, "");

// ── Zoom ───────────────────────────────────────────────────────────────────

test("the zoom steps go up, each by enough to be seen and by no more than double", () => {
  assert.ok(steps.includes(3.5), "the ruled street zoom is one of them (playtest 12)");
  assert.deepEqual([steps[0], steps.at(-1)], [1.5, 70], "the range is the one there was");
  for (let i = 1; i < steps.length; i++) {
    const ratio = steps[i] / steps[i - 1];
    assert.ok(ratio > 1.3 && ratio <= 2, `${steps[i - 1]} to ${steps[i]}`);
  }
});

test("a step goes to the next zoom that looks different, and stops at both ends", () => {
  assert.equal(nextStep(steps, 3.5, 1), 5);
  assert.equal(nextStep(steps, 3.5, -1), 2.5);
  assert.equal(nextStep(steps, 5.16, -1), 3.5, "from the drawn-weapon picture, 5 would be no change");
  assert.equal(nextStep(steps, 4.8, 1), 8);
  assert.equal(nextStep(steps, steps[0], -1), steps[0]);
  assert.equal(nextStep(steps, steps.at(-1), 1), steps.at(-1));
  assert.equal(nextStep(steps, 3.5, 2), 8);
  assert.deepEqual([3.9, 4.4, 1, 200].map((z) => nearestStep(steps, z)), [3.5, 5, 1.5, 70]);
});

test("a wheel's notch is one step, and a touchpad needs a stroke for one", () => {
  const notch = createWheel();
  assert.deepEqual([notch({ deltaY: 120 }, 0), notch({ deltaY: 100 }, 20), notch({ deltaY: -100 }, 40), notch({ deltaY: 3, deltaMode: 1 }, 60)], [1, 1, -1, 1]);
  const pad = createWheel(), stroke = Array.from({ length: 30 }, (_, i) => pad({ deltaY: 8 }, i * 16));
  assert.equal(stroke.reduce((a, b) => a + b), 2, "240 pixels are two steps");
  assert.ok(stroke.slice(0, 12).every((s) => s === 0));
  const rest = createWheel();
  for (let i = 0; i < 40; i++) assert.equal(rest({ deltaY: 30 }, i * 400), 0, "small moves with pauses between them add up to nothing");
  const turn = createWheel();
  assert.deepEqual([turn({ deltaY: 55 }, 0), turn({ deltaY: -55 }, 10), turn({ deltaY: -55 }, 20)], [0, 0, -1], "turning round starts again");
  const pinch = createWheel();
  assert.equal([5, 5, 5, 5].map((d, i) => pinch({ deltaY: d, ctrlKey: true }, i * 16)).reduce((a, b) => a + b), 1);
});

test("before he chooses, the zoom suits the screen", () => {
  const zoom = (w, h) => defaultZoom(steps, TOKENS.camera.default, w / h);
  for (const [w, h] of [[1280, 720], [1920, 1080], [640, 360], [768, 1024], [900, 900]]) assert.equal(zoom(w, h), 3.5, `${w}x${h}`);
  // An upright phone, the widest and the one inside a browser's bars too (D99): on it he was 16 pixels high.
  for (const [w, h] of [[390, 844], [360, 640], [430, 932], [412, 650], [320, 568]]) assert.equal(zoom(w, h), 2.5, `${w}x${h}`);
  for (const [w, h] of [[844, 390], [932, 430], [3440, 1440]]) assert.equal(zoom(w, h), 5, `${w}x${h}: too low a picture for 3.5`);
});

const flat = (width, height) => openScene({ tiles: new Array(32 * 32).fill(3), size: 32, width, height });
const street = (more = {}) => streetView(32, { agents: [operative(16, 16, { drawn: 0, aim: [], ...more })] });
const settle = (stage, view = street()) => { for (let i = 0; i < 120; i++) stage.draw(view); };

test("SCENE: buttons and pinch end on a step, glide there, and what he chose stays his", async () => {
  const stage = await flat(844, 390), cells = () => stage.client.inspect().shownCells;
  const across = () => { const { camera } = stage.client.inspect(); return camera.right - camera.left; };
  settle(stage);
  assert.equal(cells(), 5);
  assert.ok(Math.abs(across() - 5) < 1e-6, "the picture is not where the zoom is");
  stage.client.zoomStep(1);
  assert.equal(cells(), 8);
  stage.draw(street());
  assert.ok(across() > 5.1 && across() < 7.5, `one frame later: ${across()}`);
  stage.client.zoomBy(0.8);
  assert.ok(Math.abs(cells() - 6.4) < 1e-9, "under the fingers it follows them");
  stage.client.settleZoom();
  assert.equal(cells(), 8);
  stage.client.zoomStep(-1);
  stage.client.zoomStep(-1);
  settle(stage);
  settle(stage, street({ drawn: 3 }));
  assert.ok(cells() > 5, "the camera helps with a drawn weapon");
  stage.client.zoomStep(-1);
  const his = cells();
  settle(stage, street({ drawn: 3 }));
  assert.equal(cells(), his, "and the camera took his zoom back");
  settle(stage);
  assert.equal(cells(), his);
});

test("SCENE: a turned phone gets the zoom of its new shape, unless he has chosen one", async () => {
  for (const chosen of [false, true]) {
    const stage = await flat(390, 844);
    settle(stage);
    assert.equal(stage.client.inspect().shownCells, 2.5);
    if (chosen) for (let i = 0; i < 3; i++) stage.client.zoomStep(1);
    Object.assign(stage.canvas, { clientWidth: 844, clientHeight: 390 });
    stage.client.resize();
    settle(stage);
    assert.equal(stage.client.inspect().shownCells, chosen ? 8 : 5);
    Object.assign(stage.canvas, { clientWidth: 390, clientHeight: 844 });
    stage.client.resize();
    settle(stage);
    assert.equal(stage.client.inspect().shownCells, chosen ? 8 : 2.5, "turned back");
  }
});

test("SCENE: an upright phone goes as far out as before, step by step, and he is a third larger on it", async () => {
  const stage = await flat(390, 844), cells = () => stage.client.inspect().shownCells, seen = [];
  settle(stage);
  const { feet, head } = stage.client.figureOnScreen("agent:0");
  assert.ok(feet.sy - head.sy > 1.35 * ((FIGURE_HEIGHT * TOKENS.scale.figure * Math.SQRT1_2 * 390) / 3.5), `${(feet.sy - head.sy).toFixed(1)} pixels`);
  for (let i = 0; i < steps.length; i++) { seen.push(cells()); stage.client.zoomStep(1); }
  assert.deepEqual(seen, [...steps.filter((s) => s >= 2.5), 70]);
});

// ── Where he stands beside a pane ──────────────────────────────────────────

test("beside a pane he stands in the middle of what is free, above one from below, and else where he was", () => {
  assert.deepEqual(pictureShift({ width: 1280, height: 720 }), { x: 0, y: 0 });
  const beside = pictureShift({ width: 640, height: 360, left: 156, pane: { left: 333, right: 632, top: 46 } });
  assert.equal(320 + beside.x, Math.round((156 + 333) / 2)); assert.equal(beside.y, 0);
  const below = pictureShift({ width: 360, height: 640, left: 196, pane: { left: 8, right: 352, top: 346 } });
  assert.equal(below.x, 0); assert.ok(320 + below.y <= 346 - 60, "his boots are too near the pane");
  assert.deepEqual(pictureShift({ width: 390, height: 844, left: 200, pane: { left: 8, right: 382, top: 500 } }), { x: 0, y: 0 }, "far enough already");
  assert.deepEqual(pictureShift({ width: 640, height: 360, left: 156, pane: { left: 164, right: 476, top: 46 } }), { x: 0, y: 0 }, "nobody is in the field to be seen");
});

test("SCENE: the picture moves over by exactly that, and a tap still finds the street", async () => {
  const stage = await flat(640, 360), place = () => stage.client.groundOnScreen(16.5, 16.5);
  settle(stage);
  const before = place(), cell = stage.client.screenToCell(before.sx, before.sy);
  stage.client.shiftPicture(-75, -30);
  settle(stage);
  const after = place();
  assert.ok(Math.hypot(after.sx - before.sx + 75, after.sy - before.sy + 30) < 0.6, JSON.stringify({ before, after }));
  assert.deepEqual([stage.client.screenToCell(after.sx, after.sy)].map(({ x, y }) => [x, y]), [[cell.x, cell.y]]);
});

test("SCENE: the frame on the radar is what the picture shows, at any zoom and turn", async () => {
  const stage = await flat(640, 360);
  for (const turn of [0, 1]) {
    stage.client.rotateBy(turn);
    settle(stage);
    const frame = stage.client.groundFrame();
    const corners = frame.map(({ x, y }) => stage.client.groundOnScreen(x, y)).map(({ sx, sy }) => [Math.round(sx) + 0, Math.round(sy) + 0]);
    assert.deepEqual(corners, [[0, 0], [640, 0], [640, 360], [0, 360]]);
    assert.ok(Math.abs(Math.hypot(frame[1].x - frame[0].x, frame[1].y - frame[0].y) - 3.5) < 1e-6);
  }
});

test("the radar draws that frame, in the colour the legend gives it", async () => {
  await flat(64, 64);                                    // loads the tokens
  const drawn = [];
  let path = [];
  const ctx = new Proxy({ strokeStyle: "" }, {
    get: (o, k) => (k === "beginPath" ? () => { path = []; } : k === "lineTo" ? (x, y) => path.push([x, y]) : k === "stroke" ? () => drawn.push({ path, colour: o.strokeStyle }) : k in o ? o[k] : () => {}),
    set: (o, k, v) => { o[k] = v; return true; },
  });
  const map = createMinimap({ getContext: () => ctx, clientWidth: 128, width: 128, height: 128 });
  const frame = [{ x: 10, y: 10 }, { x: 14, y: 14 }, { x: 10, y: 18 }, { x: 6, y: 14 }];
  map.draw(streetView(64), null, frame);
  assert.deepEqual(drawn.filter((d) => d.colour === TOKENS.marks.viewFrame).map((d) => d.path), [[[20, 20], [28, 28], [20, 36], [12, 28]]]);
});

// ── Short messages ─────────────────────────────────────────────────────────

test("no more messages than there is room for, the others wait and nobody is lost", () => {
  const box = createToasts(), up = (now, room = 1) => box.at(room, now).shown.map((x) => x.text);
  box.add("one", false, 1, 0); box.add("two", true, 1, 10); box.add("three", false, 1, 20);
  assert.deepEqual(up(30), ["one"]);
  assert.deepEqual(up(HURRY_MS - 1), ["one"]);
  assert.deepEqual(up(HURRY_MS), ["two"], "while one waits the others go sooner");
  assert.deepEqual(up(2 * HURRY_MS), ["three"]);
  assert.deepEqual(up(2 * HURRY_MS + SHOW_MS - 1), ["three"], "nobody waits: it has its full time");
  assert.deepEqual(up(2 * HURRY_MS + SHOW_MS), []);
  box.add("a", false, 2, 9e4); box.add("b", false, 2, 9e4);
  assert.deepEqual(up(9e4, 2), ["a", "b"]);
});

test("the same message twice is one message for longer, and an alarm outlasts a crowd", () => {
  const box = createToasts(), up = (now) => box.at(1, now).shown.map((x) => x.text);
  box.add("no", true, 1, 0);
  const [{ id }] = box.at(1, 0).shown;
  box.add("no", true, 1, 3000);
  assert.deepEqual(box.at(1, 5000).shown.map((x) => x.id), [id], "it is not made anew");
  assert.equal(box.at(1, 5000).next, 2000);
  assert.deepEqual(up(7000), []);
  box.add("up", false, 1, 1e5);
  box.add("ALARM", true, 1, 1e5);
  for (let i = 0; i < 9; i++) box.add(`chatter ${i}`, false, 1, 1e5);
  assert.deepEqual(up(1e5 + HURRY_MS), ["ALARM"]);
});

test("messages stand low, move out of somebody's way, and take the least bad place if all are taken", () => {
  const box = (left, top, size = 40) => ({ left, top, right: left + size, bottom: top + size });
  const places = [box(100, 300), box(200, 300), box(100, 0)], [low, right, high] = places;
  assert.equal(placeFor(places, []), "low");
  assert.equal(placeFor(places, [box(130, 330, 5)]), "right");
  assert.equal(placeFor(places, [low, right]), "high");
  assert.equal(placeFor(places, [low, right, high, box(100, 0), box(100, 300)]), "right");
  assert.equal(placeFor(places, [box(140, 300)]), "low", "beside it is not over it");
  assert.equal(placeFor([[box(0, 300), box(0, 100)], [box(130, 330, 5), box(0, 300)], high], [box(0, 100)]), "right", "what they push along counts too");
});

// ── The keyboard ───────────────────────────────────────────────────────────

const KEYS = SHORTCUTS.flatMap((s) => s.keys);
const ACTS = MAIN.slice(MAIN.indexOf("const ACTS = {"), MAIN.indexOf("\n};", MAIN.indexOf("const ACTS = {")));
test("every key does one thing, and the page has the button it presses", () => {
  assert.equal(new Set(KEYS.map(([k]) => k)).size, KEYS.length, "two things on one key");
  for (const [match, print, selector, act] of KEYS) {
    const event = /^Digit/.test(match) ? { key: "&", code: match } : { key: match };
    assert.deepEqual(shortcutFor(event), { print, selector, act: act ?? null });
    if (act) assert.match(ACTS, new RegExp(`\\b${act}(:|\\()`), `${print} does nothing`);
    assert.ok(selector || act, `${print} does nothing`);
    for (const [, id] of (selector ?? "").matchAll(/#([\w-]+)/g)) assert.ok(HTML.includes(`id="${id}"`), `${print} presses #${id}, which is not there`);
  }
  for (const { textKey } of SHORTCUTS) for (const texts of [EN, NO]) assert.ok(texts[textKey], textKey);
  assert.ok(PRINTED.length >= 15 && PRINTED.every(([, print, selector]) => selector && print.length === 1));
});

test("every button that can be on the street has a key", () => {
  const actions = [...HTML.slice(HTML.indexOf('id="actions"'), HTML.indexOf('id="evac"')).matchAll(/<button id="([\w-]+)"/g)].map((m) => m[1]);
  assert.equal(actions.length, 11);
  for (const id of [...actions, "city-btn", "evac-cancel"]) assert.ok(KEYS.some(([, , s]) => s?.includes(`#${id}`)), `no key for #${id}`);
});

test("the page leaves a key alone that already means something", () => {
  const input = { tag: "INPUT", type: "text" }, slider = { tag: "INPUT", type: "range" }, button = { tag: "BUTTON" };
  assert.ok(isTaken("e", input) && isTaken("Enter", input) && !isTaken("Escape", input), "typing a recovery code");
  assert.ok(isTaken("Enter", button) && isTaken("Enter", { tag: "LI", role: "button" }) && !isTaken("e", button));
  assert.ok(!isTaken("e", slider) && !isTaken("Enter", null));
  for (const held of ["ctrlKey", "metaKey", "altKey"]) assert.equal(shortcutFor({ key: "r", [held]: true }), null, "Ctrl+R loads the page again");
  assert.equal(shortcutFor({ key: "E" }).print, "E");
  assert.equal(shortcutFor({ key: "=" }).print, "+");
  assert.equal(shortcutFor({ key: "z" }), null);
  assert.deepEqual(["ArrowRight", "ArrowLeft", "Home", "End", "x"].map((k) => tabAfter(k, 0, 12)), [1, 11, 0, 11, null]);
});

// ── The page ───────────────────────────────────────────────────────────────

test("a sign for a button has words for whoever cannot see it, in both languages", () => {
  for (const [tag] of HTML.matchAll(/<button[^>]*>(?=[^<\w])[^<]+<\/button>/g)) assert.match(tag, /data-i18n-label="/, tag);
  assert.ok(!/aria-label="/.test(HTML), "words in the page itself are in one language only");
  for (const [, key] of HTML.matchAll(/data-i18n-label="([^"]+)"/g)) assert.ok(EN[key] && NO[key], key);
});

test("settings are the last tab, and every pane is there from the start", () => {
  assert.equal(CITY_TABS[0], "board");
  assert.equal(CITY_TABS.at(-1), "settings");
  for (const id of ["pixel-look", "rain-look", "sound-settings", "key-list"]) {
    assert.ok(HTML.indexOf(`id="${id}"`) > HTML.indexOf('id="city-pane-settings"'), id);
  }
});

test("marks of one colour in one group of the legend differ by shape", () => {
  const APART = ["siteOffered/terminal"];                // one in a street, one in a compound
  const shapes = Object.fromEntries(legendRows(TOKENS.marks).flatMap((g) => g.entries).map((e) => [e.mark, e.shape]));
  for (const [mark, shape] of Object.entries({ viewFrame: "frame", beamLive: "line", aimBlocked: "dashes", coverShop: "ring", patrol: "triangle", rival: "diamond", keyMark: "square" })) {
    assert.equal(shapes[mark], shape, `${mark} is not drawn like that`);
  }
  for (const { groupKey, entries } of legendRows(TOKENS.marks)) {
    for (const [i, a] of entries.entries()) for (const b of entries.slice(i + 1)) {
      // Drawn alike on purpose: a camera, and a guard who has seen you, in red.
      if (groupKey === "legend.group.threat" || groupKey === "legend.group.others") continue;
      if (APART.includes(`${a.mark}/${b.mark}`)) continue;
      assert.ok(a.colour !== b.colour || a.shape !== b.shape, `${a.mark} and ${b.mark} look the same`);
    }
  }
});

// ── Everybody can read it (CF-9) ───────────────────────────────────────────

test("the page says which language it is in, and nobody is kept from enlarging it", async () => {
  const { loadLocale } = await import("../client/js/i18n.js"), had = [globalThis.document, globalThis.fetch];
  try {
    globalThis.document = { documentElement: { lang: "en" } };
    globalThis.fetch = async (path) => ({ json: async () => json(`client/${path}`) });
    await loadLocale("no");
    assert.equal(document.documentElement.lang, "nb");
    await loadLocale("en");
    assert.equal(document.documentElement.lang, "en");
  } finally { [globalThis.document, globalThis.fetch] = had; }
  const meta = HTML.match(/<meta name="viewport"[^>]*>/)[0];
  assert.ok(!/user-scalable|maximum-scale/.test(meta), meta);
});

test("every module of the client is reached from a page", () => {
  const seen = new Set(), todo = ["main.js", "gallery.js"];
  while (todo.length) {
    const file = todo.pop();
    if (seen.has(file)) continue;
    seen.add(file);
    for (const [, next] of read(`client/js/${file}`).matchAll(/(?:from|import\()\s*"\.\/([\w-]+\.js)"/g)) todo.push(next);
  }
  assert.deepEqual(readdirSync(new URL("../client/js", import.meta.url)).filter((f) => !seen.has(f)), []);
});

test("the mark of the arrow keys has a hue of its own among the marks", () => {
  const hue = (hex) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255), top = Math.max(r, g, b), d = top - Math.min(r, g, b);
    return { full: d / top, deg: d && ((top === r ? (g - b) / d : top === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60 + 360) % 360 };
  };
  const own = hue(TOKENS.marks.keyMark);
  for (const [name, hex] of Object.entries(TOKENS.marks)) {
    // Traffic is no mark on the ground, and pale ones are told apart by being pale.
    if (["keyMark", "hoverCar"].includes(name) || hue(hex).full < 0.45) continue;
    const apart = Math.abs(((hue(hex).deg - own.deg + 540) % 360) - 180);
    assert.ok(apart >= 25, `${name} ${hex} is ${apart.toFixed(0)} degrees away`);
  }
});

test("what happened during a gap in the views is not played as if it were now", () => {
  assert.deepEqual([[null, 900], [100, 101], [100, 120], [100, 121]].map(([a, b]) => isLate(a && { tick: a }, { tick: b })), [false, false, false, true]);
  assert.match(MAIN, /const late = isLate\(lastView, s\.view\);\s*paint\(/, "asked before the view is taken for the last one");
  assert.match(MAIN, /of late \? \[\] : events[^}]*renderer\.shot/);
  // Two hundred events of a gap are still no more messages than there is room for.
  const box = createToasts();
  for (let i = 0; i < 200; i++) box.add(`event ${i}`, i % 7 === 0, 2, 0);
  let shown = 0;
  for (let now = 0, next = 0; next !== null && now < 1e6; now += next) ({ next } = box.at(2, now)), shown++;
  assert.ok(shown < 12, `${shown} rounds of messages`);
});

test("the picker does not promise the door", () => {
  for (const [texts, near] of [[EN, /or near it/], [NO, /eller nær den/]]) assert.match(texts["dropzone.near"], near);
});
