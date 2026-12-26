// test/smooth.test.js — movement between two views (client/js/smooth.js).
//
// The promise is what the player sees: somebody who walks at one speed is drawn at one
// speed, the picture glides, and nobody is ever drawn where the server has not put him.

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  createPlayback, startTrack, noteTrack, playTrack, startStrider, stride, springTo, createFollow,
} from "../client/js/smooth.js";
import { arrivalTimes, jumpStats, seededRandom } from "../debugging/feel_lib.mjs";
import { json, openScene, operative, streetView, at } from "./feel_scene.js";

const tokens = json("client/assets/metadata/style_tokens.json");
const FRAME = 1 / 60;

// A walker at a steady speed, reported once a tick and drawn once a frame.
function played({ tickMs = 100, jitter = true, ticks = 120, frame = FRAME } = {}) {
  const views = Array.from({ length: ticks }, (_, tick) => ({ tick }));
  const times = jitter ? arrivalTimes(ticks, seededRandom(5)).map((t) => t * tickMs / 100) : views.map((_, k) => k * tickMs);
  const playback = createPlayback({ behind: tokens.walk.behindTicks }), track = startTrack(), drawn = [];
  for (let t = 0, k = 0; t < times.at(-1) / 1000; t += frame) {
    while (k + 1 < ticks && times[k + 1] / 1000 <= t) k++;
    playback.frame(views[k], t, frame);
    noteTrack(track, playback.count, k * 0.035, 0);
    drawn.push({ t, x: playTrack(track, playback.at).x, told: k * 0.035 });
  }
  return drawn;
}
const steps = (drawn) => drawn.slice(1).map((d, i) => d.x - drawn[i].x);

test("a steady walk is drawn steadily, on an uneven line and at any tick length", () => {
  for (const tickMs of [100, 250]) {
    const s = jumpStats(steps(played({ tickMs })).slice(120));
    assert.ok(s.uneven < 0.12, `${tickMs} ms: uneven ${s.uneven.toFixed(2)}`);
    assert.ok(s.worst < s.mean * 1.6, `${tickMs} ms: a jump of ${(s.worst / s.mean).toFixed(1)} times the usual step`);
  }
});

test("nobody is drawn ahead of the newest view, and at most three ticks behind it", () => {
  for (const { x, told } of played()) {
    assert.ok(x <= told + 1e-9, "drawn where the server has not put him");
    assert.ok(told - x < 0.035 * 3, `${((told - x) / 0.035).toFixed(1)} ticks behind`);
  }
});

test("when he stops he is drawn where he stopped, and a teleport is not a walk", () => {
  const playback = createPlayback(), track = startTrack();
  const show = (view, x, t) => { playback.frame(view, t, FRAME); noteTrack(track, playback.count, x, 0, 4); return playTrack(track, playback.at).x; };
  let t = 0;
  for (let tick = 0; tick < 10; tick++) { const v = { tick }; for (let f = 0; f < 6; f++) show(v, tick * 0.1, t += FRAME); }
  const still = { tick: 10 };
  for (let f = 0; f < 60; f++) show(still, 1, t += FRAME);
  assert.equal(show(still, 1, t += FRAME), 1);
  assert.equal(show({ tick: 11 }, 50, t += FRAME), 50, "he slid across the map");
});

test("somebody reported in whole cells walks between them instead of hopping", () => {
  const s = startStrider(0, 0), drawn = [];
  for (let frame = 0; frame < 600; frame++) {
    const count = Math.floor(frame / 6);
    stride(s, Math.floor(count / 3), 0, { count, pace: 0.1, dt: FRAME, snap: 4 });
    drawn.push({ x: s.x, told: Math.floor(count / 3) });
  }
  const j = jumpStats(steps(drawn).slice(60));
  assert.ok(j.uneven < 0.05 && j.worst < j.mean * 1.2, `uneven ${j.uneven.toFixed(2)}, worst ${(j.worst / j.mean).toFixed(1)}`);
  assert.ok(drawn.every((d) => d.x <= d.told + 1e-9 && d.told - d.x <= 1.01), "he is not on the way between his last two cells");
});

test("the spring comes to rest without overshooting, whatever the frame rate", () => {
  for (const dt of [1 / 144, 1 / 60, 1 / 20, 0.25]) {
    const v = { x: 0, z: 0, vx: 0, vz: 0 };
    for (let t = 0; t < 2; t += dt) { springTo(v, 1, 0, 0.3, dt); assert.ok(v.x <= 1 + 1e-6, `overshoot at ${dt}`); }
    assert.ok(Math.abs(v.x - 1) < 0.001, `${v.x} after two seconds at ${dt}`);
  }
});

test("the camera leaves small steps alone, looks ahead of a walker, and jumps only with him", () => {
  const cfg = tokens.camera.follow, cam = createFollow(cfg);
  cam.step(10, 10, 0, 0, FRAME);
  for (let i = 0; i < 100; i++) cam.step(10 + cfg.deadZone * 0.9, 10, 0, 0, FRAME);
  assert.equal(cam.step(10 + cfg.deadZone * 0.9, 10, 0, 0, FRAME).x, 10);
  let x = 10, eye = null;
  for (let i = 0; i < 400; i++) { x += 0.47 * FRAME; eye = cam.step(x, 10, 1, 0, FRAME); }
  assert.ok(eye.x - x > cfg.lead * 0.4 && eye.x - x < cfg.lead, `${(eye.x - x).toFixed(2)} cells ahead`);
  assert.equal(cam.step(40, 10, 0, 0, FRAME).x, 40);
});

// ── The scene uses it ──────────────────────────────────────────────────────

test("SCENE: the picture glides after a walker: no jump, no standing still between views", async () => {
  const size = 32, stage = await openScene({ tiles: new Array(size * size).fill(3), size, width: 1280, height: 720 });
  const { camera } = stage.client.inspect(), moved = [], own = [];
  let last = null, view = null;
  for (let frame = 0; frame < 360; frame++) {
    if (frame % 6 === 0) {
      const tick = frame / 6;
      view = streetView(size, { tick, agents: [operative(8, 16, { x: at(8) + tick * 9, targetX: at(24) })] });
    }
    stage.draw(view);
    const [figure] = stage.people("agent");
    if (last && frame > 120) { moved.push(camera.position.x - last.camera); own.push(figure.position.x - last.figure); }
    last = { camera: camera.position.x, figure: figure.position.x };
  }
  for (const [who, list] of [["the camera", moved], ["the operative", own]]) {
    const j = jumpStats(list);
    assert.ok(j.mean > 0.004, `${who} hardly moved`);
    assert.ok(j.uneven < 0.05 && j.worst < j.mean * 1.3, `${who}: uneven ${j.uneven.toFixed(2)}, worst ${(j.worst / j.mean).toFixed(1)}`);
  }
});

test("SCENE: the canvas is given a size only when it has a new one", async () => {
  const size = 16, stage = await openScene({ tiles: new Array(size * size).fill(3), size });
  const { renderer } = stage.client.inspect(), setSize = renderer.setSize.bind(renderer);
  let times = 0;                       // setPixelRatio calls it once by itself
  renderer.setSize = (...a) => { times++; return setSize(...a); };
  for (let i = 0; i < 20; i++) stage.draw(streetView(size, { agents: [operative(8, 8)] }));
  assert.ok(times <= 2, `the picture was thrown away ${times} times in 20 frames`);
});
