// debugging/dbg_feel.mjs — what fills a street picture, and can you see
// yourself in it? The instrument behind specs/10 (slice CF-0), kept so every
// slice of that plan is judged by the same numbers.
//
//   node debugging/dbg_feel.mjs                      # seeds 4711 and 90210
//   SEEDS=4711 SPOTS=20 WALKS=4 node debugging/dbg_feel.mjs   # a quick look
//   SHOTS=6 …                                        # also write pictures
//   TURNED=24 …                                      # places photographed in all four views
//   LIGHTS=night …                                  # with ONLY=colour: not by day too
//   INSIDE=12 …                                      # that many places well inside each district, in all four views: strong colour
//   LOUDEST=20 …                                   # strong colour at night in the views that hold most of it by the client's own estimate, anywhere in the city
//   WEIGH=200 …                                    # strong colour of signs in as many views, with what each kind of sign shows there: to fit loudness.js
//   FRAMES=60 SM_GPU=1 …                             # also time real frames
//   LABEL=before …                                   # names the output files
//   ONLY=smooth …                                    # only the walk with turns: jumps and frame times
//   ONLY=colour …                                    # only the four views: brightness, wall colour, strong colour
//   CLIENT_DIR=/path/to/old/client …                 # measure another client
//
// SAMPLE: SPOTS kerb-side places per seed (pictures, day and night), WALKS
// routes of the engine's path finder (a frame each 0.75 cell), ACCEPT places in
// all four views, and a world with three AI Firms for who is in view. All of it
// at the default zoom, 640 x 360.
//
// The views come from buildView and the pictures from the client's own
// createScene().draw(). Output: a table, and reports/feel/<label>.json.

import { spawn } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { join, normalize } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { launchBrowser, rendererName } from "../tools/browser.mjs";
import { makeWorld, placeAgent } from "../test/helpers.js";
import { buildView } from "../engine/view.js";
import { findPath } from "../engine/pathfind.js";
import { apply } from "../engine/reducer.js";
import { CMD_ADVANCE_TICK, CMD_MOVE, CMD_SET_STANCE } from "../engine/commands.js";
import { spawnAiFirms, stepAiFirms } from "../engine/ai_firms.js";
import { refillPool, rebuildOffers } from "../engine/contracts.js";
import {
  CLASSES, TILE_CLASS, seededRandom, roadCells, roadAxis, pickSpots, pickWalks,
  spotsInside, percentile, chromaOf, colourApart, pictureShares, hiddenStats, wallToWall, jumpStats, walkWithTurns, arrivalTimes,
} from "./feel_lib.mjs";
import { endsWithUs, tempFolder } from "../tools/scratch.mjs";

const env = (name, fallback) => Number(process.env[name] ?? fallback);
const SEEDS = (process.env.SEEDS ?? "4711,90210").split(",").map(Number);
const SIZE = env("SIZE", 64), SPOTS = env("SPOTS", 60), WALKS = env("WALKS", 16);
const ACCEPT = env("ACCEPT", 200), TICKS = env("TICKS", 6000), SHOTS = env("SHOTS", 0);
const FRAMES = env("FRAMES", 0), TURNED = env("TURNED", 24), INSIDE = env("INSIDE", 0);
const LABEL = process.env.LABEL ?? "feel", PORT = env("PROBE_PORT", 8994);
const CLIENT_DIR = process.env.CLIENT_DIR ?? null;
const ROOT = new URL("../", import.meta.url).pathname;
const OUT = join(ROOT, "reports/feel");

const TRAITS = ["industrial", "residential", "commercial", "government", "research", "port"];
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
const f = (v, d = 1) => (v === null || v === undefined ? "-" : v.toFixed(d));

