// test/rulings_page.test.js — rulings about the page that were built and that no test
// would have missed: the audit of 2026-12-27 took each of them out and the suite stayed
// green.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { json, openScene } from "./feel_scene.js";
import { fakeAudio, fakePage, fakeStorage } from "./sound_context.js";
import { createSound } from "../client/js/sound.js";

const MAIN = readFileSync(new URL("../client/js/main.js", import.meta.url), "utf8").replace(/^\s*\/\/.*$/gm, "");
const SIZE = 12;

test("Q74: rain is off on a phone until it is asked for, in the picture and on the button", async () => {
  const said = MAIN.match(/const rainLook = \(\) => (.+);/)[1];
  const button = new Function("localStorage", "matchMedia", `return ${said}`);
  try {
    for (const phone of [true, false]) {
      const matchMedia = globalThis.matchMedia = (q) => ({ matches: phone && q.includes("coarse") });
      const { client } = await openScene({ tiles: new Uint8Array(SIZE * SIZE).fill(1), size: SIZE });
      assert.equal(client.rainShown(), !phone);
      assert.equal(button({ getItem: () => null }, matchMedia), !phone, "the button says what the picture does");
      for (const kept of ["0", "1"]) assert.equal(button({ getItem: () => kept }, matchMedia), kept === "1");
    }
  } finally { delete globalThis.matchMedia; }
});

// Only the page can do it, and no gate opens a standoff over City Info.
test("Q141: a standoff that opens puts City Info away", () => {
  const start = MAIN.indexOf("function renderStandoff("), opening = MAIN.slice(MAIN.indexOf("if (panel.hidden) {", start), MAIN.indexOf("panel.hidden = false;", start));
  assert.ok(start > 0 && opening.length > 40 && opening.length < 600, "the test no longer finds the place");
  assert.match(opening, /\$\("#cityinfo"\)\.hidden = true;/);
});

// How often he is heard on a walk of eight steps at this distance from the ear.
function stepsHeard(cells) {
  const audio = fakeAudio(), page = fakePage(), gait = { x: 6.5 + cells, z: 6.5, phase: 0, going: 1 };
  let ms = 0;
  const sound = createSound({ tokens: json("client/assets/metadata/style_tokens.json"), t: (k) => k, page, storage: fakeStorage(),
    Context: audio.Context, now: () => ms, onError: (err) => { throw err; } });
  const renderer = { walker: (key) => (key === "rival:5" ? gait : null), rainShown: () => false,
    inspect: () => ({ looksAt: { x: 6.5, z: 6.5 }, camera: { matrixWorld: { elements: [1, 0, 0] } }, shownCells: 3.5, city: null, weather: { rain: 0, wet: 0 } }) };
  const view = { tick: 5, size: SIZE, worldSeed: 1, night: true, agents: [], rivals: [{ id: 5, state: 1 }], patrols: [], civilians: [], sites: [], areas: [] };
  page.fire("click"); sound.screen("world");
  const session = { tiles: Array(SIZE * SIZE).fill(1), districtMap: null }, frame = () => { ms += 50; audio.made[0].currentTime = ms / 1000; sound.frame(view, renderer, session); };
  frame();
  const before = sound.stats().played;
  while (gait.phase < 8) { gait.phase += 0.18; frame(); }
  return sound.stats().played - before;
}

test("Q138: other people's steps are heard to 1.6 cells and no further", () => {
  assert.equal(stepsHeard(1.3), 8);
  assert.equal(stepsHeard(1.7), 0);
});
