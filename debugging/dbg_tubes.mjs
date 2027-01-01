// debugging/dbg_tubes.mjs — do the thin neon tubes shimmer while the camera walks? (S15)
//
//   node debugging/dbg_tubes.mjs                 # desktop, small window, phone
//   STRIP=~/.cache/x.png node debugging/dbg_tubes.mjs   # also enlarged frames, one under the other
//   CLIENT_DIR=/other/client …                   # another client
//
// An operative walks along a commercial street at MOVE, the client's own scene follows him
// at 60 frames a second with the smoothing of edges it ships with, and at points along each
// tube the light across the tube is added up, frame by frame. A steady tube gives the same
// sum wherever its edge falls between two pixels. Only the signs are drawn, without the hole
// round him. Printed: how thick a tube is on the screen, how much the sum changes from one
// frame to the next (mean, 95th percentile), and how often a point falls under half of its
// own middle value, which is a gap in the line.

import { spawn } from "node:child_process";
import { existsSync, writeFileSync } from "node:fs";
import { join, normalize } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { launchBrowser, rendererName } from "../tools/browser.mjs";
import { makeWorld, placeAgent } from "../test/helpers.js";
import { buildView } from "../engine/view.js";
import { TRAIT_STYLES } from "../client/js/terrain3d.js";
import { pickSpots, roadAxis, seededRandom } from "./feel_lib.mjs";

const env = process.env, PORT = Number(env.PROBE_PORT ?? 9341), SEED = Number(env.SEED ?? 4711), SIZE = 64, FRAMES = Number(env.FRAMES ?? 60);
const ROOT = new URL("../", import.meta.url).pathname;
const SCREENS = [["desktop 1280x720", 1280, 720, 1], ["small window 640x360", 640, 360, 1], ["phone 390x844, one pixel each", 390, 844, 1], ["phone 390x844, dense", 390, 844, 3], ["phone sideways 844x390", 844, 390, 1]];