async function startServer() {
  const proc = endsWithUs(spawn(process.execPath, ["server/index.js"], {
    cwd: ROOT, stdio: "ignore",
    env: { ...process.env, PORT: String(PORT), SEED: "4711", SIZE: "64", TICK_MS: "1000",
      LEDGER_PATH: join(tempFolder("feel"), "ledger.json") },
  }));
  for (let i = 0; i < 60; i++) {
    try { if ((await fetch(`http://127.0.0.1:${PORT}/health`)).ok) return proc; } catch { /* not up yet */ }
    await sleep(200);
  }
  proc.kill();
  throw new Error("feel: the server did not start");
}

// The view of an operative standing at (x, y), in cells, in this world.
function viewFrom(state, { x, y }) {
  const a = placeAgent(state, { cellX: Math.floor(x), cellY: Math.floor(y) });
  a.x = Math.round(x * 256); a.y = Math.round(y * 256);
  a.targetX = a.x; a.targetY = a.y;
  // In a lived-in world this agent may be indoors, and an operative indoors is
  // blind to the street: half the passers-by went missing from the first counts.
  a.insideAreaId = -1; a.insideBuildingId = -1;
  return buildView(state, 0, state.rules.detection);
}

function living(seed) {
  let state = makeWorld({ seed, size: SIZE });
  const { rules } = state;
  spawnAiFirms(state, rules, 3, {});
  refillPool(state, rules.contracts, rules.detection);
  rebuildOffers(state, rules.contracts, rules.detection);
  return {
    get state() { return state; },
    tick() { state = apply(stepAiFirms(state, rules, apply).state, { type: CMD_ADVANCE_TICK }); },
  };
}

// The same places in each of the four views: brightness by surface, the operative
// against the ground round him, and strong colour by district.
async function turnedTable(spots, shot, state) {
  const views = [], strong = {}, ownShare = {}, walls = {};
  for (let quarter = 0; quarter < 4; quarter++) {
    const frames = [];
    for (const s of spots) {
      const r = await shot({ ...s, quarter });
      frames.push(r);
      for (const [style, sums] of Object.entries(r.walls)) sums.forEach((v, i) => { (walls[style] ??= [0, 0, 0, 0])[i] += v; });
      const trait = state.districts[state.districtOwner[Math.floor(s.y) * SIZE + Math.floor(s.x)]]?.trait;
      const at = TRAITS[trait] ?? "none";
      (strong[at] ??= []).push((100 * r.tones.strong) / (640 * 360));
      (ownShare[at] ??= []).push((100 * (r.strongIn[at] ?? 0)) / (640 * 360));
    }
    const brightness = Object.fromEntries(CLASSES.map((c, k) => {
      const n = frames.reduce((a, r) => a + r.counts[k], 0);
      return [c, n ? frames.reduce((a, r) => a + r.lum[k], 0) / n : null];
    }));
    const beside = frames.map((r) => r.figure).filter(Boolean);
    views.push({
      brightness, beside: beside.length,
      operative: mean(beside.map((b) => b.whole)), coat: mean(beside.map((b) => b.coat)), ground: mean(beside.map((b) => b.ground)),
      least: Math.min(...beside.map((b) => b.ground - b.coat)),
      mean: mean(frames.map((r) => r.lum.reduce((a, b) => a + b, 0) / (640 * 360))),
    });
  }
  const seen = Object.entries(walls).filter(([, [n]]) => n > 5000).map(([style, [n, ...sum]]) => [style, sum.map((v) => v / n)]);
  const pairs = seen.flatMap(([a, p], i) => seen.slice(i + 1).map(([b, q]) => ({ pair: `${a}-${b}`, apart: colourApart(p, q) }))).sort((p, q) => p.apart - q.apart);
  return { views, wallColour: Object.fromEntries(seen.map(([style, c]) => [style, { chroma: chromaOf(c), shown: c }])), nearest: pairs[0], strong: Object.fromEntries(Object.entries(strong).map(([k, v]) => [k, { mean: mean(v), own: mean(ownShare[k]), most: Math.max(...v), over2: v.filter((x) => x > 2).length, over3: v.filter((x) => x > 3).length, n: v.length }])) };
}

