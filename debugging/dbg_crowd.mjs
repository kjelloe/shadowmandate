// debugging/dbg_crowd.mjs — what people in the street cost to draw (CF-14, S15). The places of the
// look set, all four views, on a phone and on a small desktop window: draw calls and frame times with
// nobody about, with the few of today, and with forty (tools/stage_door.mjs). Exit 1 over LIMIT calls.
//
//   node debugging/dbg_crowd.mjs                         # calls and times; CPU unless SM_GPU=1
//   CLIENT_DIR=/old/client node debugging/dbg_crowd.mjs  # another client
//   MINUTES=10 …                                         # and what is held while people come and go so long
//   OUT=reports/crowd PEOPLE=40 …                        # photographs too: OUT-<district>-<hour>-<screen>.png
//   FRAMES=0 …                                           # no times
//   ONLY=times …                                         # the times alone, in a fifth of the time; PROBE_PORT=9402 for a port

import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, normalize } from "node:path";
import { launchBrowser, rendererName } from "../tools/browser.mjs";
import { ownWord, untilOurs } from "../tools/port.mjs";
import { crowdRound } from "../tools/stage_door.mjs";
import { makeWorld, placeAgent } from "../test/helpers.js";
import { apply } from "../engine/reducer.js";
import { CMD_ADVANCE_TICK } from "../engine/commands.js";
import { buildView } from "../engine/view.js";
import { TRAIT_STYLES } from "../client/js/terrain3d.js";
import { CLASSES, TILE_CLASS, pickSpots, seededRandom } from "./feel_lib.mjs";
import { endsWithUs, tempFolder } from "../tools/scratch.mjs";

const { env } = process, PORT = Number(env.PROBE_PORT ?? 8996), ROOT = new URL("../", import.meta.url).pathname, SIZE = 64, LIMIT = 120;
const PEOPLE = Number(env.PEOPLE ?? 40), FRAMES = Number(env.FRAMES ?? 60), MINUTES = Number(env.MINUTES ?? 0);
const PLACES = [[1000, ["residential", "commercial", "government", "research", "port"]], [4711, ["industrial"]]];
const SCREENS = [["phone", 390, 844], ["window", 1280, 720]], HOURS = { day: [{ dark: 0, dusk: 0 }, 0], night: [{ dark: 1, dusk: 0 }, 0], rain: [{ dark: 1, dusk: 0 }, 1] };

// Two seconds of the city from here on, as a player there is sent them.
function viewsFrom(start) {
  const out = [];
  for (let state = start, i = 0; i < 20; i++, state = apply(state, { type: CMD_ADVANCE_TICK })) out.push(buildView(state, 0, state.rules.detection));
  return out;
}
const casts = {
  nobody: (s) => { s.civilians = []; },
  today: () => {},
  crowd: (s, x, y) => crowdRound(s, x, y, PEOPLE),
};

const { chromium } = await import("playwright"), word = ownWord();
const server = endsWithUs(spawn(process.execPath, ["server/index.js"], { cwd: ROOT, stdio: "ignore",
  env: { ...env, PORT: String(PORT), COMMIT: word, TICK_MS: "1000", LEDGER_PATH: join(tempFolder("crowd"), "ledger.json") } }));
