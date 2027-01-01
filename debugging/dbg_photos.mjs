// debugging/dbg_photos.mjs — photographs of the look, at the size of a small window
// (S15). Same page and scene as dbg_feel.mjs, engine views, CPU unless SM_GPU=1.
//
//   node debugging/dbg_photos.mjs                       # every district by day, dusk, night and rain
//   ONLY=commercial,port HOURS=night,rain …             # some of them
//   QUARTER=2 ZOOM=6 W=390 H=844 PIXEL=1 …              # another view, zoom, screen, the pixel look
//   CAST=1 …                                            # with people about: rivals, patrols, passers-by
//   FACES=1 QUARTER=0..3 …                              # four patrols: east, north, west, south, the second called out
//   MOMENTS=1 …                                         # a shot, a miss, the dropship, the way out, stunned; RAIN=1, DAY=1: in the rain, by day
//   AREA=1 IN=12,5 …                                    # the four kinds of compound instead, from this cell of it
//   CLIENT_DIR=/old/client …                            # another client
//   CITY=4711 NTH=3 …                                   # another city, and its fourth such street
//   AT=12.5,20.1 …                                      # exactly here (dbg_feel names its strongest picture)
//   OUT=reports/feel/name …                             # name-<district>-<hour>.png
//
// The operative stands where dbg_look_set.mjs puts him, in a city that has the district.

import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, normalize } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { launchBrowser, rendererName } from "../tools/browser.mjs";
import { makeWorld, placeAgent } from "../test/helpers.js";
import { buildView } from "../engine/view.js";
import { TRAIT_STYLES } from "../client/js/terrain3d.js";
import { buildAreaGrid, areaEntryDoors } from "../engine/areas.js";
import { CLASSES, TILE_CLASS, pickSpots, seededRandom } from "./feel_lib.mjs";
import { endsWithUs, tempFolder } from "../tools/scratch.mjs";

const env = process.env, PORT = Number(env.PROBE_PORT ?? 9321), SIZE = 64, ROOT = new URL("../", import.meta.url).pathname;
const OUT = env.OUT ?? "reports/feel/photo", W = Number(env.W ?? 960), H = Number(env.H ?? 540);
const PLACES = env.CITY ? [[Number(env.CITY), (env.ONLY ?? "commercial").split(",")]] : [[1000, ["residential", "commercial", "government", "research", "port"]], [4711, ["industrial"]]];
const HOURS = { day: [{ dark: 0, dusk: 0 }, 0], dusk: [{ dark: 0.5, dusk: 1 }, 0], night: [{ dark: 1, dusk: 0 }, 0], rain: [{ dark: 1, dusk: 0 }, 1] };
const wanted = (env.ONLY ?? "commercial,residential,industrial,port,government,research").split(","), hours = (env.HOURS ?? "day,dusk,night,rain").split(",");

// People on the street cells round him, one of each kind and state the view can report.
function cast(tiles, a, cx, cy) {
  const road = [];
  for (let d = 0; d < 7; d++) for (const [dx, dy] of [[d, 0], [-d, 0], [0, d], [0, -d]]) {
    const x = cx + dx, y = cy + dy;
    if ([1, 6].includes(tiles[y * SIZE + x]) && !road.some(([p, q]) => p === x && q === y)) road.push([x, y]);
  }
  const at = (i, u = 0.5, v = 0.5) => ({ x: Math.round((road[i % road.length][0] + u) * 256), y: Math.round((road[i % road.length][1] + v) * 256) });
  const cell = (i) => ({ x: road[i % road.length][0], y: road[i % road.length][1] });
  return {
    rivals: [{ id: 90, firmId: 1, ...at(1, 0.6, 0.6), facing: 5, state: 1, detection: 0, drawn: 3, protected: 0 },
      { id: 91, firmId: 1, ...at(2, 0.3, 0.7), facing: 2, state: 2, detection: 2, drawn: 0, protected: 0 }],
    patrols: [{ id: 1, ...cell(0), offX: 0, offY: 0, facing: 0, alerted: 0, disabled: 0 }, { id: 2, ...cell(2), offX: 0, offY: 0, facing: 2, alerted: 1, disabled: 0 }, { id: 3, ...cell(3), offX: 0, offY: 0, facing: 4, alerted: 0, disabled: 1 }],
    civilians: [0, 1, 1, 2, 3, 4].map((c, i) => ({ id: i + 1, ...cell(c), offX: 0, offY: 0, facing: (i * 3) % 8, fleeing: i === 5 ? 1 : 0 })),
    agents: [{ id: 0, state: 1, x: a.x, y: a.y, targetX: a.x, targetY: a.y, facing: 6, stance: 1, detection: 0, insideAreaId: -1, insideBuildingId: -1, contractIds: [], drawn: 0, aim: [], protectedTicks: 0 }],
  };
}