// Strong colour in the streets well inside each district, by view, by whose it is and by
// what it is; in percent of the picture.
async function insideTable(places, shot) {
  const out = {}, share = (n, of) => (100 * n) / (of * 640 * 360);
  for (const [trait, spots] of Object.entries(places)) {
    const views = [], own = TRAITS[trait], frames = [], calls = [];
    for (let quarter = 0; quarter < 4; quarter++) {
      const some = [];
      for (const s of spots) some.push({ ...(await shot({ ...s, quarter })), at: `${s.x},${s.y} view ${quarter}` });
      views.push(share(some.reduce((a, r) => a + r.tones.strong, 0), some.length));
      frames.push(...some);
    }
    const of = {};
    for (const r of frames) { calls.push(r.calls); for (const [c, n] of Object.entries(r.strongOf)) of[c] = (of[c] ?? 0) + share(n, frames.length); }
    out[own] = { places: spots.length, views, mean: mean(views), most: Math.max(...frames.map((r) => share(r.tones.strong, 1))), worst: [...frames].sort((a, b) => b.tones.strong - a.tones.strong)[0].at,
      over: frames.filter((r) => share(r.tones.strong, 1) > 2).length, over3: frames.filter((r) => share(r.tones.strong, 1) > 3).length, n: frames.length,
      frames: frames.map((r) => ({ at: r.at, strong: share(r.tones.strong, 1) })),
      own: share(frames.reduce((a, r) => a + r.strongIn[own], 0), frames.length), of, calls: Math.max(...calls) };
  }
  return out;
}

// A walk with turns played by the engine at 10 Hz: MOVE for the first half, HURRY for
// the second, each view with the time a socket would have delivered it.
function scriptedWalk(seed, ticks = 260) {
  let state = makeWorld({ seed, size: SIZE });
  const route = walkWithTurns(Array.from(state.map.cells), SIZE, seededRandom(97),
    (a, b) => findPath(state.map, a[0], a[1], b[0], b[1]));
  const a = placeAgent(state, { cellX: route.from[0], cellY: route.from[1] });
  state = apply(state, { type: CMD_MOVE, firmId: 0, agentId: a.id, cellX: route.to[0], cellY: route.to[1] });
  const views = [];
  for (let k = 0; k < ticks; k++) {
    if (k === ticks / 2) state = apply(state, { type: CMD_SET_STANCE, firmId: 0, agentId: a.id, stance: 2 });
    state = apply(state, { type: CMD_ADVANCE_TICK });
    views.push({ ...buildView(state, 0, state.rules.detection), night: 1 });
  }
  const at = arrivalTimes(ticks, seededRandom(5));
  return views.map((view, k) => ({ at: at[k], view }));
}

async function measureSmooth(page, seed) {
  const arrivals = scriptedWalk(seed), jumps = { figure: [], camera: [], ground: [] };
  for (const quarter of [0, 1]) {
    const r = await page.evaluate((o) => window.smoothWalk(o), { arrivals, quarter });
    for (const k of Object.keys(jumps)) jumps[k].push(...r[k]);
  }
  const real = await page.evaluate((o) => window.realFrames(o), { arrivals, quality: process.env.QUALITY ?? "high" });
  return {
    camera: jumpStats(jumps.camera), figure: jumpStats(jumps.figure), ground: jumpStats(jumps.ground),
    frames: { p50: percentile(real.gaps), p95: percentile(real.gaps, 0.95), p99: percentile(real.gaps, 0.99), worst: Math.max(...real.gaps),
      long: real.gaps.filter((g) => g > 33.4).length, n: real.gaps.length },
    work: { p50: percentile(real.work), p95: percentile(real.work, 0.95), p99: percentile(real.work, 0.99) },
    calls: real.calls, triangles: real.triangles,
  };
}
function printSmooth(seed, s) {
  const line = (j, d = 1) => `${f(j.p50, d)} / ${f(j.p95, d)} / ${f(j.worst, d)}, uneven ${f(j.uneven, 2)}`;
  console.log(`\nseed ${seed}: a walk with turns, 1280 x 720, screen pixels from one frame to the next, middle / p95 / worst`);
  console.log(`  the picture moves    ${line(s.camera)}`);
  console.log(`  he moves over it     ${line(s.figure)}`);
  console.log(`  his step in cells    ${line(s.ground, 4)}`);
  console.log(`  frame to frame ms    p50 ${f(s.frames.p50)}  p95 ${f(s.frames.p95)}  p99 ${f(s.frames.p99)}  worst ${f(s.frames.worst)}  longer than 33 ms: ${s.frames.long} of ${s.frames.n}`);
  console.log(`  the client's own ms  p50 ${f(s.work.p50, 2)}  p95 ${f(s.work.p95, 2)}  p99 ${f(s.work.p99, 2)}`);
  console.log(`  draw calls / triangles of the last frame  ${s.calls} / ${s.triangles}`);
}