const PAGE = `<!doctype html><html><body style="margin:0"><canvas id="view" style="display:block"></canvas>
<script type="importmap">{ "imports": { "three": "/vendor/three/build/three.module.js" } }</script>
<script type="module">
import * as THREE from "three";
import { loadArt } from "/js/assets.js";
import { massBefore } from "/js/cutaway.js";
import { azimuthFor } from "/js/scene.js";
import { endsWithUs, tempFolder } from "../tools/scratch.mjs";
let clock = 1000;
performance.now = () => clock;
const getContext = HTMLCanvasElement.prototype.getContext;
HTMLCanvasElement.prototype.getContext = function (kind, options) { return getContext.call(this, kind, { ...options, preserveDrawingBuffer: true }); };
const { createScene } = await import("/js/scene.js");
await loadArt();
const canvas = document.getElementById("view");
let client = null;
window.setup = ({ w, h, tiles, size, seed, districts, level }) => {
  canvas.style.width = w + "px"; canvas.style.height = h + "px";
  client ??= createScene(canvas);
  client.setQuality?.(level);
  client.stage?.({ rain: 0 });
  client.setTerrain(tiles, size, seed, districts);
  client.resize();
  // The signs alone: cars that pass, the hole round him and the light of lamps are changes too, and none of them shimmer.
  const { scene, city } = client.inspect(), draw = client.inspect().renderer.render;
  const hole = city.glow.uniforms.cutRadii.value;
  hole.set(0, 0); hole.set = () => hole;
  const renderer = client.inspect().renderer;
  renderer.render = (s, c) => {
    const hidden = [];
    scene.traverse((o) => { if ((o.isMesh || o.isPoints) && o.visible && !(o.userData.role === "sign" && o.geometry.attributes.pulse)) { o.visible = false; hidden.push(o); } });
    draw.call(renderer, s, c);
    for (const o of hidden) o.visible = true;
  };
};
window.tubesNear = (spots) => spots.map(({ x, y }) => client.inspect().city.plan.signs.filter((s) => s.kind === "tube" && Math.hypot(s.x - x, s.z - y) < 1.5).length);
window.walk = ({ view, from, to, frames, quarter, strip }) => {
  const { renderer, camera, city } = client.inspect(), gl = renderer.getContext(), v = new THREE.Vector3(), azimuth = azimuthFor(quarter);
  const at = (k) => { const s = { ...view, agents: [{ ...view.agents[0], x: Math.round((from.x + (to.x - from.x) * k) * 256), y: Math.round((from.y + (to.y - from.y) * k) * 256) }] }; return s; };
  client.rotateBy(quarter - client.quarter());
  for (let i = 0; i < 40; i++) { clock += 100; client.draw(at(0)); }
  const points = [];
  for (const s of city.plan.signs) if (s.kind === "tube") for (let k = -2; k <= 2; k++) {
    const along = (k / 5) * s.long, x = s.x + s.nz * along, z = s.z + s.nx * along;
    if (massBefore(city.mass, x + s.nx * 0.03, s.y + 0.02, z + s.nz * 0.03, azimuth, Math.PI / 4)) continue;
    points.push({ x, y: s.y, z, ax: s.nz, az: s.nx, steady: s.mode === "steady", light: [] });
  }
  const W = canvas.width, H = canvas.height, shots = [];
  const thick = 0.014 * Math.SQRT1_2 * (W / client.inspect().shownCells);
  for (let f = 0; f < frames; f++) {
    clock += 1000 / 60;
    client.draw(at(f / frames));
    const px = new Uint8Array(W * H * 4);
    gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px);
    camera.updateMatrixWorld();
    const screen = (x, y, z) => { v.set(x, y, z).project(camera); return [(v.x + 1) / 2 * W, (v.y + 1) / 2 * H]; };
    for (const p of points) {
      const [sx, sy] = screen(p.x, p.y, p.z), [ex, ey] = screen(p.x + p.ax * 0.1, p.y, p.z + p.az * 0.1), long = Math.hypot(ex - sx, ey - sy);
      const nx = -(ey - sy) / long, ny = (ex - sx) / long, reach = 2.5 + thick / 2;
      if (sx < 12 || sy < 12 || sx > W - 12 || sy > H - 12) { p.light.push(null); continue; }
      let sum = 0;
      for (let d = -reach; d <= reach; d += 0.25) {
        // Between four pixels, as the eye would.
        const x = sx + nx * d - 0.5, y = sy + ny * d - 0.5, x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
        const at = (i, j) => { const o = ((y0 + j) * W + x0 + i) * 4; return Math.max(px[o], px[o + 1], px[o + 2]) - Math.min(px[o], px[o + 1], px[o + 2]); };
        sum += Math.max(0, (at(0, 0) * (1 - fx) + at(1, 0) * fx) * (1 - fy) + (at(0, 1) * (1 - fx) + at(1, 1) * fx) * fy - 40);
      }
      p.light.push(sum);
    }
    if (strip && f % 6 === 0 && shots.length < 6) shots.push(canvas.toDataURL());
  }
  const steps = [];
  let gaps = 0, seen = 0, used = 0;
  for (const p of points) {
    const lit = p.light.filter((x) => x !== null);
    if (!p.steady || lit.length < frames / 2) continue;
    const middle = [...lit].sort((a, b) => a - b)[lit.length >> 1];
    if (middle < 200) continue;                          // behind something that stands about
    used++;
    for (let i = 1; i < p.light.length; i++) if (p.light[i] !== null && p.light[i - 1] !== null) steps.push(Math.abs(p.light[i] - p.light[i - 1]) / middle);
    for (const x of lit) { seen++; if (x < middle / 2) gaps++; }
  }
  steps.sort((a, b) => a - b);
  return { used, thick, step: steps.reduce((a, b) => a + b, 0) / steps.length, p95: steps[Math.floor(steps.length * 0.95)], gaps, seen, shots, samples: gl.getParameter(gl.SAMPLES) };
};
window.ready = true;
</script></body></html>`;

const { chromium } = await import("playwright");
const server = endsWithUs(spawn(process.execPath, ["server/index.js"], { cwd: ROOT, stdio: "ignore",
  env: { ...env, PORT: String(PORT), TICK_MS: "1000", LEDGER_PATH: join(tempFolder("tubes"), "ledger.json") } }));