const { chromium } = await import("playwright");
mkdirSync(dirname(join(ROOT, OUT)), { recursive: true });
const server = endsWithUs(spawn(process.execPath, ["server/index.js"], { cwd: ROOT, stdio: "ignore",
  env: { ...env, PORT: String(PORT), TICK_MS: "1000", LEDGER_PATH: join(tempFolder("photo"), "ledger.json") } }));
let browser = null;
try {
  for (let i = 0; i < 60; i++) { try { if ((await fetch(`http://127.0.0.1:${PORT}/health`)).ok) break; } catch { /* not up yet */ } await sleep(200); }
  browser = await launchBrowser(chromium);
  const page = await browser.newPage({ viewport: { width: Math.max(700, W + 40), height: Math.max(420, H + 40) } });
  let failure = null;
  page.on("pageerror", (e) => { failure ??= e.message; });
  page.on("console", (m) => { if (m.type() === "error") failure ??= m.text().slice(0, 900); });
  if (env.CLIENT_DIR) await page.route(/\/(js|assets)\//, (route) => {
    const file = normalize(join(env.CLIENT_DIR, new URL(route.request().url()).pathname));
    return existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
  await page.route("**/__feel.html", (route) => route.fulfill({ contentType: "text/html", body: readFileSync(new URL("./feel_page.html", import.meta.url), "utf8") }));
  await page.goto(`http://127.0.0.1:${PORT}/__feel.html`);
  await page.waitForFunction(() => window.ready, null, { timeout: 30000 }).catch(() => { throw new Error(`the page did not start: ${failure}`); });
  console.log(`renderer: ${await rendererName(page)}`);
  if (env.AREA === "1") {
    const state = makeWorld({ seed: 4711, size: SIZE }), cfg = state.rules.areas, a = placeAgent(state, { cellX: 20, cellY: 20 });
    await page.evaluate((o) => window.setup(o), { tiles: Array.from(state.map.cells), size: SIZE, seed: 4711, districts: null, classes: CLASSES, tileClass: TILE_CLASS });
    for (let template = 0; template < 4; template++) {
      const grid = buildAreaGrid(4711, 3, cfg, template), tiles = Array.from(grid.tiles), w = cfg.width, h = cfg.height;
      const free = tiles.map((t, i) => [i % w, Math.floor(i / w), t]).filter(([x, y, t]) => ![4, 8].includes(t) && Math.abs(x - grid.objective.x) + Math.abs(y - grid.objective.y) === 3);
      const [col, row] = env.IN ? env.IN.split(",").map(Number) : free[0], view = { ...buildView(state, 0, state.rules.detection), night: 1, tick: 4000 };
      Object.assign(view.agents[0], { insideAreaId: template, areaCol: col, areaRow: row, stance: 0 });
      view.areas = [{ id: template, siteId: 3, width: w, height: h, tiles, template, objective: grid.objective, doors: areaEntryDoors(grid.tiles, w, h), alarmStage: 0, suppressed: 0, assetTaken: 0,
        guards: [{ id: 0, x: grid.objective.x, y: grid.objective.y, facing: 1, down: 0, alerted: 0 }], terminals: [], occupants: [] }];
      const r = await page.evaluate((o) => window.photo(o), { view, w: W, h: H, hour: { dark: 1, dusk: 0 }, quarter: Number(env.QUARTER ?? 0), zoom: env.ZOOM ? Number(env.ZOOM) : 5 });
      writeFileSync(join(ROOT, `${OUT}-area${template}.png`), Buffer.from(r.png.split(",")[1], "base64"));
      console.log(`compound ${template}: ${r.calls} draw calls, ${r.triangles} triangles`);
    }
  } else for (const [seed, styles] of PLACES) {
    if (!styles.some((s) => wanted.includes(s))) continue;
    const state = makeWorld({ seed, size: SIZE }), tiles = Array.from(state.map.cells);
    const districts = { owner: Array.from(state.districtOwner), traits: state.districts.map((d) => d.trait) };
    await page.evaluate((o) => window.setup(o), { tiles, size: SIZE, seed, districts, classes: CLASSES, tileClass: TILE_CLASS });
    const spots = pickSpots(tiles, SIZE, 400, seededRandom(Number(env.SPOTS ?? 2025)));
    const styleOf = (x, y) => TRAIT_STYLES[districts.traits[districts.owner[y * SIZE + x]]];
    for (const style of styles.filter((s) => wanted.includes(s))) {
      const spot = spots.filter(({ x, y }) => [-3, 0, 3].every((dx) => [-3, 0, 3].every((dy) => styleOf(Math.floor(x) + dx, Math.floor(y) + dy) === style)))[Number(env.NTH ?? 0)] ?? spots[0];
      if (env.AT) [spot.x, spot.y] = env.AT.split(",").map(Number);
      const a = placeAgent(state, { cellX: Math.floor(spot.x), cellY: Math.floor(spot.y) });
      a.x = Math.round(spot.x * 256); a.y = Math.round(spot.y * 256); a.targetX = a.x; a.targetY = a.y;
      const view = { ...buildView(state, 0, state.rules.detection), tick: Number(env.TICK ?? 4000) };
      if (env.CAST === "1") Object.assign(view, cast(tiles, a, Math.floor(spot.x), Math.floor(spot.y)));
      if (env.FACES === "1") {
        const [cx, cy] = [Math.floor(spot.x), Math.floor(spot.y)], road = [];
        for (let d = 1; d < 5; d++) for (const [dx, dy] of [[d, 0], [-d, 0], [0, d], [0, -d]]) if ([1, 6].includes(tiles[(cy + dy) * SIZE + cx + dx])) road.push([cx + dx, cy + dy]);
        view.patrols = [0, 2, 4, 6].map((facing, i) => ({ id: i + 1, x: road[i][0], y: road[i][1], offX: 0, offY: 0, facing, alerted: i === 1 ? 1 : 0, disabled: 0 }));
        view.civilians = []; view.rivals = [];
      }
      if (env.MOMENTS === "1") {
        const cell = { x: Math.floor(spot.x), y: Math.floor(spot.y) }, c = cast(tiles, a, cell.x, cell.y), foe = { ...c.rivals[0], facing: 1 };
        const me = { ...c.agents[0], drawn: 3, aim: [] }, base = { ...view, agents: [me], rivals: [foe], patrols: [], civilians: [], hq: null, buildings: [] };
        const shot = { type: "shotFired", agentId: 0, slot: 2, fromX: me.x, fromY: me.y, cellX: Math.floor(foe.x / 256), cellY: Math.floor(foe.y / 256), targetAgentId: 90 };
        const hq = { cellX: cell.x, cellY: cell.y, cacheResources: 0, evacActive: 1, evacTicks: 300, evacPaused: 0 };
        for (const [name, v, moment] of [
          ["shot", base, { shot: { ...shot, hit: 1 } }], ["after", base, { shot: { ...shot, hit: 1 }, after: 130 }], ["miss", base, { shot: { ...shot, hit: 0 }, after: 60 }],
          ["mark", { ...base, rivals: [] }, { shot: { ...shot, hit: 0, targetAgentId: -1 }, landed: 1000 }],
          ["ship", { ...base, rivals: [] }, { ship: { offsetCells: 0, height: 0.875, phase: "hover" }, at: cell }], ["inbound", { ...base, rivals: [] }, { ship: { offsetCells: -0.8, height: 1.2, phase: "inbound" }, at: cell }],
          ["evac", { ...base, rivals: [], hq }, null], ["stunned", { ...base, rivals: [], patrols: [{ id: 3, ...cell, offX: 0, offY: 0, facing: 4, alerted: 0, disabled: 1 }] }, null]]) {
          const r = await page.evaluate((o) => window.photo(o), { view: v, hour: env.DAY === "1" ? { dark: 0, dusk: 0 } : { dark: 1, dusk: 0 }, rain: Number(env.RAIN ?? 0), zoom: env.ZOOM ? Number(env.ZOOM) : 2.6, w: W, h: H, moment });
          writeFileSync(join(ROOT, `${OUT}-moment-${name}.png`), Buffer.from(r.png.split(",")[1], "base64"));
        }
        continue;
      }
      for (const hour of hours) {
        const [light, rain] = HOURS[hour];
        const r = await page.evaluate((o) => window.photo(o), { view, hour: light, rain, quarter: Number(env.QUARTER ?? 0), zoom: env.ZOOM ? Number(env.ZOOM) : null, w: W, h: H, pixelLook: env.PIXEL === "1" });
        writeFileSync(join(ROOT, `${OUT}-${style}-${hour}.png`), Buffer.from(r.png.split(",")[1], "base64"));
        console.log(`${style} ${hour}: ${r.calls} draw calls, ${r.triangles} triangles`);
      }
    }
  }
  if (failure) throw new Error(`the page reported: ${failure}`);
} finally {
  await browser?.close();
  server.kill();
}
