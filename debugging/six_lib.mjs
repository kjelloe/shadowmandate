// debugging/six_lib.mjs — the page and the places of dbg_six_views.mjs, dbg_marks.mjs and dbg_glow_times.mjs (specs/11).

import { spawn, execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join, normalize } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { launchBrowser, rendererName } from "../tools/browser.mjs";
import { makeWorld, placeAgent } from "../test/helpers.js";
import { buildView } from "../engine/view.js";
import { TRAIT_STYLES, parkPlacements, setTerrainTokens } from "../client/js/terrain3d.js";
import { buildAreaGrid, areaEntryDoors } from "../engine/areas.js";
import { CLASSES, TILE_CLASS, pickSpots, seededRandom } from "./feel_lib.mjs";
import { endsWithUs, tempFolder } from "../tools/scratch.mjs";

export const ROOT = new URL("../", import.meta.url).pathname, SIZE = 64;
export const NIGHT = { dark: 1, dusk: 0 }, DAY = { dark: 0, dusk: 0 };

export const fromFolder = (page, dir) => dir && page.route(/\/(js|assets)\//, (route) => {
  const file = normalize(join(dir, "client", new URL(route.request().url()).pathname));
  return existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
});

export async function serve(port, { args = [], env = {}, stdio = "ignore" } = {}) {
  const proc = endsWithUs(spawn(process.execPath, [...args, "server/index.js"], { cwd: ROOT, stdio,
    env: { ...process.env, PORT: String(port), TICK_MS: "1000", LEDGER_PATH: join(tempFolder("six"), "ledger.json"), ...env } }));
  for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://127.0.0.1:${port}/health`)).ok) return proc; } catch { /* not up yet */ } await sleep(200); }
  proc.kill();
  throw new Error("the server did not start");
}

// The page of dbg_feel.mjs with the client of `dir`, its edges smoothed as in the game.
export async function openStage(chromium, port, { dir = ROOT, more = "", smooth = true, browser: shared = null } = {}) {
  const server = await serve(port), browser = shared ?? await launchBrowser(chromium), page = await browser.newPage({ viewport: { width: 2000, height: 1200 } });
  const state = { failure: null };
  page.on("crash", () => console.error("THE PAGE CRASHED"));
  page.on("pageerror", (e) => { console.error(e.message); state.failure ??= e.message; });
  page.on("console", (m) => { if (m.type() === "error") state.failure ??= m.text().slice(0, 1500); });
  await fromFolder(page, dir);
  const html = readFileSync(join(ROOT, "debugging/feel_page.html"), "utf8").replace("antialias: false", `antialias: ${smooth}`)
    .replace("window.ready = true;", `// Every picture begins on a whole minute, so that what blinks does so alike in two clients.\nwindow.fresh = () => { clock = Math.ceil(clock / 60000 + 0.5) * 60000; };\n${more}\nwindow.ready = true;`);
  await page.route("**/__feel.html", (route) => route.fulfill({ contentType: "text/html", body: html }));
  await page.goto(`http://127.0.0.1:${port}/__feel.html`);
  await page.waitForFunction(() => window.ready, null, { timeout: 90000 }).catch(() => { throw new Error(`the page did not start: ${state.failure}`); });
  const close = async () => { if (!shared) await browser.close(); server.kill(); };
  return { page, browser, state, close, renderer: await rendererName(page) };
}