async function measureSeed(page, seed) {
  const still = makeWorld({ seed, size: SIZE });
  const tiles = Array.from(still.map.cells);
  // The census world advances on its own; the picture world never ticks.
  await page.evaluate((o) => window.setup(o), {
    tiles, size: SIZE, seed, sites: still.sites, classes: CLASSES, tileClass: TILE_CLASS,
    districts: { owner: Array.from(still.districtOwner ?? []), traits: still.districts.map((d) => d.trait) },
  });
  const colourOnly = process.env.ONLY === "colour", smooth = colourOnly ? null : await measureSmooth(page, seed);
  if (smooth) printSmooth(seed, smooth);
  if (process.env.ONLY === "smooth") return { seed, smooth };
  const shot = (spot, more = {}, night = true) => page.evaluate((o) => window.shot(o),
    { view: { ...viewFrom(still, spot), night }, quarter: spot.quarter, ...more });
  if (process.env.WEIGH) {
    const views = await page.evaluate((n) => window.unweighed(n), Number(process.env.WEIGH));
    await page.evaluate((v) => window.settleLight(v), { ...viewFrom(still, views[0]), night: true });
    for (const v of views) v.signs = (100 * ((await shot(v, { picture: true })).strongOf?.sign ?? 0)) / (640 * 360);
    console.log(`seed ${seed}: ${views.length} views counted`);
    return { seed, weighed: views };
  }
  if (process.env.LOUDEST) {
    const views = await page.evaluate((n) => window.loudest(n), Number(process.env.LOUDEST)), strong = [], signs = [];
    await page.evaluate((v) => window.settleLight(v), { ...viewFrom(still, views[0]), night: true });
    for (const v of views) { const s = await shot(v, { picture: true }), of = (n) => (100 * (n ?? 0)) / (640 * 360); strong.push(of(s.tones.strong)); signs.push(of(s.strongOf?.sign)); }
    const top = strong.indexOf(Math.max(...strong)), loud = signs.indexOf(Math.max(...signs));
    console.log(`seed ${seed}, the ${views.length} loudest views by estimate (${f(views.at(-1).held)}-${f(views[0].held)}%): counted mean ${f(mean(strong), 2)}, most ${f(strong[top], 2)} at ${views[top].x},${views[top].y} view ${views[top].quarter}, over 3%: ${strong.filter((s) => s > 3).length}; signs alone (D97: 5%): mean ${f(mean(signs), 2)}, most ${f(signs[loud], 2)} at ${views[loud].x},${views[loud].y} view ${views[loud].quarter}`);
    return { seed, loudest: views.map((v, i) => ({ ...v, counted: strong[i], signs: signs[i] })) };
  }
  const random = seededRandom();

  const spots = pickSpots(tiles, SIZE, SPOTS, random);
  const inside = INSIDE ? spotsInside(pickSpots(tiles, SIZE, 1500, seededRandom(4242)), SIZE,
    { owner: still.districtOwner, traits: still.districts.map((d) => d.trait) }, INSIDE) : {};
  const result = { seed, size: SIZE, smooth, light: {} };
  for (const light of (colourOnly && process.env.LIGHTS ? process.env.LIGHTS.split(",") : ["night", "day"])) {
    await page.evaluate((v) => window.settleLight(v), { ...viewFrom(still, spots[0]), night: light === "night" });
    if (colourOnly) {
      result.light[light] = { turned: await turnedTable(spots.slice(0, TURNED), (s) => shot(s, { picture: true }, light === "night"), still) };
      if (INSIDE) result.light[light].inside = await insideTable(inside, (s) => shot(s, { picture: true }, light === "night"));
      continue;
    }
    const frames = [];
    for (const [i, s] of spots.entries()) {
      const r = await shot(s, { picture: true, png: i < SHOTS }, light === "night");
      if (r.png) writeFileSync(join(OUT, `${LABEL}-${seed}-${light}-${i}.png`), Buffer.from(r.png.split(",")[1], "base64"));
      delete r.png;
      frames.push(r);
    }
    const total = (key, k) => frames.reduce((a, r) => a + r[key][k], 0);
    const counts = Object.fromEntries(CLASSES.map((c, k) => [c, total("counts", k)]));
    const px = 640 * 360 * frames.length;
    result.light[light] = {
      shares: pictureShares(counts),
      brightness: Object.fromEntries(CLASSES.map((c, k) => [c, counts[c] ? total("lum", k) / counts[c] : null])),
      mean: CLASSES.reduce((a, _, k) => a + total("lum", k), 0) / px,
      exactBlack: (100 * frames.reduce((a, r) => a + r.tones.black, 0)) / px,
      below32: (100 * frames.reduce((a, r) => a + r.tones.dark, 0)) / px,
      above192: (100 * frames.reduce((a, r) => a + r.tones.bright, 0)) / px,
      strongColour: (100 * frames.reduce((a, r) => a + r.tones.strong, 0)) / px,
      drawCalls: percentile(frames.map((r) => r.calls)),
      triangles: percentile(frames.map((r) => r.triangles)),
    };
    result.figureHeight ??= frames[0].figureHeight;
    result.light[light].turned = await turnedTable(spots.slice(0, TURNED), (s) => shot(s, { picture: true }, light === "night"), still);
  }

  if (colourOnly) return result;

  await page.evaluate((v) => window.settleLight(v), { ...viewFrom(still, spots[0]), night: true });
  const walks = pickWalks(tiles, SIZE, WALKS, random,
    (a, b) => findPath(still.map, a[0], a[1], b[0], b[1]));
  const visible = [], whole = [], outlined = [], runs = [], walkCounts = {};
  for (const walk of walks) {
    let run = 0;
    for (const p of walk) {
      const r = await shot(p);
      visible.push(r.visible); whole.push(r.visibleWhole); outlined.push(r.withOutline);
      CLASSES.forEach((c, k) => { walkCounts[c] = (walkCounts[c] ?? 0) + r.counts[k]; });
      if (r.visible < 0.2) run++; else if (run) { runs.push(run); run = 0; }
    }
    if (run) runs.push(run);
  }
  // MOVE covers 0.469 cells a second.
  const seconds = (r) => (r === null ? 0 : (r * 0.75) / 0.469);
  result.walk = {
    ...hiddenStats(visible), underFifthUncut: hiddenStats(whole).underFifth, underFifthWithOutline: hiddenStats(outlined).underFifth,
    hiddenStretchSeconds: seconds(percentile(runs)), hiddenStretchP90: seconds(percentile(runs, 0.9)),
    shares: pictureShares(walkCounts),
  };

  if (ACCEPT) {
    const seen = [];
    for (const s of pickSpots(tiles, SIZE, ACCEPT, seededRandom(777))) {
      for (let quarter = 0; quarter < 4; quarter++) seen.push((await shot({ ...s, quarter })).visible);
    }
    result.standing = hiddenStats(seen);
  }

  if (FRAMES) {
    const views = spots.slice(0, 20).map((s) => ({ ...viewFrom(still, s), night: true }));
    const ms = {};
    for (const [name, pixelLook] of [["plain", false], ["pixelLook", true]]) {
      const t = await page.evaluate((o) => window.frameTimes(o), { views, frames: FRAMES, pixelLook });
      if (t) ms[name] = { middle: percentile(t), p95: percentile(t, 0.95), n: t.length };
    }
    result.frameMs = ms;
  }

  const { boxes } = await page.evaluate(() => window.masses());
  const cells = roadCells(tiles, SIZE, 0);
  const road = new Set(cells.map(([x, y]) => y * SIZE + x));
  const fronts = boxes.filter((b) => b.y0 < 0.01 && !b.sub).filter((b) => {
    const x = Math.floor((b.x0 + b.x1) / 2), y = Math.floor((b.z0 + b.z1) / 2);
    return [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => road.has((y + dy) * SIZE + x + dx));
  });
  const streets = cells.map(([x, y]) => [x, y, roadAxis(tiles, SIZE, x, y)]).filter((c) => c[2] >= 0)
    .map(([x, y, axis]) => wallToWall(boxes, x + 0.5, y + 0.5, axis));
  // Every height gets its share of the sample: before CF-2 a storey stretched
  // with its wall, so the middle storey is the one on the middle wall.
  const storeys = [];
  for (const b of [...fronts].sort((p, q) => p.y1 - q.y1).filter((_, i) => i % Math.ceil(fronts.length / 24) === 0)) {
    const x = Math.floor((b.x0 + b.x1) / 2), y = Math.floor((b.z0 + b.z1) / 2);
    const [nx, nz] = [[1, 0], [-1, 0], [0, 1], [0, -1]].find(([dx, dy]) => road.has((y + dy) * SIZE + x + dx));
    storeys.push(await page.evaluate((o) => window.storeyOf(o), {
      x: nx ? (nx > 0 ? b.x1 : b.x0) : x + 0.5, z: nz ? (nz > 0 ? b.z1 : b.z0) : y + 0.5, y: 0, nx, nz, high: b.y1,
    }));
  }
  result.scale = {
    frontHeight: percentile(fronts.map((b) => b.y1)),
    storey: percentile(storeys.filter((s) => s !== null)),
    frontHeights: [0.1, 0.25, 0.5, 0.75, 0.9, 1].map((p) => percentile(fronts.map((b) => b.y1), p)),
    allHeights: [0.1, 0.25, 0.5, 0.75, 0.9, 1].map((p) => percentile(boxes.filter((b) => b.y0 < 0.01).map((b) => b.y1), p)),
    wallToWall: percentile(streets.filter((w) => w !== null)),
    wallsOnBothSides: (100 * streets.filter((w) => w !== null && w < 1.5).length) / streets.length,
  };
  result.scale.storeyInPeople = result.scale.storey / result.figureHeight;
  result.scale.frontInPeople = result.scale.frontHeight / result.figureHeight;

  const world = living(seed), seen = [], where = seededRandom(31);
  for (let k = 1; k <= TICKS; k++) {
    world.tick();
    if (k < 600 || k % 60) continue;
    // A copy, so that the measuring operative never disturbs the world.
    const copy = structuredClone(world.state);
    const batch = Array.from({ length: 30 }, (_, j) => {
      const [x, y] = cells[Math.floor(where() * cells.length)];
      return { view: viewFrom(copy, { x: x + 0.5, y: y + 0.5 }), quarter: j % 4 };
    });
    seen.push(...await page.evaluate((b) => b.map((o) => window.census(o)), batch));
  }
  if (seen.length) {
    result.inView = Object.fromEntries(["civilian", "patrol", "vehicle"].map((k) => [k, mean(seen.map((s) => s[k]))]));
    result.inView.withoutCivilian = (100 * seen.filter((s) => !s.civilian).length) / seen.length;
    result.inView.screens = seen.length;
  }
  return result;
}

