// test/page_nv7.test.js — the city steps back while he reads (NV-7, S12): darker round a pane and quieter.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { paneShade, pictureShift } from "../client/js/panes.js";
import { busGains } from "../client/js/soundsettings.js";
import { createSoundEngine } from "../client/js/soundengine.js";
import { createSound } from "../client/js/sound.js";
import { fakeAudio, fakePage, fakeStorage } from "./sound_context.js";
import { json } from "./feel_scene.js";

const tokens = json("client/assets/metadata/style_tokens.json"), cfg = tokens.sound;

test("the dark round a pane ends before it reaches him", () => {
  const places = [[1280, 720, 200, { left: 664, right: 1100, top: 86, bottom: 700 }], [640, 360, 156, { left: 333, right: 632, top: 46, bottom: 352 }],
    [360, 640, 196, { left: 8, right: 352, top: 346, bottom: 632 }], [1920, 1080, 200, { left: 1000, right: 1700, top: 86, bottom: 1000 }]];
  for (const [width, height, left, pane] of places) {
    const at = pictureShift({ width, height, left, pane }), { reach } = paneShade({ width, height, at, pane }), x = width / 2 + at.x, y = height / 2 + at.y;
    const far = Math.hypot(Math.max(pane.left - x, 0, x - pane.right), Math.max(pane.top - y, 0, y - pane.bottom));
    assert.ok(reach > 10 && reach <= 120 && far - reach >= 40, `${width}x${height}: ${reach} of ${far}`);
  }
  assert.equal(paneShade({ width: 640, height: 360, at: { x: 0, y: 0 }, pane: { left: 300, right: 632, top: 46, bottom: 352 } }).reach, 0, "a pane that lies over him");
  assert.equal(paneShade({ width: 640, height: 360, at: { x: 0, y: 0 }, pane: null }), null);
});

test("it lies under everything of the page and takes no finger", () => {
  const html = readFileSync(new URL("../client/index.html", import.meta.url), "utf8"), css = readFileSync(new URL("../client/style.css", import.meta.url), "utf8");
  const order = ['id="view"', 'id="pane-shade"', 'id="minimap"', 'id="over-view"', 'id="hud"', 'id="cityinfo"'].map((x) => html.indexOf(x));
  assert.ok(order.every((n, i) => n > 0 && (!i || n > order[i - 1])), String(order));
  const [, rule] = css.match(/#pane-shade \{([^}]*)\}/);
  assert.match(rule, /pointer-events: none/);
  assert.ok(!/backdrop-filter|filter:|z-index|animation/.test(rule), "a blur of a moving canvas is made anew for every frame");
});

test("behind a pane the city is quieter, and nothing that tells him something is", () => {
  const open = busGains(cfg.defaults, cfg), behind = busGains(cfg.defaults, cfg, true);
  assert.ok(behind.ambience < open.ambience * 0.7 && behind.ambience > open.ambience * 0.3);
  assert.deepEqual([behind.master, behind.effects, behind.interface], [open.master, open.effects, open.interface]);
  const both = busGains({ ...cfg.defaults, quiet: true }, cfg, true);
  assert.equal(both.ambience, busGains({ ...cfg.defaults, quiet: true }, cfg).ambience, "who has asked for quiet has it already");
  for (const [name, { bus }] of Object.entries(cfg.sounds)) if (/^(siren|evac|raid|alert|warn|noticed|burned|standoff|shot|step|hurt|captured)/.test(name)) assert.notEqual(bus, "ambience", name);
});

const buses = (ctx) => ctx.nodes.filter((n) => n.kind === "Gain");
test("the engine lowers the city slowly, whatever comes first: the click, the pane or a slider", () => {
  const now = (settings, steps) => {
    const { Context, made, log } = fakeAudio(), e = createSoundEngine({ cfg, settings, Context });
    for (const [what, ...args] of steps) e[what](...args);
    return { log, held: buses(made[0]).map((n) => n.gain.held) };
  };
  // Another loudness than the interface has, or its bus would answer for the city's.
  const mine = { ...cfg.defaults, ambience: 0.6 }, { ambience: quiet } = busGains(mine, cfg, true), { ambience: full } = busGains(mine, cfg), has = (r, v) => r.held.some((x) => Math.abs(x - v) < 1e-9);
  assert.ok(has(now(mine, [["wake"], ["behind", true]]), quiet));
  assert.ok(has(now(mine, [["behind", true], ["wake"]]), quiet));
  assert.ok(has(now(mine, [["wake"], ["behind", true], ["behind", false]]), full));
  const slider = { ...cfg.defaults, ambience: 0.4 };
  assert.ok(has(now(cfg.defaults, [["wake"], ["behind", true], ["set", slider]]), busGains(slider, cfg, true).ambience));
  const [, , , , , tau] = now(cfg.defaults, [["wake"], ["behind", true]]).log.at(-1);
  assert.ok(tau >= 0.1, "no step to be heard");
  const same = now(cfg.defaults, [["wake"], ["behind", true], ["behind", true]]).log, once = now(cfg.defaults, [["wake"], ["behind", true]]).log;
  assert.equal(same.length, once.length, "nothing is told twice");
});

test("the page says it to the sound, and a sound that has broken stays out of the way", () => {
  const { Context, made } = fakeAudio(), page = fakePage(), sound = createSound({ tokens, t: (k) => k, page, storage: fakeStorage(), Context });
  sound.behind(true);
  page.fire("pointerup");
  assert.ok(buses(made[0]).some((n) => Math.abs(n.gain.held - busGains(cfg.defaults, cfg, true).ambience) < 1e-9));
});