let browser = null;
try {
  for (let i = 0; i < 60; i++) { try { if ((await fetch(`http://127.0.0.1:${PORT}/health`)).ok) break; } catch { /* not up yet */ } await sleep(200); }
  browser = await launchBrowser(chromium);
  const state = makeWorld({ seed: SEED, size: SIZE }), tiles = Array.from(state.map.cells);
  const districts = { owner: Array.from(state.districtOwner), traits: state.districts.map((d) => d.trait) };
  const styleOf = (x, y) => TRAIT_STYLES[districts.traits[districts.owner[y * SIZE + x]]];
  const spots = pickSpots(tiles, SIZE, 600, seededRandom(2025)).filter(({ x, y }) => [-3, 0, 3].every((dx) => [-3, 0, 3].every((dy) => styleOf(Math.floor(x) + dx, Math.floor(y) + dy) === "commercial")));
  for (const [name, w, h, dense] of SCREENS.filter(([n]) => n.includes(env.SCREEN ?? ""))) {
    const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: dense });
    let failure = null;
    page.on("pageerror", (e) => { failure ??= e.message; });
    if (env.CLIENT_DIR) await page.route(/\/(js|assets)\//, (route) => {
      const file = normalize(join(env.CLIENT_DIR, new URL(route.request().url()).pathname));
      return existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
    });
    await page.route("**/__tubes.html", (route) => route.fulfill({ contentType: "text/html", body: PAGE }));
    await page.goto(`http://127.0.0.1:${PORT}/__tubes.html`);
    await page.waitForFunction(() => window.ready, null, { timeout: 30000 }).catch(() => { throw new Error(`the page did not start: ${failure}`); });
    if (name === SCREENS[0][0]) console.log(`renderer: ${await rendererName(page)}`);
    await page.evaluate((o) => window.setup(o), { w, h, tiles, size: SIZE, seed: SEED, districts, level: /phone/.test(name) ? "medium" : "high" });
    // The streets with the most tubes, no two of them beside each other.
    const near = await page.evaluate((o) => window.tubesNear(o), spots), order = spots.map((s, i) => [near[i], s]).sort((a, b) => b[0] - a[0]), busy = [];
    for (const [, s] of order) if (!busy.some((o) => Math.hypot(o.x - s.x, o.y - s.y) < 4)) busy.push(s);
    const all = [];
    for (let i = 0; i < Number(env.WALKS ?? 4); i++) {
      const s = busy[i], a = placeAgent(state, { cellX: Math.floor(s.x), cellY: Math.floor(s.y) }), east = roadAxis(tiles, SIZE, Math.floor(s.x), Math.floor(s.y)) === 0;
      Object.assign(a, { insideAreaId: -1, insideBuildingId: -1 });
      const view = { ...buildView(state, 0, state.rules.detection), night: 1, phaseMille: null, tick: 4000 }, far = (0.47 * FRAMES) / 60;
      const r = await page.evaluate((o) => window.walk(o), { view, from: s, to: { x: s.x + (east ? far : 0), y: s.y + (east ? 0 : far) }, frames: FRAMES, quarter: i % 4, strip: !!env.STRIP && !i });
      if (failure) throw new Error(`the page reported: ${failure}`);
      if (env.STRIP && !i) r.shots.forEach((png, k) => writeFileSync(env.STRIP.replace(/\.png$/, `-${w}x${h}@${dense}-${k}.png`), Buffer.from(png.split(",")[1], "base64")));
      if (r.used) all.push(r);
    }
    const sum = (f) => all.reduce((n, r) => n + f(r), 0), points = sum((r) => r.used);
    console.log(`${name.padEnd(32)} ${points} points, tube ${(all[0]?.thick ?? 0).toFixed(1)} px, ${all[0]?.samples} samples; frame to frame ${(100 * sum((r) => r.step * r.used) / points).toFixed(1)}%, p95 ${(100 * Math.max(...all.map((r) => r.p95))).toFixed(1)}%; gaps ${sum((r) => r.gaps)} of ${sum((r) => r.seen)}`);
    await page.close();
  }
} finally {
  await browser?.close();
  server.kill();
}