// Plan section 2, "Shadow Mandate" column, one value per seed.
const PLAN = {
  4711: { walk: 52, road: 10, pave: 5.6, wall: 33.6, roof: 40.2, mean: 52.0 },
  90210: { walk: 61, road: 11, pave: 5.5, wall: 32.5, roof: 43.0, mean: 50.9 },
};

const row = (name, now, plan) => console.log(`  ${name.padEnd(40)}${String(now).padStart(18)}${plan === undefined ? "" : `   plan ${plan}`}`);
function printTurned(light, t) {
  const across = (key) => t.views.map((v) => f(v.brightness[key], 0)).join(" ");
  row(`${light}, four views: whole picture`, t.views.map((v) => f(v.mean, 0)).join(" "), light === "night" ? "60-70" : undefined);
  for (const [c, want] of [["pavement", 95], ["road", 65], ["wall", 60], ["roof", 42]]) row(`  ${c}`, across(c), light === "night" ? want : undefined);
  row("  operative / coat / ground beside him", t.views.map((v) => `${f(v.operative, 0)}/${f(v.coat, 0)}/${f(v.ground, 0)}`).join(" "));
  row("  wall chroma by district (Oklab x 1000)", Object.entries(t.wallColour).map(([k, v]) => `${k} ${f(1000 * v.chroma, 0)}`).join(", "));
  if (t.nearest) row("  the two walls nearest in colour", `${t.nearest.pair} ${f(t.nearest.apart, 3)}`);
  row("  strong colour % by district, mean, its own (most)", Object.entries(t.strong).map(([k, v]) => `${k} ${f(v.mean, 2)}, ${f(v.own, 2)} (${f(v.most)}; over 2%: ${v.over2}, 3%: ${v.over3} of ${v.n})`).join(", "), "commercial 1-1.5, else 0.5, max 2");
}
function printInside(light, inside) {
  for (const [k, v] of Object.entries(inside ?? {})) {
    const of = Object.entries(v.of).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([c, n]) => `${c} ${f(n, 2)}`).join(", ");
    console.log(`  ${light}, inside ${k.padEnd(12)} strong ${f(v.mean, 2)}%  views ${v.views.map((x) => f(x, 2)).join(" ")}  its own ${f(v.own, 2)}  most ${f(v.most)} at ${v.worst}  over 2%: ${v.over}, over 3%: ${v.over3} of ${v.n}  calls ${v.calls}  (${of})`);
  }
}