export function world(seed) {
  const state = makeWorld({ seed, size: SIZE }), tiles = Array.from(state.map.cells), districts = { owner: Array.from(state.districtOwner), traits: state.districts.map((d) => d.trait) };
  return { state, tiles, districts, setup: { tiles, size: SIZE, seed, districts, sites: state.sites, classes: CLASSES, tileClass: TILE_CLASS } };
}
// Where dbg_photos.mjs puts him in that district.
export function placeIn({ state, tiles, districts }, style, nth = 0) {
  const styleOf = (x, y) => TRAIT_STYLES[districts.traits[districts.owner[y * SIZE + x]]];
  const spot = pickSpots(tiles, SIZE, 400, seededRandom(2025)).filter(({ x, y }) => [-3, 0, 3].every((dx) => [-3, 0, 3].every((dy) => styleOf(Math.floor(x) + dx, Math.floor(y) + dy) === style)))[nth];
  const a = placeAgent(state, { cellX: Math.floor(spot.x), cellY: Math.floor(spot.y) });
  a.x = Math.round(spot.x * 256); a.y = Math.round(spot.y * 256); a.targetX = a.x; a.targetY = a.y;
  return { spot, a, view: { ...buildView(state, 0, state.rules.detection), tick: 4000 } };
}
export const roadsBy = (tiles, cx, cy, from, to) => {
  const road = [];
  for (let d = from; d < to; d++) for (const [dx, dy] of [[d, 0], [-d, 0], [0, d], [0, -d]]) {
    const x = cx + dx, y = cy + dy;
    if ([1, 6].includes(tiles[y * SIZE + x]) && !road.some(([p, q]) => p === x && q === y)) road.push([x, y]);
  }
  return road;
};

// Pictures 1, 2, 5 and 6 of the painting, as options of window.photo: { place: { setup, photo } }.
export function sixPlaces() {
  const works = world(4711), shops = world(1000), out = {};
  {
    const { spot, a, view } = placeIn(works, "industrial"), cell = { x: Math.floor(spot.x), y: Math.floor(spot.y) }, road = roadsBy(works.tiles, cell.x, cell.y, 0, 7);
    const foe = { id: 90, firmId: 1, x: Math.round((road[1][0] + 0.6) * 256), y: Math.round((road[1][1] + 0.6) * 256), facing: 1, state: 1, detection: 0, drawn: 3, protected: 0 };
    const me = { id: 0, state: 1, x: a.x, y: a.y, targetX: a.x, targetY: a.y, facing: 6, stance: 1, detection: 0, insideAreaId: -1, insideBuildingId: -1, contractIds: [], drawn: 3, aim: [], protectedTicks: 0 };
    const base = { ...view, agents: [me], rivals: [foe], patrols: [], civilians: [], hq: null, buildings: [] };
    const shot = { type: "shotFired", agentId: 0, slot: 2, fromX: me.x, fromY: me.y, cellX: Math.floor(foe.x / 256), cellY: Math.floor(foe.y / 256), targetAgentId: 90, hit: 1 };
    out["1"] = { setup: works.setup, photo: { view: { ...base, rivals: [] }, hour: NIGHT, zoom: 2.6, moment: { ship: { offsetCells: 0, height: 0.875, phase: "hover" }, at: cell } } };
    out["5"] = { setup: works.setup, photo: { view: base, hour: NIGHT, zoom: 2.6, moment: { shot } } };
  }
  {
    const { spot, view } = placeIn(shops, "commercial"), road = roadsBy(shops.tiles, Math.floor(spot.x), Math.floor(spot.y), 1, 5);
    const patrols = [0, 2, 4, 6].map((facing, i) => ({ id: i + 1, x: road[i][0], y: road[i][1], offX: 0, offY: 0, facing, alerted: i === 1 ? 1 : 0, disabled: 0 }));
    out["2"] = { setup: shops.setup, photo: { view: { ...view, patrols, civilians: [], rivals: [] }, hour: NIGHT } };
    out["2r"] = { setup: shops.setup, photo: { ...out["2"].photo, rain: 1 } };
  }
  // Two that nobody painted.
  for (const style of ["port", "research"]) {
    const { view } = placeIn(shops, style);
    out[style] = { setup: shops.setup, photo: { view, hour: NIGHT } };
  }
  {
    // Beside a park (terrain3d.js), a street at its edge.
    setTerrainTokens(JSON.parse(readFileSync(join(ROOT, "client/assets/metadata/style_tokens.json"), "utf8")).terrain);
    const parks = parkPlacements(shops.tiles, SIZE, 1000, shops.districts), near = (x, y) => parks.filter((p) => Math.abs(p.x - x) < 2 && Math.abs(p.y - y) < 2).length, road = (x, y) => shops.tiles[y * SIZE + x] === 1;
    let best = [0, 20, 20];
    for (let y = 6; y < SIZE - 6; y++) for (let x = 6; x < SIZE - 6; x++) if (road(x, y) && near(x, y) > best[0]) best = [near(x, y), x, y];
    const a = placeAgent(shops.state, { cellX: best[1], cellY: best[2] });
    out.park = { setup: shops.setup, photo: { view: { ...buildView(shops.state, 0, shops.state.rules.detection), tick: 4000 }, hour: NIGHT } };
    a.targetX = a.x; a.targetY = a.y;
  }
  {
    const { state } = world(4711), cfg = state.rules.areas, template = 2, grid = buildAreaGrid(4711, 3, cfg, template), tiles = Array.from(grid.tiles), w = cfg.width, h = cfg.height;
    placeAgent(state, { cellX: 20, cellY: 20 });
    const free = tiles.map((t, i) => [i % w, Math.floor(i / w), t]).filter(([x, y, t]) => ![4, 8].includes(t) && Math.abs(x - grid.objective.x) + Math.abs(y - grid.objective.y) === 3);
    const view = { ...buildView(state, 0, state.rules.detection), night: 1, tick: 4000 };
    Object.assign(view.agents[0], { insideAreaId: template, areaCol: free[0][0], areaRow: free[0][1], stance: 0 });
    view.areas = [{ id: template, siteId: 3, width: w, height: h, tiles, template, objective: grid.objective, doors: areaEntryDoors(grid.tiles, w, h), alarmStage: 0, suppressed: 0, assetTaken: 0,
      guards: [{ id: 0, x: grid.objective.x, y: grid.objective.y, facing: 1, down: 0, alerted: 0 }], terminals: [], occupants: [] }];
    out["6"] = { setup: { ...works.setup, districts: null }, photo: { view, hour: NIGHT, zoom: 5 } };
  }
  // By day and in rain as well: "port day", "6 rain".
  for (const [name, { setup, photo }] of Object.entries(out)) { out[`${name} day`] = { setup, photo: { ...photo, hour: DAY } }; out[`${name} rain`] = { setup, photo: { ...photo, rain: 1 } }; }
  return out;
}

