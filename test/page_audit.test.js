// test/page_audit.test.js — what the page audit of 2026-12-30 found (S12, S15): a look that drew nothing, words
// nobody could read, a page that moves for somebody who has asked for stillness.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { json, openScene, operative, streetView } from "./feel_scene.js";
import { makeWorld } from "./helpers.js";
import { createCityLook } from "../client/js/citylook.js";

const CSS = readFileSync(new URL("../client/style.css", import.meta.url), "utf8");

// ── Every shader there is, as three.js hands it to the card ────────────────

// What stands twice in one program, or is asked for and is not there, is refused by the card, and then nothing is
// drawn: the pixel look had the curve twice, its own and the renderer's. The glow pass wants a real
// card and is not among them: `npm run smoke` draws with it.
const defined = (source) => [...source.replace(/#else[\s\S]*?#endif/g, "").matchAll(/^\s*(?:highp |mediump |lowp )?(?:void|float|vec[234]|bool|int|mat[234])\s+(\w+)\s*\(([^)]*)\)\s*\{/gm)].map((m) => `${m[1]}(${m[2].split(",").map((p) => p.trim().replace(/^(const|in|out|inout)\s+/g, "").replace(/^(const|in|out|inout|highp|mediump|lowp)\s+/g, "").split(/\s+/)[0]).join()})`);

test("SCENE: no look hands the card a program that says a thing twice, in no level and not in pixels", async () => {
  const stage = await openScene({ tiles: new Array(256).fill(1), size: 16 }), view = streetView(16, { agents: [operative(6, 6)] });
  for (const level of ["low", "medium", "high"]) { stage.client.setQuality(level); stage.draw(view); }
  const before = stage.shaders.length;
  stage.client.setPixelLook(true);
  stage.draw(view);
  assert.ok(before > 8 && stage.shaders.length > before, `${before} shaders, ${stage.shaders.length} with the pixel look`);
  assert.ok(stage.shaders.some((s) => /bayer/.test(s) && /gradeMap/.test(s)), "the pixel look's own is among them");
  for (const source of stage.shaders) {
    const names = defined(source), twice = names.filter((n, i) => names.indexOf(n) !== i);
    assert.deepEqual(twice, [], source.split("\n").find((l) => l.includes(`${twice[0]?.split("(")[0]}(`)));
  }
});

// ── The words at the arrow ─────────────────────────────────────────────────

const rule = (selector) => CSS.match(new RegExp(`${selector.replace(/[#.]/g, "\\$&")} \\{([^}]*)\\}`))[1];
const parts = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const light = (rgb) => rgb.map((v) => (v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
const contrast = (a, b) => { const [x, y] = [light(a), light(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

test("the words at the arrow can be read on any ground there is, white paper included", () => {
  const way = parts(CSS.match(/--way: (#[0-9A-F]{6})/i)[1]), words = rule("#objective-distance");
  assert.match(words, /color: var\(--way\)/);
  const [r, g, b, a] = words.match(/background: rgba\(([\d.,\s]+)\)/)[1].split(",").map(Number);
  for (const ground of [[0, 0, 0], [255, 255, 255], [90, 150, 146], [255, 150, 60]]) {
    const plate = [r, g, b].map((v, i) => v * a + ground[i] * (1 - a)), got = contrast(way, plate);
    assert.ok(got >= 4.5, `${got.toFixed(2)}:1 over ${ground}`);
  }
  const tip = rule("#objective-arrow span");
  assert.match(tip, /border-left: 11px solid var\(--way\)/);
  const edges = [...tip.matchAll(/drop-shadow\((-?\d+)(?:px)? (-?\d+)(?:px)? 0 (#[0-9A-F]{6})\)/gi)];
  assert.deepEqual(edges.map(([, x, y]) => `${x},${y}`).sort(), ["-1,0", "0,-1", "0,1", "1,0"], "an edge on every side");
  for (const [, , , hex] of edges) assert.ok(contrast(way, parts(hex)) >= 7);
});

// ── For whoever has asked for stillness ────────────────────────────────────

async function lampCity(reduced) {
  globalThis.matchMedia = (q) => ({ matches: reduced && q.includes("reduced-motion") });
  try {
    const state = makeWorld({ seed: 4711 }), { size } = state;
    return { size, stage: await openScene({ tiles: Array.from(state.map.cells), size, seed: 4711, districts: { owner: Array.from(state.districtOwner), traits: state.districts.map((d) => d.trait) } }) };
  } finally { delete globalThis.matchMedia; }
}
// Every clock and every light of the city, as the card is told them.
function clocks(city) {
  const { cityFlow, cityPhase, cityWater, cityWet } = city.look.uniforms;
  return { flow: cityFlow.value, rings: cityWater.value.w, wet: cityWet.value, phase: cityPhase.value.toArray(), air: city.air.uniforms.airTime.value, rain: city.air.rain.visible, splash: city.air.splash.visible };
}
const lampsShown = (city) => ["A", "B"].map((k) => city.roads.blink[k].filter((p) => p.visible).length);

test("SCENE: reduced motion: no lamp is faulty, nothing falls, runs, blows or rises, and the street is as wet", async () => {
  const lit = {};
  for (const reduced of [true, false]) {
    const { stage, size } = await lampCity(reduced), seen = [];
    stage.client.stage({ hour: { dark: 1, dusk: 0 }, rain: 1 });
    for (let tick = 4000; tick < 4060; tick += 3) { stage.draw(streetView(size, { tick, agents: [operative(20, 20)] }), 0.3); const { city } = stage.client.inspect(); seen.push({ ...clocks(city), lamps: lampsShown(city) }); }
    const { city } = stage.client.inspect(), states = city.roads.lamps.map((l) => l.state), faulty = states.filter((s) => s.startsWith("blink")).length, many = (key) => new Set(seen.map((s) => JSON.stringify(s[key]))).size;
    const blinking = city.emitters.filter((e) => /^blink/.test(e.mode)).length, dead = city.look.uniforms.cityBlink.value.image.data.every((v) => v === 0);
    assert.ok(states.filter((s) => s === "off").length > 5, "the dead ones stay dead");
    assert.equal(seen.at(-1).wet, 1);
    lit[reduced] = states.filter((s) => s === "lit").length + (reduced ? 0 : faulty);
    if (reduced) {
      assert.deepEqual([faulty, blinking, dead], [0, 0, true], "lamp, halo and reflection, light on the ground");
      for (const key of ["flow", "air", "lamps", "rings"]) assert.equal(many(key), 1, `${key} moves`);
      assert.deepEqual([seen[0].rings, seen[0].rain, seen[0].splash], [0, false, false]);
      assert.ok(city.air.litter.visible === false || many("air") === 1);
    } else {
      assert.ok(faulty > 5 && blinking > 5 && !dead && many("air") > 5 && many("flow") > 5 && many("lamps") > 1 && seen[0].rings > 0 && seen[0].rain);
    }
  }
  assert.equal(lit.true, lit.false, "whatever blinked is lit, and not one goes dark");
});

test("a compound asks for nothing and has its stillness all the same", () => {
  const at = (reduced) => {
    globalThis.matchMedia = () => ({ matches: reduced });
    try {
      const look = createCityLook(json("client/assets/metadata/style_tokens.json").look);
      look.frame({ time: 40, dark: 1, wet: 0.4, rain: 0, focus: { x: 0, z: 0 }, toward: { x: 0, z: 1 }, span: 4, pixel: 0.01 });
      return [look.uniforms.cityFlow.value, look.uniforms.cityWater.value.w > 0];
    } finally { delete globalThis.matchMedia; }
  };
  assert.deepEqual([at(true), at(false)], [[0, false], [40, true]]);
});

test("SCENE: and the cars drive on: they are the city, not its decoration", async () => {
  const { stage, size } = await lampCity(true), at = (tick) => { stage.draw(streetView(size, { tick, agents: [operative(20, 20)] }), 0.3); return JSON.stringify(stage.cars().map((c) => c.toArray().map((v) => v.toFixed(2)))); };
  stage.client.zoomBy(8);
  assert.notEqual(at(4000), at(4030));
});