let browser = null, over = 0;
try {
  if (!await untilOurs(server, `http://127.0.0.1:${PORT}`, word)) throw new Error(`the server never answered on port ${PORT}`);
  browser = await launchBrowser(chromium, env.SM_GPU === "1" ? {} : { args: ["--js-flags=--expose-gc", "--enable-precise-memory-info"] });
  const page = await browser.newPage({ viewport: { width: 1320, height: 900 } });
  let failure = null;
  page.on("pageerror", (e) => { failure ??= e.message; });
  page.on("console", (m) => { if (m.type() === "error") failure ??= m.text().slice(0, 900); });
  if (env.CLIENT_DIR) await page.route(/\/(js|assets)\//, (route) => {
    const file = normalize(join(env.CLIENT_DIR, new URL(route.request().url()).pathname));
    return existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
  await page.route("**/__feel.html", (route) => route.fulfill({ contentType: "text/html", body: readFileSync(new URL("./feel_page.html", import.meta.url), "utf8") }));
  await page.goto(`http://127.0.0.1:${PORT}/__feel.html`);
  await page.waitForFunction(() => window.ready, null, { timeout: 30000 });
  console.log(`renderer: ${await rendererName(page)}`);

  const most = {}, times = {}, add = (key, r, place) => { if (!(most[key]?.calls >= r.calls)) most[key] = { ...r, place }; if (r.frame !== null) (times[key] ??= []).push(r); };
  for (const [seed, styles] of PLACES) {
    const city = makeWorld({ seed, size: SIZE }), tiles = Array.from(city.map.cells), districts = { owner: Array.from(city.districtOwner), traits: city.districts.map((d) => d.trait) };
    await page.evaluate((o) => window.setup(o), { tiles, size: SIZE, seed, districts, sites: city.sites, classes: CLASSES, tileClass: TILE_CLASS });
    const spots = pickSpots(tiles, SIZE, 400, seededRandom(2025)), styleOf = (x, y) => TRAIT_STYLES[districts.traits[districts.owner[y * SIZE + x]]];
    for (const style of styles) {
      const spot = spots.find(({ x, y }) => [-3, 0, 3].every((dx) => [-3, 0, 3].every((dy) => styleOf(Math.floor(x) + dx, Math.floor(y) + dy) === style)));
      for (const [who, put] of Object.entries(casts)) {
        const state = structuredClone(city), cx = Math.floor(spot.x), cy = Math.floor(spot.y), a = placeAgent(state, { cellX: cx, cellY: cy });
        Object.assign(a, { x: Math.round(spot.x * 256), y: Math.round(spot.y * 256) }); a.targetX = a.x; a.targetY = a.y;
        put(state, cx, cy);
        const views = viewsFrom(state);
        for (const [screen, w, h] of SCREENS) for (const [name, [hour, rain]] of Object.entries(HOURS)) for (let quarter = 0; quarter < 4; quarter++) {
          const timed = quarter === 0 && name !== "rain";
          if (env.ONLY === "times" && !timed) continue;
          const r = await page.evaluate((o) => window.cost(o), { views, quarter, w, h, hour, rain, frames: timed ? FRAMES : 0 });
          add(`${who} ${screen}`, r, `${style}, ${name}, view ${quarter}`);
          if (who === "crowd" && r.calls > LIMIT) { over++; console.log(`OVER ${LIMIT}: ${r.calls} calls, ${style}, ${name}, view ${quarter}, ${screen}`); }
          if (env.OUT && who === "crowd" && quarter === 0) {
            const shot = await page.evaluate((o) => window.photo(o), { view: views[0], views, w, h, hour, rain });
            mkdirSync(dirname(join(ROOT, env.OUT)), { recursive: true });
            writeFileSync(join(ROOT, `${env.OUT}-${style}-${name}-${screen}.png`), Buffer.from(shot.png.split(",")[1], "base64"));
          }
        }
        if (MINUTES && who === "crowd" && style === "commercial") {
          const waves = [90, 10, 60, 0].map((n) => { const s = structuredClone(state); crowdRound(s, cx, cy, n); return viewsFrom(s); });
          for (const [i, h] of (await page.evaluate((o) => window.held(o), { waves, minutes: MINUTES })).entries()) console.log(`after ${i + 1} min: ${JSON.stringify(h)}`);
        }
      }
    }
  }
  if (failure) throw new Error(`the page reported: ${failure}`);
  const mean = (list, k) => (list.reduce((sum, r) => sum + r[k], 0) / list.length).toFixed(1);
  for (const [key, r] of Object.entries(most)) console.log(`${key.padEnd(15)} at most ${String(r.calls).padStart(3)} calls (${r.place}), ${r.triangles} triangles there${times[key] ? `; frame ${mean(times[key], "frame")} ms, of it the client's own ${mean(times[key], "work")} ms` : ""}`);
} finally {
  await browser?.close();
  server.kill();
}
if (over) process.exit(1);