// Section 1 of the plan, of one picture.
export function numbersOf(file) {
  const b = execFileSync("convert", [file, "-resize", "480x270!", "-depth", "8", "rgb:-"], { maxBuffer: 1e8 }), n = b.length / 3, y = [], hues = [0, 0, 0, 0, 0];
  let sum = 0, strong = 0;
  for (let j = 0; j < b.length; j += 3) {
    const [r, g, u] = [b[j], b[j + 1], b[j + 2]], l = 0.2126 * r + 0.7152 * g + 0.0722 * u, M = Math.max(r, g, u), d = M - Math.min(r, g, u);
    y.push(l); sum += l;
    if (d <= 110) continue;
    strong++;
    const H = 60 * (M === r ? ((g - u) / d + 6) % 6 : M === g ? (u - r) / d + 2 : (r - g) / d + 4);
    hues[H < 15 || H >= 350 ? 0 : H < 75 ? 1 : H < 165 ? 4 : H < 255 ? 2 : 3]++;
  }
  y.sort((p, q) => p - q);
  const q = (p) => Math.round(y[Math.floor(p * (n - 1))]), share = (v) => ((100 * v) / n).toFixed(1);
  return { mean: Math.round(sum / n), p5: q(0.05), p50: q(0.5), p95: q(0.95), p99: q(0.99), strong: share(strong), red: share(hues[0]), amber: share(hues[1]), blue: share(hues[2]), pink: share(hues[3]) };
}
export const row = (name, r) => console.log(`${name.padEnd(14)} ${[r.mean, r.p5, r.p50, r.p95, r.p99].map((v) => String(v).padStart(4)).join("")} | ${r.strong.padStart(5)}% | red ${r.red} amber ${r.amber} blue ${r.blue} pink ${r.pink}`);