function print(r) {
  const p = PLAN[r.seed] ?? {}, n = r.light.night, d = r.light.day;
  console.log(`\nseed ${r.seed}, size ${r.size}`);
  if (process.env.ONLY === "colour") { for (const [k, v] of Object.entries(r.light)) { if (TURNED) printTurned(k, v.turned); printInside(k, v.inside); } return; }
  row("ground %, of which road / pavement", `${f(n.shares.ground)} (${f(n.shares.road)} / ${f(n.shares.pavement)})`, p.road && `road ${p.road}, pavement ${p.pave}`);
  row("wall % / lit window %", `${f(n.shares.wall)} / ${f(n.shares.window)}`, p.wall);
  row("roof %", f(n.shares.roof), p.roof);
  row("signs, fittings, lights %", f(n.shares.dressing));
  row("void % / exact black %", `${f(n.shares.void)} / ${f(n.exactBlack)}`);
  row("mean brightness, night / day", `${f(n.mean)} / ${f(d.mean)}`, p.mean);
  for (const c of ["pavement", "road", "wall", "roof", "operative"]) {
    row(`  ${c}, night / day`, `${f(n.brightness[c], 0)} / ${f(d.brightness[c], 0)}`);
  }
  printTurned("night", n.turned); printTurned("day", d.turned);
  row(`walk: under a fifth visible % (n=${r.walk.n})`, f(r.walk.underFifth), p.walk);
  row("walk: same, buildings not cut away %", f(r.walk.underFifthUncut), "CF-2 wants at most 33");
  row("walk: same, outline counted %", f(r.walk.underFifthWithOutline));
  row("walk: whole / gone %", `${f(r.walk.whole)} / ${f(r.walk.gone)}`);
  row("walk: hidden stretch s, middle / p90", `${f(r.walk.hiddenStretchSeconds)} / ${f(r.walk.hiddenStretchP90)}`, "4.8 / 18-19");
  if (r.standing) row(`standing: 60% of him shows, % (n=${r.standing.n})`, f(r.standing.atLeast60), "CF-1 wants 95");
  row("figure height, cells", f(r.figureHeight, 3), 0.182);
  row("storey, cells / in people", `${f(r.scale.storey, 3)} / ${f(r.scale.storeyInPeople, 2)}`, "- / 0.54");
  row("street front, cells / in people", `${f(r.scale.frontHeight, 2)} / ${f(r.scale.frontInPeople)}`, "1.18 / 6.5");
  row("front heights p10 25 50 75 90 max", r.scale.frontHeights.map((h) => f(h, 2)).join(" "));
  row("all heights  p10 25 50 75 90 max", r.scale.allHeights.map((h) => f(h, 2)).join(" "));
  row("wall to wall, cells", f(r.scale.wallToWall, 2), 1);
  if (r.inView) {
    row(`in view: civilians (${r.inView.screens} screens)`, f(r.inView.civilian, 2), "0.07-0.09");
    row("in view: patrols / vehicles", `${f(r.inView.patrol, 2)} / ${f(r.inView.vehicle, 2)}`, "0.04-0.05 / -");
    row("screens without a civilian %", f(r.inView.withoutCivilian), "91-93");
  }
  for (const [name, t] of Object.entries(r.frameMs ?? {})) {
    row(`frame ms at 1280x720, ${name}, middle / p95`, `${f(t.middle, 2)} / ${f(t.p95, 2)}`);
  }
  row("draw calls / triangles", `${n.drawCalls} / ${n.triangles}`, "54-60 / 130-155k");
}

const { chromium } = await import("playwright");
mkdirSync(OUT, { recursive: true });
const server = await startServer();
let browser = null;
try {
  browser = await launchBrowser(chromium);
  const page = await browser.newPage({ viewport: { width: 700, height: 420 } });
  let failure = null;
  page.on("pageerror", (e) => { failure ??= e.message; console.error(`page: ${e.message}`); });
  page.on("console", (m) => { if (m.type() === "error") failure ??= m.text().slice(0, 600); });
  if (CLIENT_DIR) {
    await page.route(/\/(js|assets)\//, (route) => {
      const file = normalize(join(CLIENT_DIR, new URL(route.request().url()).pathname));
      return existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
    });
  }
  await page.route("**/__feel.html", (route) => route.fulfill({
    contentType: "text/html", body: readFileSync(new URL("./feel_page.html", import.meta.url), "utf8"),
  }));
  await page.goto(`http://127.0.0.1:${PORT}/__feel.html`);
  await page.waitForFunction(() => window.ready, null, { timeout: 30000 })
    .catch(() => { throw new Error(`feel: the page did not start: ${failure}`); });
  const results = [], renderer = await rendererName(page);
  console.log(`renderer: ${renderer}`);
  for (const seed of SEEDS) {
    const r = await measureSeed(page, seed);
    if (failure) throw new Error(`feel: the page reported: ${failure}`);
    results.push(r);
    if (r.light) print(r);
  }
  writeFileSync(join(OUT, `${LABEL}.json`), JSON.stringify({ label: LABEL, renderer, spots: SPOTS, walks: WALKS, results }, null, 1));
  console.log(`\nwritten: reports/feel/${LABEL}.json`);
} finally {
  await browser?.close();
  server.kill();
}
